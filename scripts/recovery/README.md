# Local recovery tooling

This is an **offline preparation / synthetic-only** harness. It has no hosted
export, hosted restore, URL override, existing-stack reuse, or production mode.
Do not adapt a generated session to a hosted project. Production execution needs
a separately reviewed adapter, credential handling, freeze and explicit approval.

## Commands

From the repository root, with Docker Desktop available:

```sh
python3 -m unittest discover -s tests/recovery -p 'test_*.py'
python3 scripts/recovery/local_rehearsal.py rehearse
```

Supabase CLI is pinned to 2.122.1 in the repository. Python uses its standard
library; Node's built-in crypto supplies scrypt and AES-256-GCM. No extra Python
package or host PostgreSQL installation is required: the generated Supabase DB
container provides PostgreSQL 17 `pg_dump`, `pg_restore`, and `psql`. Restoration
uses `psql` because the CLI exports plain SQL, not pg_restore custom archives.
The Docker context must use a local Unix socket. Ports 55480–55482 must be free.
CLI startup may pull missing public images; it never contacts a hosted project.

The pinned CLI's installed container builder emits `-p hostPort:containerPort`
without a host address. On Docker 29.8.1 this produced IPv4/IPv6 wildcard
publication even though inspection confirmed the bridge retained
`com.docker.network.bridge.host_binding_ipv4=127.0.0.1`. That network default
alone is therefore insufficient here; this does not identify the underlying
Docker implementation defect.

A private per-run Docker launcher now converts only the two reviewed, generated
containers' mappings to `127.0.0.1:55482:5432` (database) and
`127.0.0.1:55481:8000` (API). Unknown ports, container ownership, networks or
publication syntax are refused. It changes neither the installed CLI nor global
Docker settings. All other services remain unpublished on the generated bridge.
The launcher is removed with the private run directory.

The fail-closed guard inspects **both** requested and effective bindings for
every project container before fixtures. Wildcard IPv4, wildcard IPv6, blank or
unknown host addresses, host networking, publish-all and extra networks abort.
Both successful source and restore targets reported only the explicit IPv4
loopback bindings; no IPv6 ports were published. Unit regression tests cover
wildcard exposure even when the requested configuration is loopback-only.

Removing database publication was tested but CLI startup failed and cleaned up.
The installed CLI's `DbSetup.connectLocalPostgres` opens a host-side database
connection using the configured database port; the current bootstrap therefore
needs that port. SQL validation itself uses `docker exec`. Moving bootstrap and
dump orchestration entirely inside Docker would be a larger replacement of the
tested CLI workflow. An internal Docker network also failed startup previously.
The selected bridge is isolated from unrelated containers but is not an outbound
firewall or an air gap; public image pulls may still occur.

The launcher rejects inherited hosted-service settings, proxies are not passed to
API requests, the CLI uses a fresh private configuration directory, and all data
API requests accept only `http://127.0.0.1:55481`. Redirects are refused. Container
project labels are checked before SQL. Neither `.env.local` nor the linked
repository Supabase state is read. Generated keys remain in memory or CLI-owned
private synthetic state; command output and errors never print them.

## Archive and overlap boundaries

The source is a new 0009 fixture with synthetic Auth users and generated PNGs.
Exports explicitly separate:

| Component | Source | Restore |
| --- | --- | --- |
| Custom roles | CLI `db dump --local --role-only` + catalog | Checked custom-role overlay before schema; managed-role statements are not replayed |
| Public schema | CLI `--schema public` | Tables/constraints/RLS/grants |
| Public function execution ACLs | Catalog-generated complete ACL overlay | Remove destination defaults, then restore source grants |
| Public + Auth data | CLI `--schema public,auth --data-only --use-copy` | One data import |
| Migration history | Separate schema and COPY data exports | One history import |
| Storage policies | Catalog-generated policy DDL | Managed-schema overlay only |
| Storage buckets/objects | Storage API + private SQL metadata inventory | API creates buckets and bytes |

The COPY table lists must not overlap; Storage data is deliberately absent from
the SQL data import. Restoring `storage.objects` and then creating the same
objects via the API is not this restore strategy. Managed Auth/Storage tables and
roles come from the fresh stack. Source/target managed-column fingerprints must
match; mismatch aborts before import. Original SQL is archived unchanged.

The pinned CLI's role export includes statements for `anon`, `authenticated` and
`authenticator`; replaying them as the non-superuser `postgres` failed locally.
The restore instead requires the exact expected custom NOLOGIN role and PG17
administrator membership, recreates that role, and compares the resulting catalog
and grants. This is an explicit synthetic-fixture allowlist, not a generic role
translator. Hosted roles need their own reviewed inventory/overlay.

