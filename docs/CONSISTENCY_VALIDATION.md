# PantryRelay consistency follow-on, December 25, 2026 (Beijing)

This independent local audit starts with participant-authorized Git commit
`45127ee285674998cb6d68f7366aa7f411925230`, not the older original
two-migration prototype. All identities, pantry records and operational
transitions in the tests are fictional. No AWS login, paid services, live
deployment, remote publication, or managed Auth/gateway test occurred.
The previous 77.8-second silent video remains historical local evidence.

## Actual defect and design
- Seven independent parallel Data API reads could observe different committed
  database states. The new ordered migration adds a single
  `get_pantry_snapshot(uuid)` JSON RPC: **STABLE SECURITY INVOKER**, pinned
  search path, execute granted only to authenticated, no new underlying table
  grants, no user-supplied auth ID, no RLS bypass. The existing role-masked
  list projection supplies invite visibility. Nested signups and ordered arrays
  come from the same PostgreSQL statement snapshot. The first three migrations
  are unchanged. This reduces seven pantry data requests to one RPC (separate
  Auth session checks are retained). No gateway-latency claim is made.
- Real browser reproduction: unavailable storage could stall boot, default
  sample could not reach the pantry picker, reload lost selection, a second tab
  could change the pantry list without the first knowing, and a removed selected
  pantry still showed editable stale contents. Now selection is validated against
  current membership, pending requests are generation-fenced by actual session
  ID and pantry, successful read-back is distinct from mutation success, failed
  snapshots are cleared, and a missing pantry returns to a refreshed picker.
  Focus/other-tab changes trigger synchronization; an accepted operation
  supersedes stale background reads. An uncertain mutation transport result
  reloads current state and warns against blindly repeating it.
- Browser demo transactions use exclusive same-origin Web Locks for the entire
  read/validate/write, including initial seed/reset and cross-pantry changes.
  They never replay a callback that already ran and threw. Without lock support,
  the app explicitly labels single-tab storage; blocked/corrupt storage uses
  session-only data and does not overwrite an unreadable record. Session
  preference failures do not stop the app. This is local demo persistence,
  not a multi-user backend or an offline-installable PWA.
- Cloud client checks actual session identity before operations, rejects
  mismatched/incomplete snapshot payloads, and the UI resets on identity
  changes or membership loss. Managed gateway timing and auth token switching
  are still unverified; a database RLS policy remains the authoritative defense.

## Paired PostgreSQL 17.12 tests
Actual native PostgreSQL with synthetic authenticated/anon roles and
`auth.uid()` shim; two independent psql sessions for concurrent work:

| Check set | previous 45127ee | follow-on |
|---|---:|---:|
| snapshot/role/consistency checks | 9/13 | 13/13 |
| previous integrity/role tests | 27/27 (prior audit) | 27/27 (rerun) |

The controlled schedule read stock 5 before an atomic test transaction and
then a packed request after it: the previous combined response never existed
in the database; the new response reported consistent stock 3 + packed.
Role demotion previously produced the volunteer role next to the previously
visible coordinator invite; the same-statement snapshot masks it. In a
12-transaction writer run, the first baseline observed 8 impossible composite
states, whereas the new snapshot observed 13 distinct valid states with zero
invalid states. Scheduling can alter the number of observations; the paired
deterministic interleaving and invariant are the relevant result. This test
transaction is a diagnostic of consistency, not a claim that logging a
household pickup automatically decrements stock in the app. Member revocation,
foreign/anonymous access, invite visibility, complete nested shifts and
empty lists were also checked. The real cloud gateway and managed Auth remain
untested.

## Production browser and code checks
Actual local production Next.js build in Chromium Headless Shell, all external
page resource requests blocked. Frozen before implementation, baseline
0/7 -> follow-on 7/7 targeted checks:
1. default sample can reach pantry picker;
2. reload restores authorized selection;
3. a second tab's pantry creation refreshes the list;
4. an externally removed selected pantry no longer shows editable stale rows;
5. a write waits for a real held Web Lock, then two simultaneous increments
   both persist (16 -> 17 -> 19) and survive reload;
