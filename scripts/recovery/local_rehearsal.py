"""Synthetic local recovery only. No hosted endpoint or production execution mode.

All SQL/bytes/manifests stay in memory or an authenticated-encrypted archive.
Generated CLI state is private and removed with this run's containers in finally.
"""

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNS = ROOT / ".local/piggievault-recovery"
CLI = ROOT / "node_modules/.bin/supabase"
ENVELOPE = Path(__file__).with_name("envelope.mjs")
API = "http://127.0.0.1:55481"
MAX_OBJECT = 64 * 1024 * 1024
MAX_ARCHIVE = 256 * 1024 * 1024
TABLES = (
    "profiles",
    "pets",
    "photos",
    "pet_reference_photos",
    "photo_pet_predictions",
    "albums",
    "album_photos",
    "weight_records",
    "health_records",
)


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def environment():
    for k, v in os.environ.items():
        if v and (
            any(x in k.upper() for x in ("SUPABASE", "VERCEL", "AI_SERVICE"))
            or k
            in (
                "DOCKER_HOST",
                "DATABASE_URL",
                "PGHOST",
                "PGPASSWORD",
                "PGSERVICE",
                "PGPASSFILE",
                "NODE_OPTIONS",
            )
        ):
            raise RuntimeError("Inherited service configuration refused")
    return {
        k: os.environ[k]
        for k in ("PATH", "HOME", "TMPDIR", "DOCKER_CONTEXT")
        if k in os.environ
    }


def command(args, env, data=None, timeout=180):
    result = subprocess.run(
        [str(x) for x in args],
        input=data,
        env=env,
        capture_output=True,
        check=False,
        timeout=timeout,
    )
    # Never include stdout/stderr in an exception: either may contain private data.
    code = re.search(rb"ERROR:\s+([A-Z0-9]{5})\b", result.stderr)
    stages = re.findall(rb"^PV_PHASE_[A-Z_]+$", result.stdout, re.MULTILINE)
    hints = [
        term
        for term in (
            "already exists",
            "network",
            "network-id",
            "not found",
            "unhealthy",
            "connection refused",
            "operation not permitted",
            "internal",
            "no such host",
            "address already in use",
            "unknown flag",
            "unknown argument",
            "unsupported",
            "deprecated",
            "not implemented",
            "timeout",
            "health check",
            "permission denied",
        )
        if term in (result.stderr + result.stdout).decode(errors="replace").lower()
    ]
    require(
        result.returncode == 0,
        "Local command failed: "
        + Path(str(args[0])).name
        + " exit="
        + str(result.returncode)
        + (" SQLSTATE=" + code[1].decode() if code else "")
        + (" phase=" + stages[-1].decode() if stages else "")
        + (" categories=" + ",".join(hints) if hints else ""),
    )
    require(len(result.stdout) <= MAX_ARCHIVE, "Command output exceeds memory bound")
    return result.stdout


def envelope(mode, data, password, env):
    return command(
        ["node", ENVELOPE],
        env,
        json.dumps({"mode": mode, "data": data, "password": password}).encode(),
        timeout=120,
    )


def digest(data):
    return hashlib.sha256(data).hexdigest()


def sql_literal(text):
    return "'" + text.replace("'", "''") + "'"


def assert_api(url):
    u = urllib.parse.urlsplit(url)
    require(
        u.scheme == "http"
        and u.hostname == "127.0.0.1"
        and u.port == 55481
        and not u.username
        and not u.password
        and not u.fragment,
        "Nonlocal API refused",
    )


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise RuntimeError("Redirect refused")


def assert_container_network(info, project, network):
    require(
        info["Config"]["Labels"].get("com.supabase.cli.project") == project,
        "Container ownership mismatch",
    )
    require(
        set(info["NetworkSettings"]["Networks"]) == {network},
        "Unexpected network attached",
    )
    require(
        info["HostConfig"]["NetworkMode"] == network
        and not info["HostConfig"].get("PublishAllPorts"),
        "Unsafe network mode",
    )
    # Inspect requested AND effective publishing. A safe request cannot excuse
    # Docker reporting wildcard exposure; absent/unknown HostIp is also refused.
    for ports in (
        info["HostConfig"].get("PortBindings") or {},
        info["NetworkSettings"]["Ports"],
    ):
        for bindings in ports.values():
            require(
                all(b.get("HostIp") in ("127.0.0.1", "::1") for b in bindings or []),
                "Non-loopback published port refused",
            )


