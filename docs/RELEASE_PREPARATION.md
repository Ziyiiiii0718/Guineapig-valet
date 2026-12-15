# PiggieVault V1.0 release preparation

Local consolidation date: 2026-11-09. This document records source provenance and release gates; it is not authorization to push, migrate or deploy.

## Source and migration provenance

The audited development branch was `dev/piggievault-v1-finalization` at `3996115b9d5304bc23b6c56018eecbb6d1279d6b`, matching local HEAD. The local deletion action/test changes are part of the release. They replace direct tombstone timestamp updates with unconditional Storage removal followed by `acknowledge_photo_deletion`; only `acknowledged` succeeds.

`supabase/migrations/0015_authorization_boundary_v4.sql` is copied byte-for-byte from the staging-verified source. SHA-256:

```text
301d60547667959a045c86b315ad16fd3fbc11bf1e1f8a685b00c110d9a67f71
```

Migrations 0001–0014 remain unchanged. Dependencies are sequential: 0010 deletion tombstones/lifecycle locks; 0011 pet deletion/reference guards; 0012 label revisions; 0013 avatar revisions; 0014 classification tokens; 0015 restricted writer/claims helper, protected grants, upload gates and acknowledgment.

Earlier API-permissions, v2 and v3 candidates are superseded, not additional migrations. V4 contains historical review comments, including obsolete wording about PUBLIC-targeted policies. These comments are retained to preserve the verified hash; the SQL retargets sixteen policies to authenticated and adds writer-specific policies. The final semantics are documented in [the security model](SECURITY_MODEL.md). Do not edit the verified migration to accommodate a test or unexpected production prerequisite.

## Evidence boundaries

| Evidence                        | Status and limits                                                                                                                                                                                                                                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Current local application tests | 38 files / 288 tests passed. Storage and Supabase calls are mocked where applicable; this is not browser E2E.                                                                                                                                                                                           |
| Current local PostgreSQL 17.11  | Retained 0001–0014 upgrade regressions and final-v4 synthetic authorization/concurrency suites passed. Network-disabled disposable containers, no private fixtures or hosted access. See [database test instructions](../tests/database/README.md).                                                     |
| Application ESLint / TypeScript | Passed against current source. Ignored staging runtime is excluded from discovery.                                                                                                                                                                                                                      |
| Production build                | Passed: optimized compilation, TypeScript and page generation. The first sandbox attempt failed to fetch Google Fonts; the rerun with font network access passed. Synthetic loopback Supabase configuration and disabled AI configuration are used, not hosted credentials.                             |
| Real Supabase staging upgrade   | Previously verified through 0015-v4; recorded ledger source hashes match the repository migrations. Original 317 application rows, two Auth users and 105 Storage metadata rows were preserved at the upgrade checkpoint; ten application tables had RLS enabled. This consolidation did not reconnect. |
| Round 2 hosted mutation tests   | Passed with one skipped test. User-reported manual browser actions were supported by independent read-only database/RLS/Storage-metadata checks and direct cross-user mutation-denial probes. They are not automated Playwright results.                                                                |
| Production                      | Not accessed or reverified. Earlier records indicate migration 0009; a fresh baseline is required before any upgrade. No claim that 0010–0015 or the consolidated application is deployed there.                                                                                                        |

Round 2's final preservation check retained all original fixture rows, both original Auth users, all original Storage metadata, and User B's data. Approved synthetic additions/deletions explain differences from the upgrade counts. Raw identities, manifests, credentials, approvals, result files and media remain in the ignored workspace; they are not committed evidence.

## Skipped tests and limitations

