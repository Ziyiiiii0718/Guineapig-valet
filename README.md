# PiggieVault

**A private photo album and care tracker for guinea pigs.** Organize photos, track each pet’s care, and use optional AI suggestions to help label photos by pet.

[**Live Demo**](https://piggievault-demo.vercel.app) · [Architecture](docs/ARCHITECTURE.md) · [Security model](docs/SECURITY_MODEL.md)

[![Release CI](https://github.com/Ziyiiiii0718/Guineapig-valet/actions/workflows/ci.yml/badge.svg?branch=dev%2Fpiggievault-v1-finalization)](https://github.com/Ziyiiiii0718/Guineapig-valet/actions/runs/42877979133)

> **Demo access.** The V1.2 candidate adds an account-free **Explore Interactive Demo** entry on the landing page. It opens a sample library for Hazel and Pip, with pet profiles, photos, albums, care records, and precomputed AI examples. Review decisions clear on reload or reset. A separate reviewer sign-in uses owner-managed synthetic accounts on the isolated demo backend. See the [guest demo and release guide](docs/GUEST_DEMO.md).

## Product preview

![PiggieVault dashboard showing Clover and Juniper, recent photos, and care shortcuts](docs/images/dashboard.png)

_The dashboard brings pet profiles, recent photos, and care activity into one view._

- [Private album](docs/images/private-album.png) — “November at Home” groups three generated photos from the private gallery.
- [Pet profile](docs/images/pet-profile.png) — Clover’s overview shows a weight trend and dated health records.

## Key features

- **Private photo gallery.** Upload JPEG, PNG, or WebP images, convert HEIC/HEIF in the browser, and browse or rename photos in a chronological gallery.
- **Pet profiles and care.** Manage avatars, chart weight trends, and record dated health events with categories and notes.
- **Albums.** Organize the same stored photo into multiple albums through database memberships.
- **Human-in-the-loop review.** When inference is configured, the app suggests one or more pet identities or abstains with Unknown. Owners can confirm, correct, or skip a suggestion, or label photos manually. Machine suggestions and final human labels are stored separately.

## Architecture

| Layer              | Stack and responsibility                                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Web                | Next.js App Router, React, TypeScript, Tailwind CSS, and Recharts. Server Actions validate input and use the current user’s session for mutations.                                   |
| Auth and data      | Supabase Auth and PostgreSQL. Row Level Security (RLS) enforces owner-scoped access, and composite foreign keys keep related records under the same owner.                           |
| Media              | Private Supabase Storage buckets. The browser uploads directly using scoped signed requests. The server issues short-lived read URLs after checking ownership.                       |
| Optional inference | A separate Python/FastAPI service runs OpenCLIP. It receives authorized image bytes through a server-authenticated request, holds no Supabase credentials, and returns an embedding. |

With the service configured, OpenCLIP `ViT-B-32-quickgelu` produces a normalized 512-dimensional embedding. Reference embeddings live in PostgreSQL with pgvector. Next.js compares a photo with the owner’s compatible references using cosine similarity, aggregates the best reference scores per pet, and applies versioned thresholds before presenting a suggestion for review. See the [embedding service](ai-service/README.md) and [classification design](docs/learning/18-ai-photo-classification-and-review.md).

## Machine learning experiments

Four offline experiments compared full-image and cropped OpenCLIP, HSV and Lab coat-color features, and logistic regression on frozen features. The [experiment reports](docs/ml-experiments/README.md) document the frozen splits, capture-session grouping, and failure analysis.

| Method                                  | Correct identity ranked first | Correct final single-pet decision |
| --------------------------------------- | ----------------------------: | --------------------------------: |
| Full-image OpenCLIP                     |                           5/9 |                               2/9 |
| Cropped OpenCLIP                        |                           7/9 |                               2/9 |
| Cropped Lab prototype                   |                           8/9 |                                 — |
| Logistic regression on cropped OpenCLIP |                           8/9 |                                 — |

All rows refer to the same nine single-pet **development** images. Cropping improved ranking while the thresholded decision still overpredicted multiple pets. Lab and logistic regression were evaluated for identity ranking only in this comparison. The held-out set has no inference results, so these observations do not establish generalization or deployment accuracy.

## Engineering challenges

| Challenge                                          | Implementation                                                                                                                                                                                                                                                     |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Protect private data across accounts               | Server-side ownership checks, PostgreSQL RLS, and Storage policies enforce access. Protected `SECURITY DEFINER` RPCs run under a dedicated no-login role with narrow grants and no RLS bypass.                                                                     |
| Preserve state across retries and concurrent edits | A unique owner/path constraint lets upload finalization reconcile duplicate requests to the existing photo. Database RPCs use transactions, revision checks, and attempt tokens for operations such as avatar changes, label edits, and classification completion. |
| Recover when a photo delete spans two systems      | PostgreSQL commits a durable deletion record with the metadata change. Storage cleanup runs afterward and can be retried. An acknowledgment RPC checks for object metadata absence, and lifecycle guards prevent stale finalization from reviving a retired path.  |

## Testing and CI

- **Vitest:** 291 application tests passed for V1.0.
- **PostgreSQL 17:** Regression suites cover migration behavior, authorization, and concurrency.
- **Playwright:** Two smoke tests and three disposable-stack workflows cover sign-in and session handling, photo and album workflows, cross-account denial, and replay of a successful upload finalization request.
- **GitHub Actions:** [Release CI passed for the deployed V1.0 commit](https://github.com/Ziyiiiii0718/Guineapig-valet/actions/runs/42877979133), including lint, type checks, PostgreSQL regressions, the production build, and browser tests. CI uses generated accounts and media with disposable services and has no deployment steps.

The live demo also passed browser smoke checks for both reviewer accounts, including protected pages, care records, signed image rendering, cross-account and anonymous access denial, and the manual-review screen with AI unavailable. See [CI configuration](docs/CI.md), [database tests](tests/database/README.md), and [browser test setup](tests/e2e/README.md).

## Local development

Use Node.js 22 (CI pins 22.23.4) and pnpm 9.15.4.

1. Install dependencies with `pnpm install --frozen-lockfile`.
2. Follow the [Supabase setup guide](docs/SUPABASE_SETUP.md) for an isolated development backend. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. Leave the AI variables unset for the web-only setup.
3. Run `pnpm dev` and open `http://localhost:3000`.

Run `pnpm test`, `pnpm lint:app`, and `pnpm typecheck` for application checks. The full database and browser suites require Docker. For optional local inference, use the [FastAPI setup](ai-service/README.md).

## Known limitations and documentation

- The inference pipeline suggests identities at the image level. It does not locate individual animals, and its similarity scores are not calibrated probabilities.
- Storage and PostgreSQL have separate transaction boundaries. Photo cleanup can be retried, but there is no background cleanup worker.
- The guest demo uses fictional data and performs no uploads or live inference. The separate signed-in reviewer environment has public registration disabled.

[Architecture](docs/ARCHITECTURE.md) · [Database design](docs/DATABASE_DESIGN.md) · [Security model](docs/SECURITY_MODEL.md) · [ML reports](docs/ml-experiments/README.md) · [Release evidence](docs/RELEASE_PREPARATION.md)