class Stack:
    def __init__(self, run, env):
        self.directory = run / secrets.token_hex(6)
        self.directory.mkdir(mode=0o700)
        self.project = "pv-recovery-" + secrets.token_hex(12)
        self.container = "supabase_db_" + self.project
        self.network = self.project + "-network"
        self.network_created = False
        self.env = dict(
            env,
            SUPABASE_HOME=str(self.directory / "cli"),
            SUPABASE_ACCESS_TOKEN="",
            SUPABASE_TELEMETRY_DISABLED="1",
        )
        self.attempted = False
        self.status = {}
        shim = self.directory / "bin"
        shim.mkdir(mode=0o700)
        launcher = shim / "docker"
        launcher.write_text(
            "#!"
            + sys.executable
            + "\n"
            + Path(__file__).with_name("docker_guard.py").read_text()
        )
        launcher.chmod(0o700)
        self.cli_env = dict(
            self.env,
            PATH=str(shim) + os.pathsep + self.env["PATH"],
            PV_RECOVERY_DOCKER=shutil.which("docker", path=self.env["PATH"]) or "",
            PV_RECOVERY_PROJECT=self.project,
            PV_RECOVERY_NETWORK=self.network,
            PV_RECOVERY_AUDIT=str(self.directory / "network-audit"),
        )

    def cli(self, *args, timeout=180):
        return command(
            [CLI, *args, "--workdir", self.directory, "--network-id", self.network],
            self.cli_env,
            timeout=timeout,
        )

    def owned(self):
        info = json.loads(command(["docker", "inspect", self.container], self.env))[0]
        require(
            info["Config"]["Labels"].get("com.supabase.cli.project") == self.project,
            "Container ownership mismatch",
        )

    def start(self):
        for port in (55480, 55481, 55482):
            with socket.socket() as s:
                s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                s.bind(("127.0.0.1", port))
        require(
            self.cli("--version").decode().strip() == "2.122.1", "CLI version mismatch"
        )
        self.cli("init")
        config = self.directory / "supabase/config.toml"
        text = config.read_text()
        text = re.sub(
            r"^project_id = .*",
            f'project_id = "{self.project}"',
            text,
            flags=re.MULTILINE,
        )

        def section(name, fields):
            nonlocal text
            pattern = r"(\[" + re.escape(name) + r"\]\n)(.*?)(?=\n\[|\Z)"

            def change(match):
                body = match[2]
                for key, value in fields.items():
                    body, n = re.subn(
                        r"^" + key + r" = .*",
                        key + " = " + value,
                        body,
                        flags=re.MULTILINE,
                    )
                    require(n == 1, "CLI config shape changed")
                return match[1] + body

            text, n = re.subn(pattern, change, text, flags=re.DOTALL)
            require(n == 1, "CLI config section missing")

        section("api", {"port": "55481"})
        section("db", {"port": "55482", "shadow_port": "55480", "major_version": "17"})
        section("db.seed", {"enabled": "false"})
        section(
            "auth",
            {"site_url": '"http://127.0.0.1:55481"', "additional_redirect_urls": "[]"},
        )
        section("auth.email", {"enable_confirmations": "false"})
        config.write_text(text)
        config.chmod(0o600)
        command(
            [
                "docker",
                "network",
                "create",
                "--opt",
                "com.docker.network.bridge.host_binding_ipv4=127.0.0.1",
                "--label",
                "piggievault.recovery=" + self.project,
                "--label",
                "com.supabase.cli.project=" + self.project,
                self.network,
            ],
            self.env,
        )
        self.network_created = True
        self.attempted = True
        try:
            self.cli(
                "start",
                "--exclude",
                "studio,realtime,imgproxy,mailpit,postgres-meta,edge-runtime,logflare,vector,supavisor",
                timeout=900,
            )
        except RuntimeError:
            audit = self.directory / "network-audit"
            if audit.exists():
                print("Docker launcher:", audit.read_text(), flush=True)
            names = (
                command(
                    [
                        "docker",
                        "ps",
                        "-a",
                        "--filter",
                        "label=com.supabase.cli.project=" + self.project,
                        "--format",
                        "{{.Names}}",
                    ],
                    self.env,
                )
                .decode()
                .splitlines()
            )
            for name in names:
                info = json.loads(command(["docker", "inspect", name], self.env))[0]
                print(
                    "Local startup state:",
                    name.split("_")[1],
                    info["State"]["Status"],
                    info["State"].get("Health", {}).get("Status"),
                    flush=True,
                )
            raise
        self.owned()
        net = json.loads(
            command(["docker", "network", "inspect", self.network], self.env)
        )[0]
        require(
            net["Labels"].get("piggievault.recovery") == self.project,
            "Network isolation mismatch",
        )
        names = (
            command(
                [
                    "docker",
                    "ps",
                    "-a",
                    "--filter",
                    "label=com.supabase.cli.project=" + self.project,
                    "--format",
                    "{{.Names}}",
                ],
                self.env,
            )
            .decode()
            .splitlines()
        )
        require(
            self.container in names and "supabase_kong_" + self.project in names,
            "Required recovery service missing",
        )
        for name in names:
            info = json.loads(command(["docker", "inspect", name], self.env))[0]
            assert_container_network(info, self.project, self.network)
            for bindings in info["NetworkSettings"]["Ports"].values():
                for binding in bindings or []:
                    print(
                        "Local port binding:",
                        name.split("_")[1],
                        binding["HostIp"],
                        binding["HostPort"],
                        flush=True,
                    )
        self.status = json.loads(self.cli("status", "--output", "json"))
        require(self.status["API_URL"] == API, "Unexpected API target")
        require(
            self.sql("show server_version_num;").startswith("17"),
            "PostgreSQL 17 required",
        )
        for binary in ("pg_dump", "pg_restore", "psql"):
            version = (
                command(
                    ["docker", "exec", self.container, binary, "--version"], self.env
                )
                .decode()
                .strip()
            )
            require(" 17." in version, "PostgreSQL client mismatch")
            print(version, flush=True)

    def close(self):
        if self.attempted:
            self.cli("stop", "--project-id", self.project, "--no-backup")
            if self.network_created:
                # Only remove the exact network this object successfully created.
                networks = (
                    command(
                        ["docker", "network", "ls", "--format", "{{.Name}}"], self.env
                    )
                    .decode()
                    .splitlines()
                )
                if self.network in networks:
                    command(["docker", "network", "rm", self.network], self.env)
                self.network_created = False
            for kind, args in [
                ("containers", ["docker", "ps", "-a", "--format", "{{.Names}}"]),
                ("volumes", ["docker", "volume", "ls", "--format", "{{.Name}}"]),
                ("networks", ["docker", "network", "ls", "--format", "{{.Name}}"]),
            ]:
                names = command(args, self.env).decode().splitlines()
                require(
                    not any(self.project in n for n in names),
                    "Cleanup incomplete: " + kind,
                )
            self.attempted = False
            self.status.clear()

    def sql(self, text, readonly=False):
        self.owned()
        if readonly:
            text = (
                "BEGIN READ ONLY; SET LOCAL statement_timeout='15s'; SET LOCAL lock_timeout='3s'; "
                + text
                + "; ROLLBACK;"
            )
        return (
            command(
                [
                    "docker",
                    "exec",
                    "-i",
                    self.container,
                    "psql",
                    "-X",
                    "-qAt",
                    "-v",
                    "ON_ERROR_STOP=1",
                    "-v",
                    "VERBOSITY=sqlstate",
                    "-U",
                    "postgres",
                    "-d",
                    "postgres",
                ],
                self.env,
                text.encode(),
            )
            .decode()
            .strip()
        )

    def api(
        self,
        path,
        method="GET",
        body=None,
        token=None,
        content="application/json",
        metadata=None,
        cache=None,
    ):
        url = API + path
        assert_api(url)
        headers = {
            "apikey": self.status["ANON_KEY"],
            "Authorization": "Bearer " + (token or self.status["SERVICE_ROLE_KEY"]),
            "Content-Type": content,
        }
        if metadata is not None:
            headers["x-metadata"] = base64.b64encode(
                json.dumps(metadata).encode()
            ).decode()
        if cache is not None:
            headers["cache-control"] = cache
        if isinstance(body, (dict, list)):
            body = json.dumps(body).encode()
        req = urllib.request.Request(url, data=body, headers=headers, method=method)
        opener = urllib.request.build_opener(
            urllib.request.ProxyHandler({}), NoRedirect()
        )
        try:
            with opener.open(req, timeout=30) as response:
                value = response.read(MAX_OBJECT + 1)
                require(len(value) <= MAX_OBJECT, "Object exceeds bound")
                return value
        except urllib.error.HTTPError as exc:
            raise RuntimeError("Local API failed with HTTP " + str(exc.code)) from None


