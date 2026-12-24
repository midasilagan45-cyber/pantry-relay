# PantryRelay — official Toolkit and local deployment-readiness pass

Date: December 25, 2026 (Beijing). Starting source: participant-authorized
commit `07c6a7799df3e2428b1ed50f9c5bbb4eda5c3500`.
No AWS account credentials, paid resources, managed Auth, public deployment,
public posting or remote push were used. All database test identities and
records are fictional. The independently verified prior database/browser
work and the earlier silent videos remain historical evidence.

## 1. Official tool and concrete use

The [official installation/use transcript](toolkit-evidence/terminal-transcript.txt)
records a cryptographically verified AWS CLI 2.44.8 installation and the
actual Toolkit CLI installation of catalog skill aws-amplify v3 to an
isolated Codex home. The local skill files and relevant references are
[checksummed](toolkit-evidence/skill-sha256.txt). Relevant official guide
sources: [CLI installation](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html),
[Agent Toolkit CLI](https://docs.aws.amazon.com/agent-toolkit/latest/userguide/aws-cli.html),
[competition requirements](https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas?tab=rules).

The installed skill was consulted for the Gen 3 decision, existing-project
scaffolding, least privilege in insert grants, ordered migrations, the
existing browser SDK and the Next.js adapter. Its actual CLI accepted the
existing project via `local init --type fullstack --skip-install` (the old
config comments were restored). The official `local migration create`
command generated the new SQL filename automatically in order, one second
after the latest existing migration. The previous four migrations are
byte-for-byte unchanged. The local status showed no running stack; the
actual migration list failed `not_running` and db lint failed
`container_runtime_not_found` (Docker/Finch absent). Nothing was installed
system-wide, and no alternate container or cloud credentials were used.

## 2. Database privilege regression

The installed skill's grant guidance identifies the difference between
row-level security and the permission to supply a particular insert
column. The previous source granted table-level INSERT on shifts,
inventory and handoff notes. A genuinely hidden synthetic ID and a new
ID produced different outcomes in a permitted pantry insert: the former
failed a uniqueness constraint and the latter was accepted. Separately,
the caller could set a future creation/update timestamp, a problem for
handoff chronology. This is a local PostgreSQL observation, **not** a
reported real-world attack or verified behavior of the managed HTTP gateway.

The actual generated migration revokes table-level INSERT grants and
grants only the business fields the app already sends. Database defaults
own the IDs and timestamps. Existing RLS policies, authenticated
membership checks, coordinator-only shift writes, author validation and
previous four migration contents are unchanged. Existing household request
column grants already correctly restricted its timestamps.

Frozen `tests/postgres_insert_privileges.py` SHA-256:
`e45b9ea476e88f1de76cebfc3bc330b76e0a09ecf64f9a893e64bad778145872`.
Identical test file and native PostgreSQL 17.12, using fixture roles and
`auth.uid()` shim:

| Checks | prior | candidate |
|---|---:|---:|
| Hidden primary-key write probe (three tables) | 0/3 | 3/3 |
| System timestamps (four tables) | 1/4 | 4/4 |
| Positive actual SQL write shapes/defaults | 4/4 | 4/4 |
| Unauthorized role/tenant writes remain denied | 4/4 | 4/4 |
| **New total** | **9/15** | **15/15** |
| Prior integrity/security | 27/27 (previous audit) | 27/27 (rerun) |
| Prior snapshot/consistency | 13/13 (previous audit) | 13/13 (rerun) |

Actual candidate total **55/55 local PostgreSQL checks**. The new tests
use identical SQL before and after. The three hidden IDs cannot be read
by their probe actors, and after the migration both hidden and unused ID
writes are rejected with SQLSTATE 42501. Legitimate client-shaped inserts
still succeed with generated IDs and timestamps and correct handoff author.
The fixture creates no real accounts or pantry records. The migration
has not been applied to any managed backend.

## 3. Real deployment adapter packaging

With an isolated home, cached dependencies copied from the previous
validated tree, offline npm resolution and no proxy/Google Fonts access,
both the ordinary fresh Next.js build and the **actual**
`npm run build:amplify` (official `@aws-amplifygen3/adapter-nextjs@1.1.1`)
failed before font changes: Next.js attempted Geist and Geist Mono downloads.

The candidate keeps the same open-source font family through
`next/font/local`. Two unmodified official Geist font assets are pinned
by commit and checksum in [font provenance](../app/fonts/README.md); the
full SIL Open Font License accompanies them in the app's public license
directory. They are not claimed as original contest work. Dependencies
and lockfile did not change.

Under the same isolated offline command, a fresh adapter build succeeded,
validated the compute entrypoint and sizes and generated its deployment
manifest. Its local artifact contained 35 static files and 1,241 compute
files, with total regular non-symlink file bytes 42,765,911. The manifest
declares NodeJs-24.x compute entrypoint and routes for landing, app,
static assets and public font license. Both bundled font binaries and
the license match the source SHA-256 byte-for-byte. See
[sanitized artifact summary](toolkit-evidence/adapter-summary.json).
A separate fresh ordinary production build then succeeded without any
Google Fonts request. Actual server-side cloud packaging/deployment
and router behavior remain unverified.

## 4. Full local release checks

- 4 metric + 5 browser-demo-store + 3 mocked cloud-contract tests = **12/12**.
- Actual production Chromium: prior 8 smoke, 7 consistency and 4 independent
  workflow checks all passed with the self-hosted fonts.
- New independent actual browser holdout: both local font binaries were
  loaded with their exact hashes on a mobile viewport; the original OFL
  license was served with its exact hash; actual fictional demo loaded
  with no external resource requests or page errors. **3/3** additional
  checks, **22/22** actual browser checks overall. This holdout was made
  after the font fix; the paired fresh-build failure was recorded before it.
- Lint, strict TypeScript, production Next.js and official adapter build
  passed. There were no new runtime dependencies.
- Previous silent browser videos and previous remote source have not
  been modified.

## 5. Reproduce and limits

Use an authorized isolated development environment. The official
signature-verification procedure above, actual `agent-toolkit add-skill`
and local skill reference files establish provenance; installation does
not require an actual AWS account. Install Node dependencies from the
verified project lockfile, and run:

```bash
npm test
npm run test:demo
npm run test:cloud
npm run lint
npm run typecheck
npm run build
npm run build:amplify
```

On a disposable native loopback-only PostgreSQL test instance, use the
same environment variables and setup described in
[consistency validation](CONSISTENCY_VALIDATION.md); also run
`PANTRY_ACL_RESULT=/tmp/pantry-local-acl.json PANTRY_REQUIRE_ACL_PASS=yes
python3 tests/postgres_insert_privileges.py` with that fixture connection.
Do not run these scripts on a managed or production database. The new
browser test uses the same local fixture Chromium and Playwright variables
as previous tests, e.g. `node tests/browser-fonts.mjs`.

Do not mistake the native PostgreSQL role emulator for Amplify's local stack
or managed Auth/Data API. The next hard gate is an authorized real AWS
account, confirmed Basic/free-tier costs, preview deployment and actual
sign-in/read/write tests, followed by verified public deployment, a genuine
spoken contest-demo video and formal submission. The installed skill and
real local use are now evidenced; eligibility and judge acceptance are
not assured.