The rehearsal caught a security regression in an uncorrected SQL restore:
destination Supabase default privileges gave `anon`/`authenticated` function
execution that the source had revoked. A separate function ACL overlay now
revokes the reviewed destination defaults and reapplies source execution grants.
The source dump is unchanged. Exact catalog comparisons and explicit
`has_function_privilege` checks reject broadened permissions. This overlay is
limited to the known local roles; unfamiliar hosted defaults must be reviewed.

`vector`/`pgcrypto` version and schema are inventoried and explicitly provisioned
on the empty local target before importing public objects. A public-only schema
dump is not a complete extension bootstrap. No extension or role change is made
on a hosted project by this tooling.

Storage uploads use freshly signed **local-only** owner tokens so restored
ownership is not silently replaced by the service role. These synthetic tokens
are never valid on a hosted project. Bucket settings, owner identifiers, content
type, cache control, user metadata, object keys and SHA-256 are compared. Object
UUIDs, storage backend versions, ETags and upload timestamps are regenerated by
the destination API; original values remain in the encrypted manifest. This is
functional object recovery, not an exact managed-Storage-internals clone. A hosted
ownership-restoration method is a separate unresolved prerequisite.

The single archive contains SQL, SQL checksums, manifests, object bytes, security
catalog snapshots and row digests. Its manifest is encrypted too. AES-256-GCM
authenticates the complete envelope, including version-bound additional data;
plaintext is released only after tag validation. A random rehearsal password
stays in memory. The encrypted archive is reopened and tamper-tested before the
source is destroyed. Then a different empty stack is created for restoration.

The prototype is bounded to 64 MiB/object and 256 MiB serialized plaintext archive,
and holds data in memory; process memory can exceed those sizes because of JSON
and base64 encoding. It is not a streaming large-project backup product.
Private filenames are never used as filesystem paths. Storage listings paginate;
SQL inventory and API enumeration must agree, and a second download verifies hashes.

## Safety and limitations

- Run directories under ignored `.local/piggievault-recovery/` use mode 0700 and
  archived files 0600. Only synthetic material may enter Docker's normal volumes.
  This does **not** establish encrypted Docker storage for private production data.
- Dumps are read operations. Synthetic fixture creation and restoration are writes
  only inside the generated local stacks. Import uses the documented Supabase
  `session_replication_role=replica` approach inside a transaction; it is never
  applied to hosted databases. Post-import validation must not rely only on the
  catalog's validated flags because FK triggers were bypassed during loading.
- Source snapshot comparisons detect mutations; they do not implement a hosted
  freeze. The generated fixture has no external users, scheduled jobs or writers.
- The harness is not the application E2E launcher: it restores 0009 and never
  applies 0010–0015. Do not run current V1.0 actions against this 0009 target.
- Auth preservation is checked before test login, which legitimately changes Auth
  session data. Production users are never used. JWTs, SMTP, OAuth, Vault/root-key
  portability, hosted role behavior and platform recovery are not certified here.
- `finally` stops only this run's generated projects with `--no-backup`, checks
  containers/volumes/networks are gone, and removes private run files. Cleanup
  failure names the generated project and fails the command. SIGKILL/host failure
  can prevent cleanup; inspect only the printed generated project before targeted
  `supabase stop --workdir <that-run-directory> --project-id <that-project> --no-backup`.
  Never use global Docker prune or delete unrelated environments.
- SQL is executable content: only an authenticated archive produced by this
  synthetic process is accepted. It is not a safe importer for untrusted SQL.

## Production freeze: enforceable gate, not yet available automation

No freeze is applied by this tooling. Before a production export, obtain and
approve a concrete way to deny **all public project API ingress**, including
PostgREST, Auth, Storage REST/S3/TUS, Functions and alternate/custom domains, while
allowing only the backup operator's read requests. The control must apply at the
Supabase/provider boundary; a Vercel maintenance page cannot block direct URLs.
If the project's supported controls cannot do this, stop and arrange a
provider-assisted maintenance window or a separately reviewed equivalent.

The operator's execution checklist, requiring separate remote-change approval:

1. Inventory all writer paths, credentials, background jobs and direct database
   connections. Identify all ingress hostnames/protocols and signed upload expiry.
2. Stop new web/AI work; activate the verified provider ingress deny/allowlist.
   Disable/drain scheduled jobs, webhooks, administrative writers and direct DB
   writers. Database-only network restrictions are insufficient for Storage/Auth.