def snapshot(stack):
    # Hash rows in SQL. No row values leave the DB except the encrypted dump.
    tables = [("public", t) for t in TABLES]
    auth_tables = json.loads(
        stack.sql(
            "select json_agg(tablename order by tablename) from pg_tables where schemaname='auth'",
            True,
        )
    )
    tables += [("auth", t) for t in auth_tables]
    tables += [("supabase_migrations", "schema_migrations")]
    result = {}
    for schema, table in tables:
        require(
            re.fullmatch(r"[a-z_]+", table) is not None, "Unexpected table identifier"
        )
        sql = f'''select json_build_object('count',count(*),'digest',md5(coalesce(string_agg(h,'' order by h),'')))
                  from (select md5(to_jsonb(t)::text) h from "{schema}"."{table}" t) q'''
        result[schema + "." + table] = json.loads(stack.sql(sql, True))
    return result


def security(stack):
    # Stable definitions instead of OIDs or generated platform roles.
    return json.loads(
        stack.sql(
            """select json_build_object(
      'tables',(select json_agg(x) from(select c.relname,c.relrowsecurity,c.relforcerowsecurity,c.relacl::text,
        pg_get_userbyid(c.relowner) owner from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='public' and c.relkind='r' order by 1)x),
      'policies',(select json_agg(x) from(select schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
        from pg_policies where schemaname in ('public','storage') order by 1,2,3)x),
      'role',(select json_agg(x) from(select rolname,rolsuper,rolinherit,rolcreaterole,rolcanlogin,rolbypassrls
        from pg_roles where rolname='pv_recovery_reader')x),
      'membership',(select json_agg(x) from(select pg_get_userbyid(roleid) role,pg_get_userbyid(member) member,
        admin_option,inherit_option,set_option from pg_auth_members where roleid='pv_recovery_reader'::regrole order by 1,2)x),
      'columns',(select json_agg(x) from(select table_name,column_name,data_type,is_nullable,column_default
        from information_schema.columns where table_schema='public' order by 1,2)x),
      'constraints',(select json_agg(x) from(select c.relname,k.conname,pg_get_constraintdef(k.oid) definition
        from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='public' order by 1,2)x),
      'indexes',(select json_agg(x) from(select tablename,indexname,indexdef from pg_indexes where schemaname='public' order by 1,2)x)
      ,'functions',(select json_agg(x) from(select p.proname,pg_get_functiondef(p.oid) definition,p.proacl::text,
        pg_get_userbyid(p.proowner) owner from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='public' and not exists(select 1 from pg_depend d where d.objid=p.oid and d.deptype='e') order by 1)x)
      ,'triggers',(select json_agg(x) from(select c.relname,t.tgname,pg_get_triggerdef(t.oid) definition
        from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='public' and not t.tgisinternal order by 1,2)x)
      ,'defaults',(select json_agg(x) from(select pg_get_userbyid(d.defaclrole) owner,d.defaclobjtype,d.defaclacl::text
        from pg_default_acl d join pg_namespace n on n.oid=d.defaclnamespace where n.nspname='public' order by 1,2)x)
    )""",
            True,
        )
    )


def managed_shape(stack):
    return stack.sql(
        """select md5(string_agg(v,'|' order by v)) from (
      select table_schema||'.'||table_name||'.'||column_name||':'||udt_name||':'||is_nullable as v
      from information_schema.columns where table_schema in ('auth','storage')) q""",
        True,
    )


