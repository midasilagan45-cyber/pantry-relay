# PantryRelay demo video script (target 2:15, must stay under 3:00)

Rules this script satisfies:
- Under 3 minutes.
- **Says the contest name out loud**: "AWS Amplify Your Ideas" (at 0:05).
- Shows the app working on its public AWS Amplify URL.
- No third-party trademarks, copyrighted music or other material.

Before recording: open the live URL in a fresh browser window, reset the sample data if needed, and use 1366×860 or larger. Record in English (voiceover or live narration).

| Time | Screen | Narration |
| --- | --- | --- |
| 0:00–0:12 | Landing page, scroll slowly | "Hi, I'm Midas, and this is my entry for the AWS Amplify Your Ideas contest. It's called PantryRelay." |
| 0:12–0:30 | Landing page "The problem" section | "Small community food pantries run on rotating volunteers who rarely meet. Shifts live on sign-up sheets, stock on spreadsheets, and handoff notes in group chats. When information gets lost, fresh food expires and families wait longer." |
| 0:30–0:38 | Click **Try the live demo** | "PantryRelay puts shifts, inventory, household boxes and handoff notes in one shared place. Let me open the live demo." |
| 0:38–0:55 | Overview dashboard | "This is the coordinator's overview for a sample pantry: shift coverage, open slots, households waiting, food that expires soon, and estimated meals delivered. Urgent handoff notes are right here." |
| 0:55–1:15 | Shifts tab: claim "Evening packing"; show "Morning restock" is Full | "On the shift board, a volunteer claims an open slot with one tap. Full shifts can't be claimed, and in the live version the database locks the shift so two people can't take the last slot." |
| 1:15–1:32 | Inventory tab: "Use first" filter, decrease Whole milk, log a donation | "Inventory is sorted by expiry. The Use first filter shows what expired or expires within five days, so volunteers hand out the most urgent food first." |
| 1:32–1:47 | Households tab: mark a request packed, then picked up | "Household requests move from requested to packed to picked up. Families are tracked by household number, not by name." |
| 1:47–2:00 | Handoffs tab: post an urgent note | "At the end of a shift, volunteers leave notes for the next crew, and urgent notes stay pinned to the top." |
| 2:00–2:12 | Sign-in screen / show the deployed URL in the address bar; optionally show `migrations/` and `amplify.jsonc` in the repo | "The live version uses AWS Amplify for hosting, authentication and a Postgres backend. Row-level security keeps each pantry's data visible only to its own members, and the whole app deploys from one configuration file." |
| 2:12–2:15 | Closing card with the live URL | "PantryRelay: every volunteer shift, every donated meal, handed off cleanly. Thanks for watching." |

Word count of narration: about 300 words, roughly 2:10–2:20 at a normal pace.

## Upload details

- Platform: YouTube (or Vimeo / Youku), visibility **Public** or Unlisted-but-publicly viewable as the rules require "publicly visible".
- Title: `PantryRelay – AWS Amplify Your Ideas | Social good`
- Description, first line must be:

```
#AWSAmplifyCompetition
```

Then add: live app URL, GitHub repo URL, and "Category: Social good (#social-good)".
