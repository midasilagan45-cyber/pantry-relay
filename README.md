# PantryRelay

**Shift handoffs for volunteer-run community food pantries.**

PantryRelay is a full-stack web app that puts a food pantry's volunteer shifts, donated-food inventory, household box queue and shift handoff notes in one shared place, so rotating volunteers who never meet can still hand off cleanly and food reaches families before it expires.

Built for the **AWS Amplify Your Ideas** hackathon on AWS Builder Center · Category: **Social good** (`#social-good`).

- Live app: _add the public AWS Amplify URL after deployment_
- Demo video: _add the YouTube link_
- Article: _add the AWS Builder Center article link_

## Features

| Area | What it does |
| --- | --- |
| Overview | Shift coverage %, open slots, households waiting, items expiring/expired, estimated meals delivered, next shifts, "use first" list, urgent handoffs |
| Shifts | Week board grouped by day; claim / release a slot; full shifts can't be claimed; coordinators add or delete shifts |
| Inventory | Donations with quantity and expiry; expired / expiring-soon flags; "Use first" filter; +/− quantity; coordinators remove items |
| Households | Kanban queue Requested → Packed → Picked up, with household size and dietary notes; households tracked by number, not name |
| Handoffs | Notes for the next crew, urgent notes pinned on top |
| Pantries | Create a pantry (you become coordinator, get an invite code) or join one with an invite code |
| Demo mode | "Try the live demo" runs the whole app with realistic sample data stored in the browser, no account needed |

## Architecture

```
Browser (Next.js 16 + React 19 + Tailwind CSS 4)
   │
   ├── Demo mode ──► DemoStore ──► Web Locks + localStorage (when supported)
   │
   └── Live mode ──► CloudStore ─► @aws-amplifygen3/backend-client-js
                                      │
                        AWS Amplify backend (managed Postgres + Auth)
                        migrations/*.sql: tables, grants, row-level security,
                        security-definer RPCs (create_pantry, join_pantry,
                        claim_shift, load_demo_pantry), invoker snapshot RPC
```

Both stores implement the same `PantryStore` interface (`lib/types.ts`). The demo uses fictional records, not real multi-user identity or managed cloud data. When available, same-origin Web Locks serialize entire browser read/modify/write operations; other browsers clearly indicate single-tab or session-only mode. Reload restores an available selection. The web app still needs to be served; this is not an offline-installable PWA.

**Security model (live mode).** Every table has row-level security enabled. Membership checks go through `SECURITY DEFINER` helper functions in a private schema (`private.my_pantry_ids()`, `private.is_coordinator()`), so members only see their own pantry's rows, and only coordinators can add or delete shifts. `claim_shift` locks the shift row before counting sign-ups, so two volunteers can't both take the last slot. Pantries and memberships can only be created through RPCs; direct inserts are not granted. The stable SECURITY INVOKER `get_pantry_snapshot` reads the selected pantry, membership, inventory, shifts, requests and notes together within one PostgreSQL statement snapshot, rather than mixing independently committed queries. It preserves RLS and coordinator-only invite projection. A failed refresh hides the stale editable view; UI mutations check session identity and refresh after uncertain outcomes.

## Tech stack

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- AWS Amplify: hosting + backend (Postgres, email/password auth, data API), configured in `amplify.jsonc`
- Database schema as ordered SQL migrations in `migrations/`

> Note on Amplify generations: this project targets the **new AWS Amplify** (configured with `amplify.jsonc`, deployed with the `aws amplifygen3` CLI that the AWS Amplify skill in the AWS Agent Toolkit uses). An `amplify.yml` is included only as a fallback build spec for Amplify Hosting.

## Run locally (demo mode, no AWS account)

Requirements: Node.js 20.9+ (Node 24 recommended).

```bash
npm ci
npm run dev
# open http://localhost:3000 and click "Try the live demo"
```

Without an Amplify backend attached, `/app` runs in demo mode automatically.

## Run locally with the Amplify backend

Requires Docker (or Finch) and the AWS CLI v2 with `aws amplifygen3`.

```bash
aws amplifygen3 local run     # starts the local backend, applies migrations, starts Next.js
```

## Deploy to AWS Amplify

```bash
aws login                                   # sign in to your AWS account
aws amplifygen3 deploy                      # deploy to the preview environment
aws amplifygen3 deploy --env production     # after checking preview
```

Or connect the GitHub repository for continuous deployment:

```bash
aws amplifygen3 app edit --git https://github.com/<owner>/<repo> --git-branch main
```

The first deployment creates the backend and applies `migrations/`. Amplify injects `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` at build time; `next.config.ts` exposes them to the browser (both are safe to publish).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Production build (includes TypeScript check) |
| `npm run build:amplify` | Build with the AWS Amplify Next.js adapter (what Amplify runs) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Unit tests for the impact/expiry logic (Node test runner) |
| `npm run test:demo` | Browser-store unit regressions (local compiled target) |
| `npm run test:cloud` | Client RPC/identity contract tests (mock client, no AWS) |

## Project layout

```
app/                 Landing page (/) and the app (/app)
components/          UI primitives and the five app views
lib/                 Types, metrics, sample data, demo store, Amplify backend store
migrations/          SQL schema, RLS policies, RPCs and sample-pantry seed
amplify.jsonc        AWS Amplify build + backend auth configuration
amplify.yml          Fallback build spec for Amplify Hosting
tests/               Unit tests
docs/                Screenshots and Agent Toolkit proof
```

## License

MIT — see [LICENSE](LICENSE).

## Local engineering validation
The independent December 25 quality pass is documented in [docs/LOCAL_VALIDATION.md](docs/LOCAL_VALIDATION.md). It tests the ordered migrations with real local PostgreSQL and the production Next.js browser demo with fictional fixtures; actual AWS migration/Auth/deployment and public submission remain to be verified. Run the original metric tests using npm test and local demo regressions using npm run test:demo.

[Local recorded product preview](docs/demo/pantryrelay-local-preview.mp4) is a 77.8s silent, actual browser walkthrough of the fictional sample (8/8 integration checks), not cloud deployment proof or the final required narrated contest video. See [local validation](docs/LOCAL_VALIDATION.md).

The follow-on consistency pass is documented in [docs/CONSISTENCY_VALIDATION.md](docs/CONSISTENCY_VALIDATION.md). Actual local PostgreSQL checks and production Chromium regression/holdout tests passed; the previous silent preview predates the follow-on improvements and remains local historical evidence. A distinct [52-second local recording](docs/demo/pantryrelay-consistency-local.mp4) shows the actual production build with two browser tabs concurrently changing 16 cartons to 18, synchronized household and handoff state, reload and pantry navigation. [Actual checks](docs/demo/consistency-e2e.json) and two-tab screenshots are included. Both videos are silent and local; neither meets the required public narrated contest video or proves managed AWS deployment.

The [Toolkit engineering pass](docs/TOOLKIT_VALIDATION.md) records the signed official CLI and installed Gen 3 skill used to generate a new least-privilege migration. The previous four migrations are unchanged. All 55 local PostgreSQL checks and 22 production-browser checks pass; the real official adapter packages a build locally. Geist variable fonts are self-hosted with the original [OFL license](public/licenses/geist-OFL.txt), so fresh builds do not depend on Google Fonts. These are local engineering checks, not managed Auth, hosted Data API or public deployment proof.
