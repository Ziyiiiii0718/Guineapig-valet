# PiggieVault V1.2

**A private photo album and care tracker for guinea pig owners.** Keep pet photos, albums, weight trends, and health notes together. Optional AI suggestions help label photos, with the final decision left to the owner.

[**Try the guest demo — no account required**](https://piggievault-landing-v11.vercel.app/demo) · [Public landing page](https://piggievault-landing-v11.vercel.app/)

## What you can try

Explore fictional guinea pigs Hazel and Pip, their photos and albums, and sample weight and health records. In **AI Review**, try confirming, correcting, or skipping a precomputed suggestion, or marking a photo Unknown. The examples illustrate a two-pet suggestion, an incorrect suggestion, and abstention. Guest review decisions live in browser memory and clear on reload or reset. The guest demo has no photo uploads or live inference. [Guest demo guide](docs/GUEST_DEMO.md)

![Authenticated dashboard with two sample guinea pigs, recent photos, and care shortcuts](docs/images/dashboard.png)

_Authenticated dashboard with sample data._ [Private album](docs/images/private-album.png) · [Pet profile and weight chart](docs/images/pet-profile.png)

## Authenticated application

- **Photo library and albums.** Upload JPEG, PNG, or WebP, import HEIC/HEIF with browser conversion, browse photos by date, and add one stored photo to multiple albums.
- **Pet profiles and care.** Manage profiles and avatars, chart weight with Recharts, and keep dated health records.
- **Photo review.** Label photos manually or review suggestions from a configured inference service. The app stores the original machine suggestion separately from the owner's final labels.

## How it works

The web app uses Next.js App Router, React, TypeScript, and Tailwind CSS. The guest routes render bundled fixtures and keep review state on the client. The signed-in app uses Supabase Auth and validates mutations on the server. PostgreSQL Row Level Security enforces per-owner access. Private Supabase Storage uses scoped upload requests and short-lived read URLs.

For optional inference, the web server sends authorized image bytes to a separately deployed Python/FastAPI service. OpenCLIP returns an embedding, a numerical representation of the image. The app uses cosine similarity to compare that embedding with the owner's compatible references stored in PostgreSQL with pgvector. Thresholds determine whether it suggests one or more pets or abstains. Scores reflect similarity rather than calibrated probabilities. [Architecture](docs/ARCHITECTURE.md) · [Security model](docs/SECURITY_MODEL.md) · [Classification design](docs/learning/18-ai-photo-classification-and-review.md)

## Offline ML experiments

Four development experiments compared full-image and manually cropped OpenCLIP, HSV and Lab color features, and logistic regression on frozen features. Cropping improved identity ranking on the small development set, while the thresholded classifier still tended to overpredict multiple pets. Shared capture sessions limit how much independent evidence the samples provide. The held-out set has no inference results. [Methods and results](docs/ml-experiments/README.md)

## Testing and CI

[GitHub Actions passed Release verification for V1.2 source commit `4f59a3f` on PR #3](https://github.com/Ziyiiiii0718/Guineapig-valet/actions/runs/46535297491/job/142259512594). The run covered application and harness safety tests, ESLint, TypeScript, PostgreSQL 17 regressions, a production build, and Playwright. The workflow provisions disposable services and synthetic data for its tests. [CI configuration](docs/CI.md) · [Browser tests](tests/e2e/README.md)

## Run locally

1. Use Node.js 22 (CI pins 22.23.4) and pnpm 9.15.4. Run `pnpm install --frozen-lockfile`.
2. Run `pnpm dev` and open `http://localhost:3000/demo` to explore guest routes with bundled data.
3. For authenticated features, use an isolated Supabase project with the reviewed schema through migration `0015`, email/password Auth, and private Storage. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. Follow the [Supabase setup guide](docs/SUPABASE_SETUP.md) and [release migration notes](docs/RELEASE_PREPARATION.md) for the target's baseline and migration prerequisites.
4. For optional live inference, deploy the [FastAPI service](ai-service/README.md), configure server-only `AI_SERVICE_URL` and `AI_SERVICE_TOKEN` in Next.js, and add reference photos for the signed-in owner's pets.

Run `pnpm lint:app`, `pnpm typecheck`, `pnpm test`, and `pnpm build`. The build fetches Google Fonts. See the [database regression setup](tests/database/README.md) and [browser test setup](tests/e2e/README.md) for Docker-backed checks.