6. blocked sessionStorage does not prevent boot;
7. blocked localStorage is labeled session-only, with working in-session stock.

The initial lock probe reloaded immediately after click dispatch, which
could cancel a pending async transaction before it was accepted. It was
corrected to wait for both visible confirmations before reload; both previous
and candidate production builds were rerun with that identical revised test.
The previous source still failed all seven, including bypassing an active
Web Lock. The case does not claim a write canceled before confirmation commits.

Separate independent holdout (no localStorage fixture injection): actual UI
sample -> create empty fictional pantry -> log donation; concurrent changes
in two separate pantries survive reload and do not mix rows; household status
progresses across two tabs; no page errors. 4/4. Existing 8/8 real local
browser smoke checks still pass (mobile, stock, shift, household, handoff,
persistence). Previous 4 metric + 5 demo unit checks pass, plus 3 new mocked
client-contract checks (single RPC, session mismatch before mutations,
invalid response rejection); total 12 client/unit checks. Lint, TypeScript and
production build pass. These are independent local tests, not real social
impact, judging results, production availability, or official deployment proof.

## Reproduce using local dependencies
- `npm test`, `npm run test:demo`, `npm run test:cloud`, `npm run lint`,
  `npm run typecheck`, `npm run build`.
- Real PG tests require an explicitly local disposable test instance and
  role shim. Set PGHOST, PGPORT, PGUSER, PSQL, PANTRY_LOCAL_TEST=yes as in
  `tests/postgres_regression.py`. Set PANTRY_SNAPSHOT_STAGE=candidate for
  `python3 tests/postgres_snapshot.py`; to repeat previous source comparison,
  set PANTRY_SNAPSHOT_STAGE=baseline and PANTRY_BASELINE_ROOT to a clean
  45127ee checkout. Never run the fixture on managed or production database.
- For browser regressions, point PANTRY_SMOKE_URL at a loopback production
  `next start`, set CHROMIUM and PLAYWRIGHT_MODULE to installed binaries.
  `node tests/browser-consistency.mjs` (PANTRY_EXPECT_PASS=yes for candidate),
  `node tests/browser-consistency-holdout.mjs`, `node tests/browser-smoke.mjs`.
  Existing optional recording script is separate.

## Release gates / known limits
Actual Amplify application, auth, JSONB RPC gateway compatibility and resource
cost configuration must be tested in the authorized preview environment.
Snapshot is one pantry payload, not real-time streaming or a large-pantry
pagination solution; browser storage without Web Locks is single-tab only;
deployed reloading requires working app hosting. A pre-confirmation transport
failure may have an uncertain write outcome; refresh before repeating.
Do not claim verified volunteer adoption or meals delivered. Actual AWS Agent
Toolkit installation/use proof, free-tier/cost settings, public URI, repository
publication, authentic narrated under-three-minute demo with spoken contest
mention, required video description, article and category submission remain
release blockers. Previous silent demo is **not** final submission proof.

## Independent selected-candidate replay

The selected e2a9922 source was fast-forwarded locally and rebuilt with no backend URL or key. The separate production browser recording in [docs/demo/pantryrelay-consistency-local.mp4](demo/pantryrelay-consistency-local.mp4) is 52.08 seconds, silent, with 8/8 actual workflow checks (two real tabs each add one carton, reaching 18 in both; household and handoff synchronization; reload restores the count and pantry; back to picker; no external requests/page errors). Screenshots of both tabs and the concise checks JSON are included. The original 77.8s video stays unchanged. Actual local PostgreSQL 17.12 was independently rerun: candidate 13/13 new snapshot and 27/27 legacy checks, 13 consistent samples and zero impossible combinations in the concurrent writer probe. Separate 12/12 client tests and production build passed. These are not a managed AWS preview or a public competition video.

The real browser capture is reproducible with the local production server listening on loopback, `PANTRY_SMOKE_URL`, `PLAYWRIGHT_MODULE`, `CHROMIUM`, `PLAYWRIGHT_BROWSERS_PATH` and `PANTRY_VIDEO_OUT` set to local authorized browser binaries and output paths, then `node tests/record-consistency-demo.mjs`. It blocks non-loopback requests and logs actual checks; it requires no service credentials.
