# PantryRelay: handing off every volunteer shift and every donated meal with AWS Amplify

**Category:** Social good (#social-good)

- Live app: [LIVE_APP_URL]
- Code: [GITHUB_REPO_URL]
- Demo video: [DEMO_VIDEO_URL]

## What I built

PantryRelay is a web app for volunteer-run community food pantries. It brings four things that usually live on clipboards, spreadsheets and group chats into one shared workspace:

- a **shift board** where volunteers claim open slots,
- an **expiry-aware inventory** of donated food,
- a **household box queue** that moves each request from "requested" to "packed" to "picked up",
- a **handoff log** where the outgoing crew leaves notes for the next one.

An overview dashboard ties them together with shift coverage, open slots, households waiting, available items to use first, items needing past-date review, and an estimated meal equivalent based on recorded pickups, not measured meals.

The front end is Next.js 16 with React, TypeScript and Tailwind CSS. The intended backend is AWS Amplify: hosting, a managed Postgres database and email/password authentication, configured by `amplify.jsonc` and SQL files in `migrations/`. A no-account browser demo runs the same screens on sample data in the browser.

## Why it matters

My target user is a coordinator at a small neighborhood pantry. They rely on a rotating pool of volunteers who often never meet each other. When the morning crew doesn't mention that fridge #2 runs warm, or nobody notices that Saturday's shift has zero sign-ups, fresh food gets wasted and families wait longer. Large food banks can buy software; small pantries usually can't. PantryRelay gives them a shared, reliable record that any volunteer can open on a phone. Households are tracked by number, not name.

## How it uses AWS Amplify

The database schema is plain SQL, applied as ordered migrations. Every table belongs to a pantry, and every table has row-level security enabled. Membership checks run through small `SECURITY DEFINER` helper functions in a private schema, so a volunteer only ever sees rows for pantries they belong to, and only coordinators can create or delete shifts. App actions that need guarantees are Postgres functions exposed through the data API: `create_pantry`, `join_pantry`, `claim_shift` and `load_demo_pantry`. On the client, one `PantryStore` interface has two implementations, a browser demo store and a store that calls the Amplify backend client, so the UI code never cares which one is active.

## My "aha" moment

I wrote a trigger that stamped the signed-in volunteer's display name onto new shift sign-ups. It worked for real claims, but when I loaded the sample pantry, every sample volunteer showed up as "You". The trigger ran during the seed function too, because the caller was signed in. The fix was to stamp the name only when the row's user is the current user. It was a good reminder that database logic runs for seeds and admin paths as well as for clicks in the UI, and that I should test migrations with realistic data, not just empty tables. A second local engineering pass using real PostgreSQL 17 and fictional memberships exposed less visible problems: concurrent direct inserts could overbook a final shift slot, and two stock adjustments could lose one increment. I made the claim RPC the only ordinary signup insert path, serialized claims, and moved quantity changes into one database transaction. Before the change only 11 of 25 paired regression checks passed; after it, all 25 passed, with two additional invitation tests also passing. These are local synthetic engineering checks, not deployed Amplify tests or measurements of community impact. A follow-on consistency check found that independent reads could show old stock beside an already-packed request, or pair a demoted member’s role with the previously visible invite code. A stable, security-invoker snapshot function now reads the selected pantry in one PostgreSQL statement while keeping the same row-level permissions. Local consistency checks improved from 9/13 to 13/13. The browser demo also serializes shared-storage writes with Web Locks, preserves valid pantry selection, and clearly labels session-only storage. Seven targeted production-browser regression checks went from 0/7 to 7/7; a separate actual-create and multi-tab workflow also passed. These are engineering tests with fictional data, not evidence of managed cloud availability.

## A tip for the community

Install the AWS Amplify skill in the AWS Agent Toolkit (`aws agent-toolkit add-skill --skill-name aws-amplify`) and read its migration and policy references before writing row-level security. They spell out the failure modes: a table without a grant returns "permission denied", a table with row-level security but no policy silently returns an empty list, and a membership policy that queries its own membership table fails with infinite recursion. The final engineering pass installed the official aws-amplify v3 skill through a signature-verified AWS CLI and used its access-control guidance to identify a real gap: caller-supplied primary keys could make a hidden collision distinguishable, and callers could forge system timestamps. The official local migration command created a new migration; limiting insert permissions to business fields made the same local PostgreSQL suite pass all 15 tests instead of 9, while preserving the earlier 40. Its Next.js adapter guidance also exposed a clean-build dependency on remote font downloads. Self-hosting the original OFL-licensed Geist fonts allowed the official adapter to construct and validate the local static and compute packages without the font service. [Installation and concrete use evidence](docs/AGENT_TOOLKIT_PROOF.md) includes the actual command transcript. These are reproducible local engineering results, not an AWS deployment claim.

## What I learned and what I'd do differently

I learned that authorization belongs in the database, not only in the UI. Hiding a "Delete" button is not security; the policy is. I also learned to keep demo mode and live mode behind one interface, which made it easy to polish the product before any cloud deployment.

Next time I would add live updates so two volunteers see each other's claims without refreshing, email reminders for uncovered shifts, and an export of monthly impact numbers that pantries can share with donors.

## What it costs to run

The deployment is intended to use the free **Basic** plan of AWS Amplify. The expected hackathon-scale operating budget is USD $0 **if the account's current plan, usage allowances and overage settings confirm it**. Local testing did not use paid API calls. The actual billed amount and production configuration must be checked after deployment; the app must not enable paid usage without explicit approval.

## Try it

Once the public deployment has been verified, open the submitted live app and click **Try the live demo** to explore the fictional sample yourself.

*Draft status: replace the three links only after actual deployment, repository publication and video upload. Include the independently captured Toolkit proof, capture actual deployment proof, and verify cost information before publication. Review participant contribution and authorship before publishing.*
