# PiggieVault V1.2 guest demo

The landing page leads with **Explore Interactive Demo** and states that no account is required. **Launch Live Demo** in Product Preview still opens the separate authenticated reviewer experience. The owner manages reviewer access through private correspondence.

## Architecture and limits

The Next.js App Router uses separate root layouts in `app/(guest)` and `app/(site)`. Route groups leave public and authenticated URLs intact. The proxy skips Supabase session processing only for `/demo` and paths beginning with `/demo/`. Similar names such as `/demolition` follow the ordinary session path. The site retains its server authorization and owner-scoped database and Storage access.

Guest pages prerender from `lib/demo/fixtures.ts`. Hazel, Pip, photos, albums, and dated care records share fictional IDs. Guest components render approved public imagery and reuse presentation components. Guest pages require no Supabase client, signed Storage URLs, authenticated actions, or inference calls. Visitors can browse the sample library and simulate AI review. Uploads and edits to care records are available only in the signed-in application.

| View | Guest paths |
| --- | --- |
| Dashboard | `/demo` |
| Pets | `/demo/pets`, `/demo/pets/hazel`, `/demo/pets/pip` |
| Photos | `/demo/photos`, `/demo/photos/blanket-buddies`, `/demo/photos/hazel-close-up`, `/demo/photos/pip-close-up` |
| Albums | `/demo/albums`, `/demo/albums/cozy-afternoons`, `/demo/albums/portraits` |
| Care | `/demo/weight`, `/demo/health` |
| AI Review | `/demo/review` |

The three precomputed examples illustrate a two-pet suggestion, an incorrect suggestion, and abstention. These fixtures carry no model confidence or accuracy claims. The original suggestion and human decision are rendered separately. Confirm accepts an available suggestion, Correct selects Hazel or Pip, Unknown completes review without an identity, and Skip leaves the item pending. A React provider in the guest layout holds decisions in memory across guest navigation. Reload, leaving the guest layout, or **Reset reviews** clears that memory. There is no persistence in cookies, Web Storage, or the backend.

## Approved image handoff

The current library uses the approved paired photo and two crops. When the owner provides new approved fictional assets, use a solo ginger-and-white Hazel portrait for `hazel-close-up`, a solo cream-and-white Pip portrait for `pip-close-up`, and a new paired hay-rack or blanket scene for `blanket-buddies`. Keep both pets clearly visible in the paired image. Review the files for private details and metadata before adding web-ready copies. Keep fixture IDs stable so profile links, albums, captions, and prediction examples continue to reference the same entities. Check image composition and alt text at desktop and mobile sizes. The current approved image remains the landing hero.

## Release procedure

1. After final approval, use the isolated `codex/piggievault-v1.2-guest` worktree at V1.1 baseline `0a5c7af55fc64a326f762cdc21baecc420181f73`. Create `codex/piggievault-v1.2-release` there and stage only the reviewed inventory. Check staged renames, generated-file exclusions, and whitespace. Commit the exact reviewed diff and push the release branch.
2. Open a draft PR against `dev/piggievault-v1-finalization`, an existing Release CI trigger. Use the V1.1 baseline for the release inventory since the PR comparison can include V1.1 work. Confirm the workflow run belongs to the release SHA and that its checked-out PR merge tree equals the release commit tree. If the base has diverged and the trees differ, stop and arrange an exact-candidate CI run before deployment. Leave the PR unmerged pending owner direction. Build a clean checkout of the release SHA using the pinned lockfile.
3. Before any deployment, record the current production deployment ID, hostname and public alias of **piggievault-landing-v11**, project `prj_roo6rFEHjC1pPjTkuArmXGEZGlIM`. Verify the selected Vercel project from the deploy directory with CLI 68.0.0. Independently check that the V1.0 alias still maps to `dpl_3iH4ioVCRHfYXSGgAT15ySU765qU`. Keep V1.0 out of the deploy directory and target selection.
4. Verify the existing project's Preview and Production configuration against the owner-validated isolated demo Supabase values without displaying them. Confirm both live AI variables are absent and check for inherited or scoped overrides. Keep the Git-disconnected CLI workflow. Deploy a preview from the clean candidate checkout.
5. Validate the exact preview binary through a signed-out browser where protection permits and an authorized owner session where required. Exercise the primary CTA, all guest routes, review and reset, exit, approved links, mobile and desktop rendering, and request isolation. Use the existing synthetic reviewer sign-in to confirm the isolated backend and disabled inference. Stop if any gate fails. Preview promotion rebuilds with Production variables. To validate the actual production build before switching the alias, run `vercel deploy --prod --skip-domain` from the same clean release checkout. Repeat the checks against the staged production hostname, then run `vercel promote <staged-production-deployment-id>` for that inspected build. See [Vercel deploy options](https://vercel.com/docs/cli/deploy#skip-domain) and [deployment promotion](https://vercel.com/docs/deployments/promoting-a-deployment).
6. Verify the public resume alias serves the new candidate without authentication. Repeat the recruiter journey, confirm reviewer access and disabled inference, and check that the V1.0 alias still maps to the same deployment ID. Record the candidate SHA, production deployment ID, alias, and rollback target.
7. If the V1.2 release fails after promotion, use the Vercel production rollback control on **piggievault-landing-v11** to restore its recorded V1.1 deployment. Confirm the previous deployment is selectable before release. See [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback). Verify the resume alias returns to V1.1, its reviewer path still works, and V1.0 still resolves to its original deployment. The V1.2 release includes no database changes, so rollback is limited to the application deployment.

## Checkpoint 4 validation

Local validation used a production build with the Supabase and AI variables removed, plus separate browser tests against a disposable local Supabase stack with synthetic accounts. ESLint, TypeScript, 308 application unit tests, five CI helper tests, three browser harness safety tests, and the PostgreSQL 17.11 upgrade and authorization regression suites passed. The isolated smoke suite passed five cases and the full browser suite passed nine. The full suite compared the rendered fixture content across all 14 guest routes before and after synthetic sign-in, monitored requests in both states, and verified the protected dashboard session afterward. The proxy boundary unit tests exercise similar non-guest prefixes and protected redirects. The SQL suites ran in disposable containers and cover the existing ownership, Storage policy, and RPC boundaries.

Chromium exercised the recruiter journey at 320, 390, 768, 820, and 1440px. Firefox exercised the same journey at 390 and 1440px. The checks started at the account-free landing CTA, discovered all 14 guest routes from rendered links, exercised keyboard activation and the full review workflow, checked reset and invalid-route responses, and returned through Exit Demo. Chromium also verified the skip link and tab reachability of every review action at 390 and 1440px. Browser requests while in the guest demo stayed on local guest routes and approved static resources. A targeted scan of 67 build assets and prerender response files found no credential patterns, private filesystem paths, configured hosted backend URLs, or signed Storage URLs. WebKit was installed locally, but its smoke launch did not complete within the allotted time. Physical-device and hosted V1.2 preview validation are pending.

The candidate keeps the V1.1 image library and adds no migration, permission, dependency, or hosted settings changes. GitHub CI and the hosted preview remain release gates after approval.
