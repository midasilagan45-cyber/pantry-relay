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
| 4 | Public GitHub repo with code, README, and an OSI-approved license | Repo prepared locally with README and MIT LICENSE | Existing public repo confirmed by user; verify latest remote, authorized push of local candidate required |
| 5 | Demo video < 3 minutes, verbal mention of the contest, public on YouTube/Vimeo/Facebook Video/Youku, description starts with `#AWSAmplifyCompetition`, no third-party trademarks or copyrighted music | Script and two actual silent local previews (77.8s original, 52.1s consistency) ready; formal spoken contest mention and public video still missing | Obtain authorized authentic narration and publish only after review |
| 6 | Article ≥ 500 words on Builder Center with: overview/why it matters, aha moment, tip/resource, lessons, cost to run, category, links to live app, repo, video | Draft ready: `BUILDER_CENTER_ARTICLE.md` (updated draft; >500 words) | Midas logs in to Builder Center, fills the 3 link placeholders, publishes |
| 7 | One category tag on the Builder Center project | #social-good | Midas, when submitting |
| 8 | Original, not previously published | Existing public project; verify originality, eligible development dates, rights and actual participant contribution | Confirmation pending |

## Remaining account and release steps

1. **AWS account**: confirm participant eligibility, authorized account and actual Basic/free plan. Check all planned managed resources and cost limits before any deployment. Do not activate paid services.
2. **GitHub**: use the existing participant-confirmed public repository, verify latest remote commits and authorized write access; preserve history and test the exact release commit. No duplicate repository is required.
3. **Deploy** (preview first, only after verifying official current command syntax, authenticated account, resources, free plan and costs):
   ```bash
   aws login
   aws amplifygen3 deploy
   ```
   Open the preview `Visit:` URL and test sign-up, "Load the sample pantry", claiming a shift. Then, with your OK:
   ```bash
   aws amplifygen3 deploy --env production
   ```
   Optionally connect Git for continuous deploys: `aws amplifygen3 app edit --git https://github.com/<owner>/pantryrelay --git-branch main`.
4. **Proof screenshots**: independently verify the required Agent Toolkit skill was installed and actually used. Capture genuine proof in `docs/` (see `docs/AGENT_TOOLKIT_PROOF.md`); exclude account secrets.
5. **Video**: record following `DEMO_VIDEO_SCRIPT.md`, say "AWS Amplify Your Ideas" out loud, upload publicly, put `#AWSAmplifyCompetition` as the first line of the description.
6. **Article**: review author/contribution accuracy and the verified cost of operation. In `BUILDER_CENTER_ARTICLE.md`, replace `[LIVE_APP_URL]`, `[GITHUB_REPO_URL]`, `[DEMO_VIDEO_URL]`; publish on AWS Builder Center.
7. **Submit** once, after checking existing entries, the latest official rules and all three public URLs. Verify the actual receipt and category tag **#social-good** before the deadline.
8. Keep the app live until winners are announced (week of February 22, 2027).

## Eligibility note

The official rules exclude residents of Hong Kong and several other places; mainland China is not on the exclusion list. Participants must be 18+ and not Amazon/AWS employees.

## Independent local audit
See docs/LOCAL_VALIDATION.md. Local PostgreSQL role simulation and concurrent checks passed, not managed Amplify Auth or Data API. Actual previous local browser: 8/8 checks and a 77.8-second silent sample screen capture in docs/demo. Follow-on [consistency validation](docs/CONSISTENCY_VALIDATION.md) adds 13/13 local PostgreSQL snapshot checks, 7/7 regression and 4/4 independent browser checks, while preserving the prior 27 database and 8 browser checks. Re-record the final selected public deployment with authentic spoken contest mention: the original 77.8s preview predates the follow-on, and the new 52.1s actual two-tab consistency preview is available in docs/demo. Both are silent and local; neither meets the spoken-contest-mention/public-upload requirements. The real public URL, cost settings, current proof screenshots, spoken demo and submission remain blocked pending authorized account access. No deployment or publication occurred in this audit.
