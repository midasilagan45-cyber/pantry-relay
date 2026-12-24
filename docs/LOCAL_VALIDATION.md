# PantryRelay independent local quality audit (2026-12-25, Beijing time)

**Not deployed.** This report covers the actual application source and real PostgreSQL engine in an isolated local test context, using entirely fictional users/pantries. It is not a managed AWS Auth/PostgREST integration test, proof of deployment, contest rating, or evidence of food delivered.

## Database changes and measured outcomes

The existing migrations were not rewritten. The third migration upgrades them in sequence. Ordinary users can only add a signup through the authorized, serializing claim RPC; repeated claims are idempotent, past shifts and overlapping real commitments are rejected, and a private practice sample never blocks real volunteering. Coordinators cannot lower capacity below existing signups. RLS and narrow column grants prevent moving a row across pantries or escalating a membership; inventory delta updates are atomic and finite and fail if stock would go below zero; the request workflow must move pending → packed → picked up. Coordinator-only current invitation visibility and rotation are backed by 16 random hex characters for new codes. Existing short invite codes continue to work until explicitly rotated.

Tested native **PostgreSQL 17.12 (Debian official package)** via two genuinely independent psql connections where contention is relevant. The fixture creates auth.uid() and synthetic authenticated/anon roles; this explicitly simulates managed identity claims, not the AWS gateway. Same source and case data:

| Checks | Original two migrations | With new migration |
|---|---:|---:|
| 25 paired checks | 11/25 | 25/25 |
| additional coordinator-only invite rotation tests | n/a | 2/2 |

Actual outcomes: direct concurrent insert overbooking accepted 2 signups for one slot before, and both direct writes rejected after; two concurrent authorized RPC claims for the final slot accept exactly one; two inventory increments now retain both (5→7 rather than 5→6); concurrent sample creation yields one rather than two pantries. Full-shift retry, ended/overlapping shifts, capacity lowering, tenant-safe mutations, finite quantities and all request lifecycle checks pass. No claim of real cloud behavior or performance.

The original two migrations are byte-identical to baseline commit 3dcbf25. The audit runs on new disposable database names, never a real backend. To repeat, prepare a local PostgreSQL server that accepts local fixture connections, set PGHOST/PGPORT/PGUSER and PSQL as appropriate plus PANTRY_LOCAL_TEST=yes, then run python3 tests/postgres_regression.py. Do not point this harness at a managed/cloud database. Existing deployed data containing invalid quantities will fail the added constraint rather than silently change inventory; audit and reconcile real counts before migration.

## Product and frontend

- Cloud client now re-reads current session identity, uses database RPC stock deltas and coordinator invite rotation, restricts each direct mutation to the selected pantry and reports failed deletes/status changes.
- UI snapshots are scoped to current identity/mode/pantry and stale responses cannot replace another pantry view. Actions serialize while pending; failed form submissions retain input. Current browser sample supports explicit reset and in-memory fallback if storage is denied.
- The use-first list includes only positive stock with approaching dates. Past-date stock is separately marked for review, not presented as ready to distribute. Counts and meal equivalents are estimates from fictional sample requests, never measured aid. Household IDs and notes warn against identifiable personal details.
- Shift controls display ended/full/conflict state and leave authoritative cross-pantry coordination to the database.
- Existing metrics tests: 4/4; new demo tests: 5/5; TypeScript, ESLint and Next.js production build pass.

### Real local browser check
The production app was started at loopback only, not deployed. Debian Chromium Headless Shell opened the actual built app, with all external page requests blocked. The smoke script checks 8 items: boot labeled fictional data, separate queues, inventory mutation, future shift claim, household status, handoff and stock persistence across reload, mobile 390px overview no page overflow, and no page JS errors. The captured mobile image is demo proof only, not AWS or judging proof. Optional smoke runner requires a local browser executable, Playwright Core and the built app; no credentials.

## Official submission blockers
The prior build record in docs/AGENT_TOOLKIT_PROOF.md is provenance only; this environment lacks the AWS CLI/Toolkit and actual install screenshot, and did not log into any account. The article is over 500 words but has placeholders for the actual app/repo/video. No real link, claimed cost, account, public source, video or submitted entry is confirmed. Next: user-authorized AWS free-tier account and Toolkit install/proof, run controlled preview + actual Auth/RLS/Data API smoke with two authorized fictional accounts, confirm pricing and no paid overages, deploy production and verify public URL, obtain authorized source publication, record <3min video and publish verified article/category by official deadline. Do not upload local test screenshots as deployment evidence.

### Local screen recording supplement (2026-12-25)
[Actual local screen recording](demo/pantryrelay-local-preview.mp4) is a 77.8-second silent video of the real local Next.js production build, clearly labeled fictional/sample, including landing, inventory review and stock update, future shift claim, household transition, handoff persistence, and mobile view. [Eight live browser checks](demo/local-e2e.json) passed. No cloud resources or measured community outcomes. The video is **not** the official submission video: AWS requires an actually working public Amplify URL during judging, and the final video must verbally mention the contest (not yet narrated). Re-record the actual deployed app and obtain genuine Toolkit proof when authorized, and include the required spoken statement. No upload has been made. The local capture script `tests/record-local-demo.mjs` is a reproducibility aid, requiring an actual local production server/Chromium/Playwright and a video-capable FFmpeg installation.