def storage_backup(stack):
    buckets = json.loads(stack.api("/storage/v1/bucket"))
    metadata = json.loads(
        stack.sql(
            "select coalesce(json_agg(to_jsonb(o) order by bucket_id,name),'[]') from storage.objects o",
            True,
        )
    )
    objects = []
    for row in metadata:
        path = (
            "/storage/v1/object/"
            + urllib.parse.quote(row["bucket_id"], safe="")
            + "/"
            + urllib.parse.quote(row["name"], safe="/")
        )
        data = stack.api(path)
        require(len(data) == int(row["metadata"]["size"]), "Storage size mismatch")
        objects.append(
            {
                "metadata": row,
                "sha256": digest(data),
                "bytes": base64.b64encode(data).decode(),
            }
        )
    # Enumerate API pages independently of SQL; catch missing/extra API-visible keys.
    actual = set()
    for bucket in buckets:

        def walk(prefix, bucket=bucket):
            offset = 0
            while True:
                entries = json.loads(
                    stack.api(
                        "/storage/v1/object/list/"
                        + urllib.parse.quote(bucket["id"], safe=""),
                        "POST",
                        {
                            "prefix": prefix,
                            "limit": 100,
                            "offset": offset,
                            "sortBy": {"column": "name", "order": "asc"},
                        },
                    )
                )
                for entry in entries:
                    key = prefix + entry["name"]
                    if entry.get("id") is None:
                        walk(key + "/")
                    else:
                        actual.add((bucket["id"], key))
                if len(entries) < 100:
                    break
                offset += len(entries)
                require(offset < 10000, "Storage pagination bound exceeded")

        walk("")
    require(
        actual == {(x["bucket_id"], x["name"]) for x in metadata},
        "Storage enumeration mismatch",
    )
    # Second GET verifies bytes while controlled synthetic fixture is quiescent.
    for obj in objects:
        r = obj["metadata"]
        path = (
            "/storage/v1/object/"
            + urllib.parse.quote(r["bucket_id"], safe="")
            + "/"
            + urllib.parse.quote(r["name"], safe="/")
        )
        require(
            digest(stack.api(path)) == obj["sha256"], "Object changed during export"
        )
    again = json.loads(
        stack.sql(
            "select coalesce(json_agg(to_jsonb(o) order by bucket_id,name),'[]') from storage.objects o",
            True,
        )
    )
    require(again == metadata, "Storage metadata changed during export")
    return {"buckets": buckets, "objects": objects}


def export(stack):
    before = snapshot(stack)
    files = {}
    specs = {
        "roles.sql": ["--role-only"],
        "schema.sql": ["--schema", "public"],
        "data.sql": ["--schema", "public,auth", "--data-only", "--use-copy"],
        "history_schema.sql": ["--schema", "supabase_migrations"],
        "history_data.sql": [
            "--schema",
            "supabase_migrations",
            "--data-only",
            "--use-copy",
        ],
    }
    for name, args in specs.items():
        value = stack.cli("db", "dump", "--local", *args)
        require(value.strip(), "Empty database export")
        files[name] = value.decode()
        if name == "roles.sql":
            print(
                "Role export targets: "
                + ", ".join(
                    re.findall(r'(?:CREATE|ALTER) ROLE "?([a-z_]+)', files[name])
                ),
                flush=True,
            )
    # Policies on managed Storage are not part of the public schema export.
    files["storage_policies.sql"] = stack.sql(
        """select string_agg(format(
        'CREATE POLICY %I ON storage.%I AS %s FOR %s TO %s%s%s;',policyname,tablename,permissive,cmd,
        array_to_string(roles,','),case when qual is null then '' else ' USING ('||qual||')' end,
        case when with_check is null then '' else ' WITH CHECK ('||with_check||')' end),E'\\n' order by policyname)
        from pg_policies where schemaname='storage'""",
        True,
    )
    # pg_dump assumes default PUBLIC EXECUTE; destination Supabase also has
    # explicit anon/authenticated defaults. Replay the full source function ACL
    # so those destination defaults cannot silently broaden execution rights.
    files["function_acl.sql"] = stack.sql(
        """select coalesce(string_agg(stmt,E'\\n' order by name),'') from (
      select p.proname as name,format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC,anon,authenticated,service_role,pv_recovery_reader;',
        p.proname,pg_get_function_identity_arguments(p.oid)) || E'\\n' || coalesce((select string_agg(format(
        'GRANT EXECUTE ON FUNCTION public.%I(%s) TO %s%s;',p.proname,pg_get_function_identity_arguments(p.oid),
        case when a.grantee=0 then 'PUBLIC' else quote_ident(pg_get_userbyid(a.grantee)) end,
        case when a.is_grantable then ' WITH GRANT OPTION' else '' end),E'\\n' order by a.grantee)
        from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a where a.privilege_type='EXECUTE'),'') as stmt
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
      and not exists(select 1 from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')) q""",
        True,
    )
    seen = set()
    for name in ("data.sql", "history_data.sql"):
        copied = [
            t.replace('"', "")
            for t in re.findall(r'^COPY ([\w."_]+) ', files[name], re.MULTILINE)
        ]
        print("Export table inventory " + name + ": " + ", ".join(copied), flush=True)
        require(copied and not (seen & set(copied)), "Overlapping data export")
        seen.update(copied)
    require(all("public." + t in seen for t in TABLES), "Application table omitted")
    require(
        "auth.users" in seen
        and "auth.identities" in seen
        and "supabase_migrations.schema_migrations" in seen,
        "Required data omitted",
    )
    require(
        not any(t.startswith("storage.") for t in seen),
        "Storage metadata would be restored twice",
    )
    storage = storage_backup(stack)
    require(snapshot(stack) == before, "Database changed during export")
    result = {
        "version": 1,
        "synthetic_only": True,
        "source_project": stack.project,
        "managed_shape": managed_shape(stack),
        "sql": files,
        "extensions": json.loads(
            stack.sql(
                "select json_agg(x) from(select extname,extversion,n.nspname from pg_extension e join pg_namespace n on n.oid=e.extnamespace where extname in ('vector','pgcrypto') order by 1)x",
                True,
            )
        ),
        "sql_sha256": {k: digest(v.encode()) for k, v in files.items()},
        "rows": before,
        "security": security(stack),
        "storage": storage,
    }
    require(
        len(json.dumps(result).encode()) <= MAX_ARCHIVE, "Archive exceeds memory bound"
    )
    print(
        "PASS: disjoint public/Auth, migration-history and Storage exports", flush=True
    )
    return result