3. Block new signed capabilities and drain/cancel in-flight/multipart uploads, or
   wait for their verified maximum expiry with gateways still blocked. Backups
   must not race with signed uploads or service-role requests that bypass RLS.
4. Confirm the controls independently. Mutation-denial probes would themselves
   need explicit approval and disposable synthetic resources; do not test against
   a real user's object. A denial that occurs *after* object bytes change is not
   a valid freeze. No observed writes alone does not prove enforcement.
5. Mark T0 only after quiescence. Export data and bytes, compare before/after full
   private digests/inventories, seal the checkpoint, and keep the freeze throughout
   the separately approved migration and verification. Drift invalidates it.
6. If export/verification fails before migration, leave the database unchanged,
   retain diagnostics privately, discard the incomplete checkpoint and explicitly
   decide whether to reopen service or extend maintenance. After migration, use a
   separately approved recovery plan—never an automatic reset or old-app rollback.

Two hours is a budget, not a measured hosted recovery promise. Reserve at least
30 minutes or the measured recovery time plus margin, whichever is larger. Do not
begin migration if the remaining window cannot cover migration, verification and
recovery. After writes resume, restoring the old checkpoint no longer gives RPO 0.

## Requirements before any production execution

- Explicit approval for production reads/export and private Auth/media handling;
  the earlier metadata-only audit approval does not authorize exporting user data.
- Verified encrypted Mac destination, separate protected encryption-key recovery,
  encrypted temporary and restore-container storage, and retention/offline copy.
- Verified source project and TLS, database credentials with complete dump access
  (the Management API read-only token alone is not sufficient), read access to all
  private Storage objects, and separately scoped disposable-target credentials.
  No production credential is read, created, printed or rotated by this harness.
- Verify CLI-internal PG17 client and Auth/Storage version compatibility with the
  actual hosted source. Current production is recorded as PG17.6; local 17.11 tests
  alone do not establish hosted export permissions or full managed-schema parity.
- Inventory platform roles/default grants, managed customizations, Vault/encrypted
  fields, SMTP/OAuth/redirect configuration and key recovery needs. Resolve every
  difference without silently dropping grants, owners or data.
- Review a production-only source adapter and a destination-only restore adapter,
  each with separate target guards; do not add a generic URL override here.
- Separately approve a fresh final maintenance checkpoint, and any actual restore,
  hosted migrations, Vercel reconnection, deployment or traffic reopening.

This local preparation cannot claim production-backup readiness until the freeze,
encrypted storage, credential, export-coverage and managed-compatibility gates are
resolved. Passing a synthetic rehearsal is one prerequisite, not authorization.

## Validation record — 2026-11-10

- Supabase CLI 2.122.1, Docker client/server 29.8.1, and container PostgreSQL
  `pg_dump`/`pg_restore`/`psql` 17.11 were verified. The recorded hosted source is
  17.6; no hosted connection was made to recheck it.
- One complete synthetic export/encrypt/destroy-source/restore rehearsal passed
  in 78 seconds before the final network-binding guard was added. It preserved
  all nine public tables, all Auth table row digests (including users, identities,
  sessions and refresh tokens), migration history, public schema definitions,
  RLS policies, custom role/membership, table/function/default grants, triggers,
  and four generated PNG objects in two private buckets. Actual foreign-key
  consistency, password login, owner/cross-user/anonymous reads, archive
  roundtrip and tamper rejection passed.
- After explicit loopback publishing was implemented, a complete hardened run
  passed in 89 seconds, including cross-user PATCH denial, authenticated Storage
  owner access/cross-user denial and restricted function execution grants.
  A second fresh rehearsal with the expanded requested/effective binding guard
  on every stack container passed end to end in 97 seconds. Both runs destroyed
  the source before creating the restore target and verified complete cleanup.
- Ten offline recovery tests passed, including effective IPv4/IPv6 wildcard
  exposure rejection and the scoped Docker launcher. Python Ruff checks, JavaScript syntax,
  291 application tests, application ESLint, TypeScript, synthetic production
  build and two browser smoke tests passed during this task. Full database
  regression and lifecycle E2E suites were not rerun; application code and
  migrations were unchanged.
- Failed startup attempts cleaned up their generated resources. No raw dumps,
  generated credentials, object bytes or run archives are retained. Container
  removal is not a guarantee of forensic erasure on SSDs or Docker disk images;
  real private-data handling requires encrypted storage before execution.
