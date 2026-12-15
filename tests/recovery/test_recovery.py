"""Offline safety/integrity tests; no Docker, database or hosted access."""

import base64
import copy
import importlib.util
import json
import os
import secrets
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location(
    "recovery", ROOT / "scripts/recovery/local_rehearsal.py"
)
r = importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)
guard_spec = importlib.util.spec_from_file_location(
    "docker_guard", ROOT / "scripts/recovery/docker_guard.py"
)
guard = importlib.util.module_from_spec(guard_spec)
guard_spec.loader.exec_module(guard)


class RecoveryTests(unittest.TestCase):
    def test_effective_network_rejects_wildcard_ipv4_ipv6_and_unknown_binding(self):
        project = "pv-recovery-" + "a" * 24
        network = project + "-network"
        info = {
            "Config": {"Labels": {"com.supabase.cli.project": project}},
            "HostConfig": {
                "NetworkMode": network,
                "PublishAllPorts": False,
                "PortBindings": {
                    "5432/tcp": [{"HostIp": "127.0.0.1", "HostPort": "55482"}]
                },
            },
            "NetworkSettings": {
                "Networks": {network: {}},
                "Ports": {"5432/tcp": [{"HostIp": "127.0.0.1", "HostPort": "55482"}]},
            },
        }
        r.assert_container_network(info, project, network)
        for address in ("0.0.0.0", "::", "", "192.0.2.1", None):
            for area, key in (
                ("NetworkSettings", "Ports"),
                ("HostConfig", "PortBindings"),
            ):
                changed = copy.deepcopy(info)
                changed[area][key]["5432/tcp"][0]["HostIp"] = address
                with (
                    self.subTest(address=address, area=area),
                    self.assertRaises(RuntimeError),
                ):
                    r.assert_container_network(changed, project, network)
        info["NetworkSettings"]["Ports"] = {"5432/tcp": None}
        info["HostConfig"]["PortBindings"] = {}
        r.assert_container_network(info, project, network)
        info["HostConfig"]["NetworkMode"] = "host"
        with self.assertRaises(RuntimeError):
            r.assert_container_network(info, project, network)

    def test_docker_launcher_only_rewrites_reviewed_owned_ports(self):
        project = "pv-recovery-" + "a" * 24
        network = project + "-network"
        args = [
            "create",
            "--name",
            "supabase_db_" + project,
            "--network",
            network,
            "-p",
            "55482:5432",
            "synthetic-image",
        ]
        result = guard.guarded_args(args, project, network)
        self.assertEqual(result[-2], "127.0.0.1:55482:5432")
        self.assertNotIn(
            "-p", guard.guarded_args(args, project, network, unpublished_db=True)
        )
        for bad in (args + ["-P"], args + ["--publish=5432:5432"], args[:]):
            if bad == args:
                bad[bad.index("55482:5432")] = "5432:5432"
            with self.assertRaises(ValueError):
                guard.guarded_args(bad, project, network)
        changed = args.copy()
        changed[2] = "unrelated-db"
        with self.assertRaises(ValueError):
            guard.guarded_args(changed, project, network)

    def test_local_targets_only(self):
        r.assert_api(r.API + "/storage/v1/bucket")
        for url in (
            "https://example.supabase.co",
            "http://localhost:55481",
            "http://127.0.0.1:54321",
            "http://127.0.0.1:55481@evil.test",
            "http://user:password@127.0.0.1:55481",
        ):
            with self.subTest(url=url), self.assertRaises(RuntimeError):
                r.assert_api(url)

    def test_inherited_credentials_rejected(self):
        for key in (
            "SUPABASE_ACCESS_TOKEN",
            "NEXT_PUBLIC_SUPABASE_URL",
            "PGPASSWORD",
            "DOCKER_HOST",
            "NODE_OPTIONS",
            "AI_SERVICE_URL",
        ):
            with (
                self.subTest(key=key),
                patch.dict(os.environ, {key: "synthetic"}, clear=True),
                self.assertRaises(RuntimeError),
            ):
                r.environment()

    def test_environment_drops_proxy_and_preload_settings(self):
        with (
            patch.dict(
                os.environ,
                {
                    "PATH": "/bin",
                    "HTTPS_PROXY": "http://example.invalid",
                    "SUPABASE_CLI_BINARY_OVERRIDE": "bad",
                },
                clear=True,
            ),
            self.assertRaises(RuntimeError),
        ):
            r.environment()

    def test_encryption_and_authentication(self):
        env = {k: os.environ[k] for k in ("PATH", "HOME") if k in os.environ}
        password = secrets.token_urlsafe(48)
        plaintext = json.dumps({"manifest": ["synthetic"], "sql": "synthetic"})
        sealed = r.envelope("seal", plaintext, password, env).decode()
        self.assertNotIn("synthetic", sealed)
        self.assertEqual(r.envelope("open", sealed, password, env).decode(), plaintext)
        with self.assertRaises(RuntimeError):
            r.envelope("open", sealed, secrets.token_urlsafe(48), env)
        payload = json.loads(sealed)
        payload["tag"] = base64.b64encode(bytes(16)).decode()
        with self.assertRaises(RuntimeError):
            r.envelope("open", json.dumps(payload), password, env)

    def test_manifest_rejects_sql_tampering_and_duplicate_objects(self):
        files = {
            k: "synthetic"
            for k in (
                "roles.sql",
                "schema.sql",
                "data.sql",
                "history_schema.sql",
                "history_data.sql",
                "storage_policies.sql",
                "function_acl.sql",
            )
        }
        obj = {
            "metadata": {"bucket_id": "synthetic", "name": "a"},
            "bytes": base64.b64encode(b"fixture").decode(),
            "sha256": r.digest(b"fixture"),
        }
        archive = {
            "version": 1,
            "synthetic_only": True,
            "source_project": "pv-recovery-" + "a" * 24,
            "sql": files,
            "sql_sha256": {k: r.digest(v.encode()) for k, v in files.items()},
            "storage": {"objects": [obj]},
        }
        r.verify_archive(archive)
        changed = copy.deepcopy(archive)
        changed["sql"]["data.sql"] += "tampered"
        with self.assertRaises(RuntimeError):
            r.verify_archive(changed)
        archive["storage"]["objects"].append(obj)
        with self.assertRaises(RuntimeError):
            r.verify_archive(archive)

    def test_redirects_are_never_followed(self):
        with self.assertRaises(RuntimeError):
            r.NoRedirect().redirect_request(
                None, None, 302, "redirect", {}, "https://example.supabase.co"
            )

    def test_cli_rejects_hosted_arguments_before_docker(self):
        with (
            patch.object(
                r.sys,
                "argv",
                [
                    "local_rehearsal.py",
                    "rehearse",
                    "--db-url",
                    "https://example.supabase.co",
                ],
            ),
            patch.object(r, "command") as command,
        ):
            with self.assertRaises(RuntimeError):
                r.main()
            command.assert_not_called()

    def test_restore_to_source_rejected_before_any_sql(self):
        from types import SimpleNamespace

        source = "pv-recovery-" + "a" * 24
        with (
            patch.object(r, "verify_archive"),
            patch.object(r, "managed_shape") as shape,
        ):
            with self.assertRaises(RuntimeError):
                r.restore(SimpleNamespace(project=source), {"source_project": source})
            shape.assert_not_called()


if __name__ == "__main__":
    unittest.main()