def verify_archive(archive):
    require(
        archive["version"] == 1
        and archive["synthetic_only"] is True
        and re.fullmatch(r"pv-recovery-[a-f0-9]{24}", archive["source_project"]),
        "Archive identity refused",
    )
    names = {
        "roles.sql",
        "schema.sql",
        "data.sql",
        "history_schema.sql",
        "history_data.sql",
        "storage_policies.sql",
        "function_acl.sql",
    }
    require(
        set(archive["sql"]) == names and set(archive["sql_sha256"]) == names,
        "Archive files mismatch",
    )
    for name, data in archive["sql"].items():
        require(
            digest(data.encode()) == archive["sql_sha256"][name],
            "SQL checksum mismatch",
        )
    keys = set()
    for obj in archive["storage"]["objects"]:
        row = obj["metadata"]
        key = (row["bucket_id"], row["name"])
        require(key not in keys, "Duplicate object")
        keys.add(key)
        data = base64.b64decode(obj["bytes"], validate=True)
        require(
            len(data) <= MAX_OBJECT and digest(data) == obj["sha256"],
            "Object checksum mismatch",
        )


def restore(stack, archive):
    verify_archive(archive)
    require(stack.project != archive["source_project"], "Restore-to-source refused")
    require(
        managed_shape(stack) == archive["managed_shape"],
        "Managed schema version mismatch",
    )
    require(
        stack.sql("select count(*) from auth.users", True) == "0",
        "Target Auth is not empty",
    )
    require(
        stack.sql("select count(*) from pg_tables where schemaname='public'", True)
        == "0",
        "Target public schema is not empty",
    )
    for ext in archive["extensions"]:
        require(
            ext["extname"] in ("vector", "pgcrypto")
            and ext["nspname"] in ("public", "extensions")
            and re.fullmatch(r"[0-9.]+", ext["extversion"]),
            "Unreviewed extension",
        )
        stack.sql(
            'CREATE EXTENSION IF NOT EXISTS "'
            + ext["extname"]
            + '" WITH SCHEMA "'
            + ext["nspname"]
            + '" VERSION '
            + sql_literal(ext["extversion"])
            + ";"
        )
    actual_ext = json.loads(
        stack.sql(
            "select json_agg(x) from(select extname,extversion,n.nspname from pg_extension e join pg_namespace n on n.oid=e.extnamespace where extname in ('vector','pgcrypto') order by 1)x",
            True,
        )
    )
    require(actual_ext == archive["extensions"], "Extension identity/version mismatch")
    f = archive["sql"]
    # Official Supabase import pattern, restricted to our generated local container.
    # CLI roles export also contains managed roles on this platform. Restore
    # only the explicitly reviewed custom role, retaining the original export.
    role = archive["security"]["role"]
    require(
        role
        == [
            {
                "rolname": "pv_recovery_reader",
                "rolsuper": False,
                "rolinherit": False,
                "rolcreaterole": False,
                "rolcanlogin": False,
                "rolbypassrls": False,
            }
        ],
        "Custom role differs from reviewed local role",
    )
    expected_membership = [
        {
            "role": "pv_recovery_reader",
            "member": "postgres",
            "admin_option": True,
            "inherit_option": False,
            "set_option": False,
        }
    ]
    require(
        archive["security"]["membership"] == expected_membership,
        "Unreviewed role membership",
    )
    custom_roles = "CREATE ROLE pv_recovery_reader NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;"
    stack.sql(
        "BEGIN;\n\\echo PV_PHASE_ROLES\n"
        + custom_roles
        + "\n\\echo PV_PHASE_SCHEMA\n"
        + f["schema.sql"]
        + "\n\\echo PV_PHASE_FUNCTION_ACL\n"
        + f["function_acl.sql"]
        + "\n\\echo PV_PHASE_POLICIES\n"
        + f["storage_policies.sql"]
        + "\n\\echo PV_PHASE_REPLICA\nSET LOCAL session_replication_role=replica;\n\\echo PV_PHASE_DATA\n"
        + f["data.sql"]
        + "\n\\echo PV_PHASE_HISTORY_SCHEMA\n"
        + f["history_schema.sql"]
        + "\n\\echo PV_PHASE_HISTORY_DATA\n"
        + f["history_data.sql"]
        + "\nSET LOCAL session_replication_role=origin;\nCOMMIT;"
    )
    restored_rows = snapshot(stack)
    different_rows = sorted(
        k
        for k in set(restored_rows) | set(archive["rows"])
        if restored_rows.get(k) != archive["rows"].get(k)
    )
    require(
        not different_rows,
        "Database/Auth/history preservation mismatch: " + ", ".join(different_rows),
    )
    restored_security = security(stack)
    different_security = sorted(
        k
        for k in set(restored_security) | set(archive["security"])
        if restored_security.get(k) != archive["security"].get(k)
    )
    for group in different_security:
        before, after = archive["security"].get(group), restored_security.get(group)
        if (
            isinstance(before, list)
            and isinstance(after, list)
            and len(before) == len(after)
        ):
            fields = sorted(
                {
                    field
                    for left, right in zip(before, after)
                    for field in set(left) | set(right)
                    if left.get(field) != right.get(field)
                }
            )
            print(
                "Security difference fields " + group + ": " + ", ".join(fields),
                flush=True,
            )
    require(
        not different_security,
        "Security preservation mismatch: " + ", ".join(different_security),
    )
    foreign_keys(stack)
    for bucket in archive["storage"]["buckets"]:
        stack.api(
            "/storage/v1/bucket",
            "POST",
            {
                k: bucket[k]
                for k in (
                    "id",
                    "name",
                    "public",
                    "file_size_limit",
                    "allowed_mime_types",
                )
                if k in bucket
            },
        )
    for obj in archive["storage"]["objects"]:
        row = obj["metadata"]
        path = (
            "/storage/v1/object/"
            + urllib.parse.quote(row["bucket_id"], safe="")
            + "/"
            + urllib.parse.quote(row["name"], safe="/")
        )
        owner = row.get("owner_id") or row.get("owner")
        token = local_owner_token(stack, owner) if owner else None
        stack.api(
            path,
            "POST",
            base64.b64decode(obj["bytes"]),
            token=token,
            content=row["metadata"].get("mimetype", "application/octet-stream"),
            metadata=row.get("user_metadata"),
            cache=row["metadata"].get("cacheControl"),
        )
        require(
            digest(stack.api(path)) == obj["sha256"], "Restored object bytes mismatch"
        )
    restored = storage_backup(stack)
    require(
        len(restored["objects"]) == len(archive["storage"]["objects"]),
        "Restored object count mismatch",
    )

    def identity(obj):
        row = obj["metadata"]
        return (
            row["bucket_id"],
            row["name"],
            row.get("owner"),
            row.get("owner_id"),
            row["metadata"].get("mimetype"),
            row["metadata"].get("cacheControl"),
            json.dumps(row.get("user_metadata"), sort_keys=True),
            obj["sha256"],
        )

    require(
        sorted(map(identity, restored["objects"]))
        == sorted(map(identity, archive["storage"]["objects"])),
        "Storage ownership/content-type preservation mismatch",
    )

    def bucket_identity(bucket):
        return {
            k: bucket.get(k)
            for k in ("id", "name", "public", "file_size_limit", "allowed_mime_types")
        }

    require(
        sorted(map(bucket_identity, restored["buckets"]), key=lambda x: x["id"])
        == sorted(
            map(bucket_identity, archive["storage"]["buckets"]), key=lambda x: x["id"]
        ),
        "Bucket settings preservation mismatch",
    )
    print(
        "PASS: restored Auth/application/history digests, RLS, roles, grants and object bytes",
        flush=True,
    )