- Finalization Replay was skipped in the manual browser run because the successful request could not be identified unambiguously. No replay was attempted. An automated case now captures the exact successful request and replays it twice, asserting unchanged photo, prediction and Storage/reference snapshots. Its execution status is recorded below; implementation alone does not close the skipped hosted case.
- An earlier deletion-candidate label revision increased unexpectedly from 1 to 2. A rollback-only RPC probe and later controlled single-request browser save showed idempotence at revision 2; the earlier increase remains unexplained.
- A direct cross-user pet-delete probe preserved data, but its HTTP response status was not captured by the earlier harness. Other resumed probes recorded response status/shape.
- The final pet-deletion verifier was corrected to expect revision 6: removing the deleted pet from labels legitimately increments the revision under 0012.
- Previously issued elevated signed-upload capabilities may recreate bytes after acknowledgment. Retain tombstones and reconcile completed as well as pending cleanup. There is no background cleanup worker. Avatar orphan cleanup remains coordinated maintenance.
- Local SQL stand-ins do not test JWT verification, hosted PostgREST, Storage object bytes or browser routing. Local rollback tests do not certify the private hosted migration-history executor. The successful staging executor evidence remains distinct.
- No ML experiment, model, threshold or production inference behavior changed or was validated by this consolidation.

## Reproducible validation

With the repository's pinned package manager and dependencies installed:

```sh
pnpm test
pnpm lint:app
pnpm typecheck
pnpm test:db
```

The local environment's pnpm launcher attempted dependency reinstallation and aborted before running scripts. Validation therefore used the installed equivalents without changing the lockfile:

```sh
node node_modules/vitest/vitest.mjs run
node node_modules/eslint/bin/eslint.js app components lib tests proxy.ts next.config.ts vitest.config.ts
node node_modules/typescript/bin/tsc --noEmit
python3 tests/database/run-regressions.py
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:9 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=synthetic-build-only NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic-build-only AI_SERVICE_URL= AI_SERVICE_TOKEN= NEXT_TELEMETRY_DISABLED=1 node node_modules/next/dist/bin/next build
```

The build may need access to Google Fonts because the existing layout uses `next/font/google`. It must not use staging/production credentials for local validation. Generated build output and TypeScript caches remain ignored. Unit test discovery is restricted to repository `tests/`; TypeScript and ESLint exclude `.local`.

## Local Playwright implementation (2026-11-09)

The [local browser harness](../tests/e2e/README.md) provides two backend-free smoke tests and three disposable-stack workflows, including deterministic successful-upload replay. It builds an allowlisted application snapshot without repository environment files, accepts only fixed loopback targets, generates synthetic users/media, verifies the v4 checksum and database identity, and destroys only its own stack. No hosted connection or CI workflow is introduced.

Validation: two Chromium smoke tests and isolated production builds passed; all 288 application tests, three target-safety checks, application ESLint, TypeScript, and both PostgreSQL 17 regression suites passed. The real disposable Supabase browser run repeatedly passed login/session/logout and successful finalization replay, including unchanged database/Storage/reference snapshots and identical retained image bytes.

### Lifecycle stabilization diagnosis (2026-11-09)

Four fresh pre-correction lifecycle runs reproduced the intermittent failure: three failed and one passed. On a failing Unknown-label save, the action POST returned HTTP 200 in 51 ms with a complete successful Flight payload and the incremented label state, while the browser retained revision 1 and disabled Saving controls. Another failure occurred on the first label save. Console diagnostics found no JavaScript errors, stylesheet loads were complete, and the read-only React root probe showed a suspended pending transition without a ping. Server logs and the action response did not show a mutation failure. This demonstrates a client-render completion problem after server success, rather than a slow database operation.

