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

## Earlier audit boundary (superseded for local skill installation below)
The earlier audit verified PostgreSQL migrations and the Next.js build, but did not yet have the AWS CLI. Its prior Cursor notes remain unverified. The later evidence below establishes a separate genuine local installation and concrete use. No browser/demo screenshot is Toolkit or deployment proof.

## Independently verified local install and use (December 25, 2026, Beijing)

The later engineering pass installed the **real AWS CLI 2.44.8** from
the [official AWS CLI Linux distribution](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html)
and first verified its detached PGP signature against the exact AWS CLI
Team key fingerprint published by AWS:

`FB5D B77F D5C1 18B8 0511 ADA8 A631 0ACC 4672 475C`

GnuPG returned both a good signature and `VALIDSIG` against this
fingerprint for the 80,830,825-byte ZIP, signed December 23, 2026.
The ZIP SHA-256 was
`26bcf80dd4a42ea441b4d0e6a993bc517814e4aa2af56d9b943996148cbeae32`.
The normal isolated-keyring trust warning is distinct from the verified
cryptographic signature; the expected fingerprint was separately matched.

The [documented Toolkit CLI command](https://docs.aws.amazon.com/agent-toolkit/latest/userguide/aws-cli.html)
was then executed in a fresh isolated home with a dedicated Codex skill
directory (not a global machine setting and not the participant's AWS
account). The before-list was empty; the command installed the catalog's
`aws-amplify` v3 to Codex, and the after-list reported the actual installed
`SKILL.md`. Its metadata reported `{"version": "v3"}`.

The installed skill was **used during this app's engineering**, not
merely downloaded:

1. The Gen 3 project decision was confirmed from `amplify.jsonc`.
   The actual CLI `aws amplifygen3 local init --type fullstack --skip-install`
   recognized the existing full-stack PantryRelay config. Only comments
   were removed by the round-trip; they were restored, with config values
   and package lock unchanged.
2. The installed skill's access-control and migration references led to
   a reproducible least-privilege improvement: three insertable tables
   previously accepted client-owned primary keys and system chronology.
   The actual CLI `aws amplifygen3 local migration create --description
   "restrict system generated insert columns"` generated the new
   `20261225000201_restrict_system_generated_insert_columns.sql`.
   The new migration preserves the previous four files and existing RLS,
   and narrows inserts to intended business fields. The same frozen local
   PostgreSQL test improved from 9/15 to 15/15, and all previous 40 checks
   passed (see [validation](TOOLKIT_VALIDATION.md)).
3. The installed skill's Next.js adapter reference identified the exact
   configured deployment build command. Running that adapter locally without
   a cached font fetch reproduced a build failure. Unmodified, licensed
   self-hosted Geist assets removed the external font fetch; the real official
   adapter now finishes, validates and packages an Amplify deployment manifest
   and static/compute bundles. The local product browser tests also pass.

[Observed terminal transcript](toolkit-evidence/terminal-transcript.txt) is
assembled from real command output with private paths redacted (not a
fabricated terminal screenshot). [Installed skill reference checksums](toolkit-evidence/skill-sha256.txt)
and [sanitized local adapter manifest summary](toolkit-evidence/adapter-summary.json)
support reproduction. A genuine screenshot of the install can also be
captured on the authorized deployment machine; do not fabricate one.

**Boundary:** installation and project use are now independently verified
locally. Neither local Docker/Finch nor an authorized AWS account was
available. CLI migration-list and database-lint attempts reported no local
stack and no Docker; the separate PostgreSQL checks simulate roles, not
Amplify Auth or its HTTP gateway. The actual free-tier deployment, live
public URL, billing status, formal narrated video and submission have
not occurred. The historical Cursor notes above remain unverified.