def local_owner_token(stack, owner):
    # Only fresh local keys; never signs a token for a hosted project.
    require(
        re.fullmatch(r"pv-recovery-[a-f0-9]{24}", stack.project),
        "Local owner token refused",
    )
    uuid.UUID(owner)

    def b64(data):
        return base64.urlsafe_b64encode(data).rstrip(b"=")

    header = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    payload = b64(
        json.dumps(
            {
                "sub": owner,
                "role": "authenticated",
                "aud": "authenticated",
                "exp": int(time.time()) + 300,
            }
        ).encode()
    )
    data = header + b"." + payload
    return (
        data
        + b"."
        + b64(
            hmac.new(stack.status["JWT_SECRET"].encode(), data, hashlib.sha256).digest()
        )
    ).decode()


def foreign_keys(stack):
    # Validate actual rows, not convalidated flags after replica-mode COPY.
    checks = json.loads(
        stack.sql(
            """select coalesce(json_agg(x),'[]') from (
      select ns.nspname src_schema,c.relname src,nt.nspname dst_schema,t.relname dst,
      (select json_agg(a.attname order by ord) from unnest(k.conkey) with ordinality u(num,ord)
        join pg_attribute a on a.attrelid=k.conrelid and a.attnum=u.num) src_cols,
      (select json_agg(a.attname order by ord) from unnest(k.confkey) with ordinality u(num,ord)
        join pg_attribute a on a.attrelid=k.confrelid and a.attnum=u.num) dst_cols
      from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace ns on ns.oid=c.relnamespace
      join pg_class t on t.oid=k.confrelid join pg_namespace nt on nt.oid=t.relnamespace
      where k.contype='f' and ns.nspname in ('public','auth')) x""",
            True,
        )
    )

    def ident(value):
        require(re.fullmatch(r"[a-z_]+", value), "Unexpected FK identifier")
        return '"' + value + '"'

    for c in checks:
        nonnull = " AND ".join("s." + ident(a) + " IS NOT NULL" for a in c["src_cols"])
        join = " AND ".join(
            "s." + ident(a) + "=d." + ident(b)
            for a, b in zip(c["src_cols"], c["dst_cols"])
        )
        q = (
            "SELECT count(*) FROM "
            + ident(c["src_schema"])
            + "."
            + ident(c["src"])
            + " s WHERE "
            + nonnull
        )
        q += (
            " AND NOT EXISTS(SELECT 1 FROM "
            + ident(c["dst_schema"])
            + "."
            + ident(c["dst"])
            + " d WHERE "
            + join
            + ")"
        )
        require(stack.sql(q, True) == "0", "Restored foreign-key violation")
    print("PASS: actual public/Auth foreign-key consistency after COPY", flush=True)


