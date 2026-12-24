# Proof: AWS Amplify skill installed in the AWS Agent Toolkit

The competition requires proof that the Amplify skill was installed in the AWS Agent Toolkit and used to build the app.

## Previous build-machine notes (recorded, not independently verified in this local audit) (December 24, 2026, Asia/Shanghai)

AWS CLI installed: `aws-cli/2.44.8`

```
$ aws agent-toolkit add-skill --skill-name aws-amplify
  Installed aws-amplify (v3) to Cursor — ~/.cursor/skills.

$ aws agent-toolkit list-installed-skills
{
    "skills": [
        {
            "agent": "Cursor",
            "name": "aws-amplify",
            "path": "/home/box/.cursor/skills/aws-amplify/SKILL.md"
        }
    ]
}

$ cat ~/.cursor/skills/aws-amplify/.aws-skill-metadata
{"version": "v3"}
```

## How the skill was used

- The skill's decision rule picked **Gen 3 (the new AWS Amplify)** because the project is configured by `amplify.jsonc`.
- Backend scaffolded with `aws amplifygen3 local init --type fullstack`, which created `amplify.jsonc`, `migrations/`, and installed `@aws-amplifygen3/backend-client-js` and `@aws-amplifygen3/adapter-nextjs`.
- Tables, grants, row-level security and policies follow the skill's migration template and policy patterns (owner/member checks through `SECURITY DEFINER` helpers in a private schema; public-safe aggregates through RPCs).
- Build uses the adapter named in the skill's configuration reference: `npx @aws-amplifygen3/adapter-nextjs`.
- Deployment follows the skill's flow: `aws amplifygen3 deploy` (preview) then `aws amplifygen3 deploy --env production`.

## Screenshots to add before submitting

Take these on the machine/agent used for deployment and save them in this folder:

1. `skill-installed.png` — terminal showing `aws agent-toolkit list-installed-skills` with `aws-amplify`.
2. `amplify-deploy.png` — terminal showing `aws amplifygen3 deploy` finishing with the `Visit:` URL.
3. `amplify-console.png` — the Amplify console showing the app and a successful deployment.

Then include 1–3 in the Builder Center article.

## Current verification boundary
The independent local code audit verified actual PostgreSQL migrations and the Next.js build, not the AWS Agent Toolkit installation or Amplify deployment. The tool was not available in the local audit environment. Keep the earlier notes as provenance, and capture real terminal/console screenshots on the authorized deployment machine. Do not fabricate or repurpose browser/demo screenshots as Toolkit or deployment proof.
