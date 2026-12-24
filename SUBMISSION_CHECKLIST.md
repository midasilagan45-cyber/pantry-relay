# Submission checklist — AWS Amplify Your Ideas

Contest: https://builder.aws.com/build/hackathons/f6996585-e410-3e91-911c-cffaf779e7ae/amplify-your-ideas
Deadline: **January 15, 2027, 11:59 PM PT = January 16, 2027, 3:59 PM Beijing time (UTC+8)**. Submit earlier to leave time for fixes.
Category: **Social good** → tag **#social-good**

## Requirements (from the official rules)

| # | Requirement | Status | Who |
| --- | --- | --- | --- |
| 1 | Amplify skill installed in AWS Agent Toolkit and used to build the app, with proof | Skill installed (aws-amplify v3), used for scaffold, schema/RLS and build config; record in `docs/AGENT_TOOLKIT_PROOF.md`. Add screenshots of `aws agent-toolkit list-installed-skills` and the deploy output. | Previous record only; independently recheck Toolkit install and capture genuine proof |
| 2 | Web app deployed on AWS Amplify, on the free tier (Basic plan, $0) | Ready: `amplify.jsonc`, Next.js production build passes locally; managed Amplify adapter/deploy not verified in this audit | Needs Midas's AWS account |
| 3 | Live, publicly reachable URL during judging (ship gate, pass/fail) | After deploy | Needs Midas's AWS account |
| 4 | Public GitHub repo with code, README, and an OSI-approved license | Repo prepared locally with README and MIT LICENSE | Needs Midas's GitHub login to create/push the public repo |
| 5 | Demo video < 3 minutes, verbal mention of the contest, public on YouTube/Vimeo/Facebook Video/Youku, description starts with `#AWSAmplifyCompetition`, no third-party trademarks or copyrighted music | Script ready: `DEMO_VIDEO_SCRIPT.md` | Midas records screen + voice, uploads |
| 6 | Article ≥ 500 words on Builder Center with: overview/why it matters, aha moment, tip/resource, lessons, cost to run, category, links to live app, repo, video | Draft ready: `BUILDER_CENTER_ARTICLE.md` (updated draft; >500 words) | Midas logs in to Builder Center, fills the 3 link placeholders, publishes |
| 7 | One category tag on the Builder Center project | #social-good | Midas, when submitting |
| 8 | Original, not previously published | New app | — |

## Steps for Midas

1. **AWS account**: sign in (or create one). Keep the Amplify **Basic (free)** plan.
2. **GitHub**: create a new **public** repository (e.g. `pantryrelay`) and push this folder, or log in to GitHub on the build machine so it can be pushed.
3. **Deploy** (preview first):
   ```bash
   aws login
   aws amplifygen3 deploy
   ```
   Open the preview `Visit:` URL and test sign-up, "Load the sample pantry", claiming a shift. Then, with your OK:
   ```bash
   aws amplifygen3 deploy --env production
   ```
   Optionally connect Git for continuous deploys: `aws amplifygen3 app edit --git https://github.com/<owner>/pantryrelay --git-branch main`.
4. **Proof screenshots**: save them to `docs/` (see `docs/AGENT_TOOLKIT_PROOF.md`).
5. **Video**: record following `DEMO_VIDEO_SCRIPT.md`, say "AWS Amplify Your Ideas" out loud, upload publicly, put `#AWSAmplifyCompetition` as the first line of the description.
6. **Article**: in `BUILDER_CENTER_ARTICLE.md`, replace `[LIVE_APP_URL]`, `[GITHUB_REPO_URL]`, `[DEMO_VIDEO_URL]`; publish on AWS Builder Center.
7. **Submit** the project on the hackathon page with the category tag **#social-good**, before the deadline.
8. Keep the app live until winners are announced (week of February 22, 2027).

## Eligibility note

The official rules exclude residents of Hong Kong and several other places; mainland China is not on the exclusion list. Participants must be 18+ and not Amazon/AWS employees.

## Independent local audit
See docs/LOCAL_VALIDATION.md. Local PostgreSQL role simulation and concurrent checks passed, not managed Amplify Auth or Data API. The real public URL, cost settings, current proof screenshots and submission/video remain blocked pending authorized account access. No deployment or publication occurred in this audit.