def seed(stack):
    stack.sql(
        "CREATE SCHEMA IF NOT EXISTS supabase_migrations; CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (version text primary key, statements text[], name text);"
    )
    for p in sorted((ROOT / "supabase/migrations").glob("*.sql"))[:9]:
        print("Preparing synthetic schema " + p.name[:4], flush=True)
        source = p.read_text()
        stack.sql(source)
        stack.sql(
            "INSERT INTO supabase_migrations.schema_migrations VALUES ("
            + sql_literal(p.name[:4])
            + ",ARRAY["
            + sql_literal(source)
            + "],"
            + sql_literal(p.stem[5:])
            + ");"
        )
    users = []
    print("Preparing synthetic Auth and Storage fixtures", flush=True)
    for number in range(2):
        password = secrets.token_urlsafe(32)
        email = f"recovery-{uuid.uuid4().hex}-{number}@example.invalid"
        user = json.loads(
            stack.api(
                "/auth/v1/admin/users",
                "POST",
                {"email": email, "password": password, "email_confirm": True},
            )
        )
        users.append({"id": user["id"], "email": email, "password": password})
        # Populate real synthetic session/refresh-token rows for Auth preservation.
        stack.api(
            "/auth/v1/token?grant_type=password",
            "POST",
            {"email": email, "password": password},
        )
    # A generated valid PNG, never private media.
    import struct
    import zlib

    def chunk(kind, data):
        return (
            struct.pack("!I", len(data))
            + kind
            + data
            + struct.pack("!I", zlib.crc32(kind + data))
        )

    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack("!2I5B", 2, 2, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress((b"\x00" + b"\x40\x80\x20" * 2) * 2))
        + chunk(b"IEND", b"")
    )
    photo_ids = []
    for user in users:
        photo = str(uuid.uuid4())
        pet = str(uuid.uuid4())
        album = str(uuid.uuid4())
        path = user["id"] + "/" + photo + ".png"
        token = local_owner_token(stack, user["id"])
        stack.api(
            "/storage/v1/object/user-photos/" + path,
            "POST",
            png,
            token=token,
            content="image/png",
            metadata={"fixture": "synthetic-only"},
            cache="max-age=1800",
        )
        stack.api(
            "/storage/v1/object/pet-avatars/" + user["id"] + "/avatar.png",
            "POST",
            png,
            token=token,
            content="image/png",
        )
        u = sql_literal(user["id"])
        ph = sql_literal(photo)
        pe = sql_literal(pet)
        al = sql_literal(album)
        stack.sql(f"""INSERT INTO public.profiles(id,display_name) VALUES ({u},'Synthetic');
          INSERT INTO public.pets(id,user_id,name,sex) VALUES ({pe},{u},'Synthetic pet','unknown');
          INSERT INTO public.photos(id,user_id,storage_path,file_name,file_size,mime_type) VALUES
            ({ph},{u},{sql_literal(path)},'synthetic.png',{len(png)},'image/png');
          INSERT INTO public.albums(id,user_id,title) VALUES ({al},{u},'Synthetic album');
          INSERT INTO public.album_photos(album_id,photo_id,user_id) VALUES ({al},{ph},{u});
          INSERT INTO public.weight_records(pet_id,user_id,weight_grams,recorded_at) VALUES ({pe},{u},900,'2026-01-01');
          INSERT INTO public.health_records(pet_id,user_id,record_date,title,record_type) VALUES ({pe},{u},'2026-01-01','Synthetic','general');
          INSERT INTO public.pet_reference_photos(pet_id,user_id,photo_id) VALUES ({pe},{u},{ph});
          INSERT INTO public.photo_pet_predictions(photo_id,user_id,prediction_status,prediction_source) VALUES ({ph},{u},'unknown','manual');""")
        photo_ids.append(photo)
    print("Preparing synthetic role fixture", flush=True)
    # PG17 creates the administrator membership itself; do not regrant it to self.
    stack.sql(
        "CREATE ROLE pv_recovery_reader NOLOGIN NOINHERIT; GRANT SELECT ON public.photos TO pv_recovery_reader;"
    )
    stack.sql("""CREATE FUNCTION public.recovery_probe() RETURNS boolean LANGUAGE sql SET search_path='' AS 'SELECT true';
      REVOKE ALL ON FUNCTION public.recovery_probe() FROM PUBLIC,anon,authenticated;
      GRANT EXECUTE ON FUNCTION public.recovery_probe() TO pv_recovery_reader;
      ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT SELECT ON TABLES TO pv_recovery_reader;
      CREATE FUNCTION public.recovery_trigger_probe() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS
        'BEGIN RETURN NEW; END';
      REVOKE ALL ON FUNCTION public.recovery_trigger_probe() FROM PUBLIC,anon,authenticated;
      CREATE TRIGGER recovery_fixture BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.recovery_trigger_probe();""")
    return users, photo_ids


