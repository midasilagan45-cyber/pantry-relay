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

An overview dashboard ties them together with shift coverage, open slots, households waiting, items to use first, and an estimate of meals delivered.

The front end is Next.js 16 with React, TypeScript and Tailwind CSS. The back end is the new AWS Amplify: hosting, a managed Postgres database and email/password authentication, all described by `amplify.jsonc` and SQL files in `migrations/`. A no-account live demo runs the same screens on sample data in the browser.

## Why it matters

My target user is a coordinator at a small neighborhood pantry. They rely on a rotating pool of volunteers who often never meet each other. When the morning crew doesn't mention that fridge #2 runs warm, or nobody notices that Saturday's shift has zero sign-ups, fresh food gets wasted and families wait longer. Large food banks can buy software; small pantries usually can't. PantryRelay gives them a shared, reliable record that any volunteer can open on a phone, Households are tracked by number, not name.

## How it uses AWS Amplify

The database schema is plain SQL, applied as ordered migrations. Every table belongs to a pantry, and every table has row-level security enabled. Membership checks run through small `SECURITY DEFINER` helper functions in a private schema, so a volunteer only ever sees rows for pantries they belong to, and only coordinators can create or delete shifts. App actions that need guarantees are Postgres functions exposed through the data API: `create_pantry`, `join_pantry`, `claim_shift` and `load_demo_pantry`. On the client, one `PantryStore` interface has two implementations, a browser demo store and a store that calls the Amplify backend client, so the UI code never cares which one is active.

## My "aha" moment

I wrote a trigger that stamped the signed-in volunteer's display name onto new shift sign-ups. It worked for real claims, but when I loaded the sample pantry, every sample volunteer showed up as "You". The trigger ran during the seed function too, because the caller was signed in. The fix was to stamp the name only when the row's user is the current user. It was a good reminder that database logic runs for seeds and admin paths as well as for clicks in the UI, and that I should test migrations with realistic data, not just empty tables.

## A tip for the community

Install the AWS Amplify skill in the AWS Agent Toolkit (`aws agent-toolkit add-skill --skill-name aws-amplify`) and read its migration and policy references before writing row-level security. They spell out the failure modes: a table without a grant returns "permission denied", a table with row-level security but no policy silently returns an empty list, and a membership policy that queries its own membership table fails with infinite recursion. Following the private-helper pattern saved me from all three.

## What I learned and what I'd do differently

I learned that authorization belongs in the database, not only in the UI. Hiding a "Delete" button is not security; the policy is. I also learned to keep demo mode and live mode behind one interface, which made it easy to polish the product before any cloud deployment.

Next time I would add live updates so two volunteers see each other's claims without refreshing, email reminders for uncovered shifts, and an export of monthly impact numbers that pantries can share with donors.

## What it costs to run

PantryRelay runs on the free **Basic** plan of AWS Amplify, which costs **USD $0 per month**. The Basic plan includes hosting on the Amplify CDN, builds, the backend database and authentication, with monthly allowances of 5 vCPU-hours of compute, 1 million CDN requests, 100 GB of data transfer, 100 backend compute unit-hours per backend and up to 2 GB-months of database storage. A small pantry with a few dozen volunteers and modest traffic fits comfortably inside those allowances. Overage is off by default, so the app does not silently start charging. For a hackathon-scale deployment, the expected running cost is $0.

## Try it

Open the live app and click **Try the live demo** to explore it yourself.