The precise internal Next.js/React defect is not established. Similar independent [Next.js reports](https://github.com/vercel/next.js/issues/96233) describe this failure shape on the same framework generation; those reports were closed without reproductions and are corroboration, not a confirmed upstream diagnosis.

The scoped correction wraps only photo rename and label-save actions: after the existing action resolves successfully, reload the current document to read authoritative server state. Errors retain their inline handling; uncertain failures are never retried. The trade-off is a full page load and loss of transient UI/scroll state after successful saves. Authentication, ownership checks, label revisions, RLS and mutations are unchanged. Three unit tests cover success, validation error and rejected requests.

The first corrected browser run then timed out in the helper's `response.finished()` wait: the old Flight-stream completion wait did not settle although the refreshed page showed enabled controls. The helper now arms a document-load event before submitting, retaining its HTTP-success, enabled-control and rendered-revision assertions. No test timeout was increased, no sleep/retry was added, and all lifecycle data-integrity and cross-owner assertions remain required.

After both corrections, five consecutive lifecycle-only runs passed, each with a fresh disposable Supabase project, synthetic accounts/media and isolated production build; retries remained zero. The earlier four baseline runs (three failures/one pass), one post-application-fix timeout before the helper correction, and one launcher filter attempt that selected no tests are excluded from that five-run stability sequence. All 288 original application tests plus three new tests passed (291 total), along with three target-safety checks, both PostgreSQL 17.11 suites, application ESLint and TypeScript. Every browser run built the production snapshot with `next build --webpack`. The subsequent complete suite passed all five tests in a sixth fresh environment, including lifecycle and exact successful-upload replay. Thus the final code passed six consecutive lifecycle executions in total, with no observed remaining flake. All generated stacks and session files were cleaned up; this pass's private traces/logs/build snapshots were removed after diagnosis. These results support proceeding to CI integration, not production deployment approval. Historical manual staging evidence remains unchanged, including its skipped replay; automated local replay does not retroactively create hosted evidence. Production remains unverified.

Files changed by this stabilization pass (earlier consolidation/E2E changes are preserved):

- `lib/photos/confirmed-action.ts` (new), `components/photos/photo-name-editor.tsx`, `components/ai/review-prediction-form.tsx`: confirmed-success refresh.
- `components/pets/delete-pet-form.tsx`: wording only.
- `tests/confirmed-photo-action.test.ts` (new): three outcome tests.
- `tests/e2e/helpers.ts`: document-load synchronization; `run.ts`: focused/all modes and optional diagnostics; `safety.ts`: private diagnostic-session flag; `fixtures.ts`: opt-in private tracing and console/form diagnostics; `README.md`: commands and evidence.
- `docs/RELEASE_PREPARATION.md`, `docs/PROJECT_PLAN.md`, `docs/learning/09-pet-profile-crud.md`, `docs/learning/12-private-photo-gallery.md`: diagnosis, results, behavior and limitations.

The pet-deletion dialog now accurately distinguishes removed pet/reference/label records from retained general library records and private avatar files requiring separate cleanup. Deletion and Storage cleanup code are unchanged. This minimal browser suite does not exercise avatar cleanup.

The full local workflow gate is green. The subsequent CI implementation below pins the runtime/package manager, provisions dependencies and restricts failure artifacts; hosted execution and deployment safeguards remain separate gates. Wider avatar, weights/health and deletion-retry browser coverage is outside this minimal phase; existing application/database tests remain complementary evidence.

## GitHub Actions CI implementation (2026-11-09)

The [verification-only workflow](CI.md) is implemented locally for PRs and pushes targeting the development branch and main. It pins official action release SHAs, Node 22.23.4 and pnpm 9.15.4; uses frozen dependencies; runs application, safety, PostgreSQL 17, lint, type and complete production-build/browser checks; and includes bounded failure outcomes plus always-run targeted cleanup. No hosted credentials, deployment jobs, migration changes or ML changes were introduced.

Local validation: actionlint 1.7.12 and YAML/structure/package-script checks passed. Five CI-boundary tests and three E2E safety tests passed. A fresh frozen dependency installation with the exact pinned runtime/package manager passed; all 291 application tests, ESLint, TypeScript and both PostgreSQL 17.11 suites passed with those pins. The pinned image manifest includes Linux amd64 support. The isolated production build and all five Playwright tests passed under the pinned runtime. A separate fresh-install source copy passed all 291 application tests, ESLint and TypeScript without a pre-existing `.next` cache. Generated local test containers, volumes and networks were verified absent after teardown; private run files were then removed.

GitHub-hosted Ubuntu execution, apt/browser installation, permissions/event behavior, artifact upload and cancellation teardown remain unverified until the first reviewed run. Before any push, independently block automatic Git deployments for both Vercel projects, review the release diff/private-file exclusions and confirm Actions policy/resources. The workflow cannot suppress separate Vercel Git integrations. Branch/review/environment protections remain rollout gates. No commit, push, workflow dispatch or deployment occurred during local implementation.

## Deployment safeguards observed during the read-only audit

At the audited commit, GitHub reported no protection on the development branch or `main`, no repository rulesets, zero Actions workflows, and no protection rules or branch restrictions on either Production environment. These are historical audit observations, not refreshed by local consolidation.

Vercel reported the web build canceled by its Ignored Build Step, while the separate `ai-service` deployment ran and failed. A cancellation on one commit/project does not protect both projects or establish future behavior. Vercel settings could not be inspected in the available logged-out session.

Before any push, verify both projects' production branch, preview branch selection, ignore-build rules, root/build configuration, environment-specific Supabase/AI variables, deployment protection and credentials. Establish required CI/review and branch/environment safeguards; do not rely on an unenforced manual convention. Preview must not target production Supabase. Do not disable an existing safeguard just to obtain a green deployment.

## Production rollout and recovery gates

1. Review the exact release diff and secrets/private-file exclusions; approve commits/push separately.
2. Complete CI/E2E and verify deployment controls for both connected projects.
3. Read-only verification of the intended production target, current schema and ledger, PostgreSQL 17 role capabilities, grants, policy ownership, migration hashes and preservation baseline; obtain backups and a reviewed recovery plan.
4. Drain application/AI requests and control writers before the schema transition. Coordinate the new schema and compatible application; old cleanup timestamp writes are denied by v4. Do not leave old clients running through the transition.
5. Use a separately reviewed executor that keeps each migration and its ledger insert in one transaction. Ordinary CLI `db push` with these explicit-transaction files is not established as safe. A dry run verifies selection only. Executors/approvals remain private, not application source.
6. Stop on unexpected state, warnings or errors. A lost COMMIT response is ambiguous: reconcile schema and history read-only before considering retry. Do not blindly rerun, reset, edit applied migrations or broaden grants.
7. Verify schema, ledger, writer/RPC permissions, RLS, preservation, Auth redirects/email setup and isolated smoke tests before reopening traffic. Do not roll back to an application that performs forbidden direct writes; use the reviewed recovery plan.

No hosted migration, hosted Auth/Storage mutation, commit, push, merge or deployment is performed by this document or by the local regression commands. Database mutations occur only in disposable local test containers.

## V1.1 landing release and reviewer access

The V1.1 landing refresh is based on `319f6a8` on `dev/piggievault-v1-finalization`. Keep the hosted V1.0 demo on its current deployment and URL. V1.1 can use a separate Vercel project and URL for the resume link. A backend-free preview can validate the public landing, but the navbar Log in route requires a configured backend. Before publishing V1.1, verify that route with an owner-approved isolated demo backend using the V1.0 schema baseline. The existing Launch Live Demo button continues to use V1.0 for reviewer sign-in.

### Release inventory

| Purpose                                  | Exact paths                                                                                                                                                      |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App shell and landing layout             | `app/layout.tsx`, `app/page.tsx`, `app/landing.css`, `components/main-nav.tsx`                                                                                   |
| Landing content and destinations         | `components/landing/landing-footer.tsx`, `components/landing/landing-hero.tsx`, `components/landing/landing-links.ts`, `components/landing/landing-sections.tsx` |
| Reviewed public media                    | `public/landing/cozy-guinea-pig-cuddle.jpg`, existing `docs/images/dashboard.png` from the base commit                                                           |
| Isolated build and release documentation | `tests/e2e/run.ts`, `docs/learning/08-simple-ui-and-accessibility.md`, `docs/RELEASE_PREPARATION.md`                                                             |

V1.1 uses the existing Next.js, React, Tailwind, font, image optimization, and Playwright dependencies and the unchanged lockfile. Clean builds fetch the existing Google Fonts. No new dependency, migration, Auth change, or AI service deployment is required. Exclude the separate recovery work in `scripts/recovery/`, `tests/recovery/`, and `docs/learning/06-environment-variables-and-secrets.md`. Exclude ignored environments, logs, screenshots, datasets, and local infrastructure files.

After owner approval to prepare the candidate, use a separate local Git worktree based on `319f6a8` and transfer only the listed changed files. Inspect its exact diff and run the release gates there. Preserve the current working tree and index. After separate approval for publication, validate a protected preview of the isolated landing project, verify its links including the existing demo CTA, and only then publish its own URL for the resume. Record the approved deployment ID. If rollback is needed, restore the last known-good landing deployment at that URL or withdraw the new link. Keep the V1.0 alias and database untouched.

### Reviewer access

A signed-out visitor opens Launch Live Demo, selects Log in on V1.0, then uses an existing reviewer account provided by the owner. The dashboard screenshot is available immediately. The public page does not publish a contact address or credential. For an application sent directly to a recruiter, the owner can approve that existing private correspondence channel for access requests. For a public resume, use a public contact destination only after the owner approves it.

Suggested private invitation for the owner to send after approval:

> The PiggieVault landing page includes a dashboard preview. If you'd like to try the interactive demo, reply here for reviewer access. The demo uses sample data and live AI inference is disabled.

Use an existing dedicated reviewer account only if it can be assigned privately to that reviewer. If another is needed, request separate approval for the managed invitation and a synthetic, owner-isolated account. Verify sign-in in a clean browser, send the invitation through the approved private channel, and revoke access when review ends. Keep passwords, invitation URLs, and tokens out of the repository, resume, screenshots, and conversation.

For a possible **V1.2 Guest Demo**, use a separate project, database, and private Storage buckets seeded entirely with synthetic fixtures. Start with read-only access. If interaction is needed, use short-lived isolated sessions with expiry, quotas, and fixture reset. Keep signing credentials server-side and leave inference disabled by default. Use disposable two-session tests to show that sessions cannot read or modify each other's data. This is a future design, requiring separate approval and implementation.

### Owner verification checklist

These checks are read-only. A written confirmation for each row is sufficient. If a mismatch needs a screenshot, crop it to the relevant setting and redact values, project identifiers, hook URLs, account details, and object paths. If a setting differs from the expected state, report it and pause. Do not save changes during verification.

| Step | Dashboard and project                                                                                                                                                          | Inspect and expected result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Evidence and settings to leave untouched                                                                                                                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Vercel → team → web project whose Domains list contains `piggievault-demo.vercel.app`. If a separate web project is also connected to this repository, repeat steps 2–4 there. | Domains and Deployments show the existing V1.0 URL assigned to its reviewed web deployment. Record its deployment ID or commit SHA privately as the rollback reference.                                                                                                                                                                                                                                                                                                                                                                 | Confirm the URL still maps to V1.0. Leave aliases, domains and deployments untouched.                                                                                                                                                                   |
| 2    | Vercel → V1.0 web project → Settings → Git, Environments → Production and Preview, and Build and Deployment.                                                                   | Confirm the connected repository, Production Branch Tracking, preview/custom branch rules, Ignored Build Step, and deploy hooks. A V1.1 push must be unable to build or promote to this project. The web Root Directory is the repository root, shown as blank or `.`, with the existing Next.js build settings.                                                                                                                                                                                                                        | Confirm the effective allowed/blocked branches and root. Leave branch tracking, Git connections, ignore rules, hooks and build settings untouched. Never copy hook URLs.                                                                                |
| 3    | Vercel → same team → separate project connected to this repository for `ai-service` → same Settings screens.                                                                   | Check Production Branch Tracking, preview/custom rules, Ignored Build Step, hooks and Root Directory. If linked for Python work, the expected scoped root is `ai-service`. V1.1 must neither build nor expose this service. A skipped web build is not evidence that the AI project is blocked.                                                                                                                                                                                                                                         | Confirm triggers are blocked for the V1.1 candidate and confirm the configured root or that the project is unlinked. Leave deployment settings, hooks, domains and service credentials untouched.                                                       |
| 4    | Vercel → web and AI-service projects → Settings → Deployment Protection and Environment Variables.                                                                             | Preview access is restricted. The V1.0 public landing is reachable while app sign-in gates private screens. The AI service has no public V1.1 route. On the V1.0 web deployment's environment and inherited variables, verify the Supabase URL points to the isolated **demo** project and that the publishable credential is scoped to it. Confirm `AI_SERVICE_URL` and `AI_SERVICE_TOKEN` are absent in the effective web demo scope. Any V1.1 preview uses no backend or an isolated backend, never production or staging user data. | Confirm environment scopes, protection and AI absence by variable **name only**, using the V1.0 deployment record to check that saved settings correspond to the active deployment. Do not reveal, change, rotate, or copy values, or alter protection. |
| 5    | Supabase → select the isolated project that matches the demo web environment → Authentication → Sign In / Providers and URL Configuration.                                     | Email/password remains available to invited reviewers. **Allow new users to sign up** and **Allow anonymous sign-ins** are off. Site URL and redirects are scoped to approved demo URLs. The visible registration form alone does not establish whether signup is enabled.                                                                                                                                                                                                                                                              | Confirm toggle states and that approved URLs are scoped correctly. Leave providers, signup toggles, Auth URLs, users and credentials untouched.                                                                                                         |
| 6    | Supabase → same demo project → Storage → Files and Policies.                                                                                                                   | `user-photos` and `pet-avatars` are both Private. Their `storage.objects` policies scope access to the authenticated owner folder. Confirm the final-schema photo lifecycle rules are present. No anonymous or broad read/write policy opens either bucket.                                                                                                                                                                                                                                                                             | Confirm both bucket flags and policy review. Leave policies, buckets, signed URLs and objects untouched.                                                                                                                                                |
| 7    | Supabase → same demo project → SQL Editor or read-only migration history.                                                                                                      | Run the read-only checks below. Compare migration versions to the approved V1.0 baseline through `0015`, and confirm RLS is enabled on all ten app tables. Investigate any unexpected ledger rows or policy drift separately.                                                                                                                                                                                                                                                                                                           | Confirm ledger match and ten enabled flags. Do not run schema changes, migration repair, resets, grants, or hosted `db push`.                                                                                                                           |
| 8    | Clean browser → existing V1.0 demo → two owner-approved synthetic reviewer sessions, plus a signed-out session.                                                                | The landing and login page load publicly. Signed-out visitors and the other reviewer cannot read an already-existing synthetic record or private object owned by Reviewer A. Use a normal protected route or authorized read without forwarding A's signed URL, which is a bearer link. If the UI surfaces inference status, confirm it is unavailable.                                                                                                                                                                                 | Report pass/fail only. Use existing synthetic fixtures and read-only navigation. Do not upload, edit, delete, enroll, trigger inference, or share IDs, signed URLs or secrets.                                                                          |

Read-only checks for step 7:

```sql
select version from supabase_migrations.schema_migrations order by version;
select id, public from storage.buckets
where id in ('pet-avatars', 'user-photos') order by id;
select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace
  and relname in (
    'profiles', 'pets', 'photos', 'pet_reference_photos',
    'photo_pet_predictions', 'albums', 'album_photos',
    'weight_records', 'health_records', 'photo_deletions'
  )
order by relname;
```

Dashboard references: [Vercel Git deployment settings](https://vercel.com/docs/git), [Vercel project settings](https://vercel.com/docs/project-configuration/project-settings), [Vercel Deployment Protection](https://vercel.com/docs/deployment-protection), [Supabase Auth configuration](https://supabase.com/docs/guides/auth/general-configuration), and [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control).

### Owner verification evidence · November 29, 2026

The owner inspected all three existing Vercel projects, `piggievault-demo`, `guineapig-valet`, and `ai-service`. Each showed no connected Git repository. The demo Production environment showed no tracked branch. The existing V1.0 baseline is [piggievault-demo.vercel.app](https://piggievault-demo.vercel.app), deployment `3iH4ioVCR` at `piggievault-demo-19a7hu5d5-ziyis-projects-1a22f2da.vercel.app`, Ready, sourced from Vercel CLI. Preserve the deployment and its public alias.

The owner verified Supabase settings only for the isolated `piggievault-demo` project. The separate private `PiggieVault` project and paused `piggievault-staging` project were excluded.

- Storage is private for `user-photos` and `pet-avatars`. Limits are 10 MiB and 5 MiB respectively. Both buckets allow JPEG, PNG, and WebP. Owner-folder policies are present, and all three retired-photo protections are restrictive.
- The ledger contains `0001` through `0015_authorization_boundary_v4`. The read-only check found no tables with RLS disabled among the inspected public tables and Storage objects and buckets. Dedicated writer policies and public-schema ownership and relationship checks are present.
- Public signup, anonymous sign-in, and manual linking are disabled. Email confirmation is enabled.
- The demo Vercel project showed only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, both scoped to Production. The owner compared the URL with the isolated demo project and confirmed an exact match. Neither AI service variable was listed. The Vercel team showed no shared environment variables. This describes displayed settings. Effective configuration must be checked against the existing deployment independently.
- Owner-managed private correspondence is approved for V1.1 reviewer access. No public contact link, credential publication, public registration, or anonymous guest access is authorized.

### Independent read-only hosted checks · November 29, 2026

| Check                       | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public demo and links       | Clean Chromium loaded the V1.0 landing and email/password sign-in. Signed-out visits to Dashboard, Pets, Photos, Albums, and Review all reached sign-in. The release branch, AI Research, and AI workflow documentation returned HTTP 200. No sign-in credentials were submitted.                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Effective Vercel deployment | The public alias responded with HTTP 200. The deployment-specific hostname required authorization (HTTP 401). Existing local Vercel access returned HTTP 403 for deployment metadata in both default and team scope. Public app assets did not expose a Supabase URL that could be compared independently. The deployment-specific backend and server AI configuration therefore remain unverified.                                                                                                                                                                                                                                                                                                                                                        |
| Hosted grants and RPCs      | Read-only Supabase Management API catalog checks against the isolated demo found all eight relevant public functions executable by authenticated users and denied to anonymous users. The private identity helper was executable by the restricted writer, with ordinary API roles denied execution and private-schema usage. Six protected mutation RPCs were verified as security-definer functions owned by the restricted writer. The writer cannot bypass RLS, and neither API role is a member. Direct protected pet writes, photo insert and table-wide update, prediction update, and deletion acknowledgement timestamp update were denied to authenticated users. The intended photo display-name column update was allowed. No RPC was invoked. |
| Synthetic reviewer fixtures | Hosted read-only aggregate checks found two confirmed synthetic fixture owners with prior successful sign-ins, owned photo rows, and private Storage object metadata. No fresh reviewer sessions were available. Cross-account row and object access was not retested through the hosted application or APIs in this pass.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Deployment automation       | The public GitHub workflow inventory listed one active workflow. Its branch source matched the local verification-only workflow, with no deploy step or write permission. The owner confirmed all three Vercel projects are Git-disconnected. Non-Git deployment channels such as integrations, hooks, external CI, and CLI/API automation remain outside the verified scope.                                                                                                                                                                                                                                                                                                                                                                              |

Before release, use an authorized Vercel view or deployment-specific configuration record to confirm the active deployment's backend and AI configuration. Use the two approved reviewer sessions to repeat the read-only account isolation checks in step 8. Confirm the inventory of non-Git deployment automation and that it cannot replace the V1.0 alias or deployment. If any of these checks need owner assistance, record pass/fail without sharing credentials, signed links, object paths, or private records. No hosted settings, rows, objects, or deployment aliases were changed in this pass.

### Restored Vercel session and final owner checks · November 29, 2026

Vercel CLI **68.0.0 (native)** successfully inspected the production alias using the restored local session. It resolved to Ready deployment `dpl_3iH4ioVCRHfYXSGgAT15ySU765qU` in `piggievault-demo`, with the recorded deployment hostname and production alias. The deployment was created via CLI on November 29, 2026 at 00:29:11 EST.

Read-only deployment metadata for that exact ID showed the two Supabase variable names and neither AI service variable in build or runtime. The deployed app's inference configuration requires both AI variables, so this establishes that live inference is disabled on the inspected deployment. The metadata exposes names only and does not establish the effective Supabase URL. The owner's earlier comparison establishes the current project setting. Confirm the deployed backend during the reviewer browser pass below.

The Vercel team inventory returned zero integration configurations in both account and project views, and zero configured webhooks. The three project records remained Git-disconnected and exposed no deploy-hook entries or active cron definitions. The demo deployment history returned one deployment, the existing CLI baseline. These checks cover the Vercel records accessible to the restored session. The owner confirmed no known external CI, scheduled deployment scripts, or automated CLI/API jobs can replace the V1.0 baseline. [Vercel integration inventory API](https://vercel.com/docs/rest-api/integrations/get-configurations-for-the-authenticated-user-or-team)

#### Owner-run Reviewer A/B check

1. Open the V1.0 demo in two separate browser profiles and sign in locally using the already-approved synthetic Reviewer A and Reviewer B accounts. Use the browser's normal login form. In each profile, check that own records and photos load. Confirm the host serving the owned photo matches the isolated demo Supabase project. If the image is proxied, compare the upstream host only from the image request locally, or use owner-only deployment configuration evidence if the upstream host cannot be inspected. Keep photo paths and signed URL details out of the report. The pet's AI recognition settings should indicate the service is unavailable. Leave Analyze, Retry, and edit controls untouched.
2. In the original local workspace, run the following helper directly in Terminal. Confirm the isolated project URL against the demo dashboard before proceeding. Enter only its client-safe publishable key and the existing two reviewer accounts at the hidden prompts. The helper authenticates directly with Supabase, performs only database and private Storage reads after sign-in, and prints fixed pass/fail labels. It never creates signed URLs or writes secrets, photos, or response bodies to disk. Ordinary sign-in bookkeeping is part of authentication.

   ```bash
   cd /Users/sprouted/Documents/GuineaAI
   python3 .local/piggievault-v1.1-verification/reviewers.py
   ```

3. Record pass/fail for both own-access checks and both cross-account denial checks. Record whether the live browser backend matched the isolated project and showed AI unavailable. Close both browser profiles after review. The local helper is ignored and excluded from the candidate. The owner-run procedure was prepared and tested with synthetic mocks. The final hosted verification used the original approved reviewers with credentials supplied securely from the owner-only local file.

The V1.0 deployment, domains, settings, and hosted records were left untouched. No release commands were executed.

### V1.1 release approval · November 29, 2026

The owner approved the V1.1 release under the reviewed isolation plan and confirmed the remaining reviewer and runtime checks passed. Both synthetic reviewers authenticated, read their own records and private photos, and were denied the other owner's database records, private Storage objects, and hosted pet pages. Browser checks confirmed that photo requests use the isolated demo Supabase backend and that inference is unavailable for both reviewers. Anonymous route denial and hosted grants were verified in the earlier read-only checks.

The scope is the twelve changed paths in the release inventory, including this runbook. Create the dedicated `codex/piggievault-v1.1-release` branch from `319f6a8` and require Release CI to pass for its exact commit on a draft PR against `dev/piggievault-v1-finalization`. Keep the PR unmerged. After CI, use Vercel CLI `68.0.0` with the verified project ID of the new, Git-disconnected `piggievault-landing-v11` project. Use only the isolated demo backend and leave both AI variables unset. Validate the protected preview before publishing the new project. The V1.0 alias must still resolve to `dpl_3iH4ioVCRHfYXSGgAT15ySU765qU` after publication.
