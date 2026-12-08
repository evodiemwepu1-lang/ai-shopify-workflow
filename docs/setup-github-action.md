# Set up the days-in-status Action

The workflow `.github/workflows/days-in-status.yml` reports how long each item on a GitHub Project has been in its current status. It runs every hour, at minute 0, and you can run it by hand with **Run workflow**.

It uses the GitHub GraphQL API. It reads the single-select field you name (default `Status`) and that value's `updatedAt`. Whole UTC days are `updatedAt` subtracted from the time of the run. A status that changed 23 hours ago counts as 0 days.

The report is the job summary on the Actions run. Stuck items also raise a warning annotation. The workflow does not edit the board.

## 1. Use a Project with a Status field

Create a GitHub Project (the current projects, not a classic project board). Add a single-select field named `Status`, or pick another name and set `STATUS_FIELD_NAME` later.

Use the same options as the rest of this kit:

- Backlog
- In progress
- In review
- On test theme
- Done

## 2. Create a token that can read the project

The workflow's built-in `GITHUB_TOKEN` can read the repository. It cannot read a Project owned by your user or organisation. Create a separate token and store it as a secret.

Classic personal access token:

- Scope: `project` (read-only is enough if the token type offers it; classic uses the `project` scope)
- If the issues or pull requests on the board are in a private repository, also grant `repo`, or the titles will be missing

Fine-grained personal access token:

- Resource owner: the user or organisation that owns the project
- Project permission: **Projects**, Read-only
- If titles live in private repositories, grant **Issues** and **Pull requests**, Read-only, on those repositories

Copy the token once. You will not see it again.

## 3. Find the project node id

The node id looks like `PVT_...`. The value below is the command, with placeholders. Replace `OWNER` and the project number. Do not commit the real id in a public repository. Store it as a secret.

```bash
gh project view PROJECT_NUMBER --owner OWNER --format json
```

The `id` field in that JSON is `PROJECT_NODE_ID`.

You can also ask GraphQL. For a user-owned project:

```bash
gh api graphql -f query='query { user(login: "OWNER") { projectV2(number: 1) { id title } } }'
```

For an organisation-owned project, use `organization(login: "OWNER")` instead of `user`.

## 4. Add the repository secrets

In the repository that will run the workflow: **Settings → Secrets and variables → Actions → Secrets**.

| Secret | Value |
| --- | --- |
| `PROJECTS_READ_TOKEN` | The token from step 2 |
| `PROJECT_NODE_ID` | The `PVT_...` id from step 3 |

The workflow copies `PROJECTS_READ_TOKEN` into `GITHUB_TOKEN` for that one step. That shadows the default token on purpose, so the GraphQL call can read the project.

## 5. Optional variables

**Settings → Secrets and variables → Actions → Variables.**

| Variable | Default | Purpose |
| --- | --- | --- |
| `STATUS_FIELD_NAME` | `Status` | Single-select field to measure |
| `STUCK_AFTER_DAYS` | `3` | Whole days before an item is called stuck |
| `IGNORE_STATUSES` | `Done` | Comma-separated statuses left out of the table. Set `none` to list every status |
| `FAIL_WHEN_STUCK` | `false` | Set `true` to fail the job when something is stuck |
| `GITHUB_GRAPHQL_URL` | `https://api.github.com/graphql` | Change this on GitHub Enterprise Server |

Empty variables keep the defaults. The hourly job still writes the summary when it succeeds. With `FAIL_WHEN_STUCK` left false, stuck work is a warning, not a red build. Turn the failure on when you want the Actions list itself to go red.

## 6. Put the workflow on the default branch

Scheduled workflows run from the default branch. Merge `.github/workflows/days-in-status.yml` before you expect the hourly run.

Run it once by hand to confirm the token and the project id. A wrong id or a token without project access fails the step with the GitHub error, which is what you want.

## 7. Read the report

Open the run, then the job summary. You will see:

- **Stuck** — items at or past `STUCK_AFTER_DAYS`
- **Current work** — every item that was not ignored
- **No status** — items with an empty status field, so they have no day count

Archived items are skipped. The script stops after 40 pages of 50 items and says so, which is a guard against a loop rather than a limit you should hit.

## Try it without a token

From a checkout of this kit, the fixture path checks the report code and does not call GitHub:

```bash
GITHUB_TOKEN=example \
PROJECT_NODE_ID=PVT_example \
DAYS_IN_STATUS_FIXTURE=tests/fixtures/project-items.json \
NOW=2026-12-08T12:00:00.000Z \
node scripts/days-in-status/cli.js
```

`DAYS_IN_STATUS_FIXTURE` is for tests and local dry runs. Leave it unset in the workflow so the job reads the live project.