def behavior(stack, users, photo_ids):
    # Checks execute after preservation snapshots; only synthetic identities exist.
    stack.sql("NOTIFY pgrst, 'reload schema';")
    baseline = {k: v for k, v in snapshot(stack).items() if k.startswith("public.")}
    require(
        stack.sql(
            "select not has_function_privilege('anon','public.recovery_probe()','EXECUTE') and not has_function_privilege('authenticated','public.recovery_probe()','EXECUTE') and has_function_privilege('pv_recovery_reader','public.recovery_probe()','EXECUTE')",
            True,
        )
        == "t",
        "Restricted function execution grants changed",
    )
    for user, photo in zip(users, photo_ids):
        login = json.loads(
            stack.api(
                "/auth/v1/token?grant_type=password",
                "POST",
                {"email": user["email"], "password": user["password"]},
            )
        )
        token = login["access_token"]
        rows = json.loads(stack.api("/rest/v1/photos?select=id", token=token))
        require(rows == [{"id": photo}], "Cross-user RLS read failure")
        other = next(p for p in photo_ids if p != photo)
        rows = json.loads(
            stack.api("/rest/v1/photos?id=eq." + other + "&select=id", token=token)
        )
        require(rows == [], "Cross-user row visible")
        stack.api(
            "/rest/v1/photos?id=eq." + other,
            "PATCH",
            {"display_name": "must-not-save"},
            token=token,
        )
        own_path = "/storage/v1/object/user-photos/" + user["id"] + "/" + photo + ".png"
        require(
            stack.api(own_path, token=token).startswith(b"\x89PNG"),
            "Owned Storage read failed",
        )
        other_user = next(u for u in users if u["id"] != user["id"])
        try:
            stack.api(
                "/storage/v1/object/user-photos/"
                + other_user["id"]
                + "/"
                + other
                + ".png",
                token=token,
            )
        except RuntimeError as exc:
            require(
                str(exc)
                in (
                    "Local API failed with HTTP 400",
                    "Local API failed with HTTP 403",
                    "Local API failed with HTTP 404",
                ),
                "Unexpected Storage denial result",
            )
        else:
            raise RuntimeError("Cross-user Storage read permitted")
    require(
        json.loads(
            stack.api("/rest/v1/photos?select=id", token=stack.status["ANON_KEY"])
        )
        == [],
        "Anonymous RLS failure",
    )
    require(
        {k: v for k, v in snapshot(stack).items() if k.startswith("public.")}
        == baseline,
        "Cross-user probe modified application data",
    )
    print(
        "PASS: restored login, PostgREST read/write isolation, Storage isolation and restricted function grants",
        flush=True,
    )


def main():
    require(sys.argv[1:] == ["rehearse"], "Only the synthetic rehearse command exists")
    os.umask(0o077)
    env = environment()
    context = json.loads(command(["docker", "context", "inspect"], env))
    require(
        context[0]["Endpoints"]["docker"]["Host"].startswith("unix://"),
        "Remote Docker refused",
    )
    RUNS.mkdir(parents=True, exist_ok=True, mode=0o700)
    run = RUNS / ("run-" + secrets.token_hex(12))
    run.mkdir(mode=0o700)
    env["TMPDIR"] = str(run)
    stacks = []
    start = time.monotonic()
    try:
        source = Stack(run, env)
        stacks.append(source)
        print("Starting fresh synthetic source", flush=True)
        source.start()
        users, photos = seed(source)
        archive = export(source)
        password = secrets.token_urlsafe(48)
        sealed = envelope("seal", json.dumps(archive), password, env)
        path = run / "synthetic.pvbackup"
        path.write_bytes(sealed)
        path.chmod(0o600)
        archive_hash = digest(sealed)
        require(
            digest(path.read_bytes()) == archive_hash,
            "Encrypted archive disk checksum mismatch",
        )
        opened = json.loads(envelope("open", path.read_text(), password, env))
        verify_archive(opened)
        require(opened == archive, "Encrypted archive roundtrip mismatch")
        damaged = json.loads(sealed)
        raw = bytearray(base64.b64decode(damaged["ciphertext"]))
        raw[0] ^= 1
        damaged["ciphertext"] = base64.b64encode(raw).decode()
        try:
            envelope("open", json.dumps(damaged), password, env)
        except RuntimeError:
            pass
        else:
            raise RuntimeError("Tampered archive accepted")
        print(
            "PASS: encrypted manifest/archive, SHA-256 and tamper rejection", flush=True
        )
        source.close()
        target = Stack(run, env)
        stacks.append(target)
        print("Starting a different empty restore target", flush=True)
        target.start()
        restore(target, opened)
        behavior(target, users, photos)
        print(
            "PASS: complete synthetic rehearsal; elapsed seconds",
            round(time.monotonic() - start),
            flush=True,
        )
    finally:
        clean = True
        for stack in reversed(stacks):
            try:
                stack.close()
            except Exception:  # noqa: BLE001 - attempt every cleanup without exposing payloads
                clean = False
                print(
                    "STOP: targeted cleanup required for " + stack.project, flush=True
                )
        if clean:
            shutil.rmtree(run)
            print(
                "PASS: generated containers, volumes, networks and private run files removed",
                flush=True,
            )
        else:
            raise RuntimeError("Cleanup incomplete")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:  # noqa: BLE001 - redact all unexpected errors at process boundary
        # Only our fixed messages, not subprocess/HTTP payloads or locals.
        if type(exc) is RuntimeError:
            print("STOP:", str(exc), file=sys.stderr)
        else:
            print("STOP:", type(exc).__name__, file=sys.stderr)
        sys.exit(1)
