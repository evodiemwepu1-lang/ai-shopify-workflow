# AI Shopify workflow

A small kit for building Shopify Online Store 2.0 sections with Claude Code, one pull request at a time, with a paper trail you can check.

You direct the work. Claude Code writes the section. A brief, a review, a test theme, and a work log sit between the build and the live store. The files here are the generic version of that workflow: skills, templates, and two GitHub Actions. Sample tickets, board ids, and store URLs are placeholders. Nothing in this repository is a real client.

Evodie Mwepu uses this shape of process for AI-assisted Shopify work. This copy is the one other people can reuse. It is MIT licensed.

## Status names

Use the same words on the project board and in the work log.

| Status | Meaning |
| --- | --- |
| Backlog | Accepted, not started |
| In progress | The section is being built |
| In review | A pull request is open |
| On test theme | On an unpublished theme, QA in progress |
| Done | Merged, and the live URL is in the work log |

The short version of the path is in [docs/process.md](docs/process.md).

## What is in the box

| Path | What it is |
| --- | --- |
| `skills/ticket-pickup/SKILL.md` | Starts every ticket from the same brief, and moves the board status |
| `skills/weekly-wrap-up/SKILL.md` | Checks the work log against GitHub and the URLs in the log |
| `templates/section-brief.md` | The brief you fill in before any code |
| `templates/pull_request_template.md` | One section per pull request |
| `templates/code-review-checklist.md` | What to read before merge |
| `templates/test-theme-qa-checklist.md` | Numbered checks on a test theme |
| `templates/work-log.md` | The human copy of the log |
| `templates/work-log.csv` | The copy the weekly script reads |
| `.github/PULL_REQUEST_TEMPLATE.md` | The same pull request template, where GitHub looks for it |
| `.github/workflows/days-in-status.yml` | Hourly report of days in the current status |
| `.github/workflows/theme-check.yml` | Example Theme Check on a pull request |
| `.github/workflows/test.yml` | Runs the tests in this kit |
| `docs/setup-github-action.md` | Token, project id, and secrets for the hourly report |
| `scripts/` | The report and the wrap-up. Tests call these with fixture files |

Claude Code loads skills from `.claude/skills/`. This repo keeps the files in `skills/` and links that folder to `.claude/skills`, so a checkout of the kit finds them.

## Use it on a theme repo

1. Read [the process](docs/process.md) once.
2. Copy `templates/work-log.csv` to the private place you keep the real log. Delete the example row. It is labelled `EXAMPLE DATA`.
3. Copy `.github/PULL_REQUEST_TEMPLATE.md` and `.github/workflows/theme-check.yml` into the theme repo if they are not already there.
4. Follow [the Action setup](docs/setup-github-action.md) on the repository that should run the hourly report. You will create a token and store two secrets: `PROJECTS_READ_TOKEN` and `PROJECT_NODE_ID`.
5. In Claude Code, ask to pick up a ticket, or to run the weekly wrap-up. The skills tell the assistant which files to use.

Keep real ticket ids and live store URLs in a private log. Do not commit them back to a public copy of this kit.

## Run the scripts locally

The tests and the dry runs use fixture files. They do not call GitHub, and they do not call a store.

```bash
node --test
```

Days in status, from the example board in `tests/fixtures/project-items.json`:

```bash
GITHUB_TOKEN=example \
PROJECT_NODE_ID=PVT_example \
DAYS_IN_STATUS_FIXTURE=tests/fixtures/project-items.json \
NOW=2026-12-08T12:00:00.000Z \
node scripts/days-in-status/cli.js
```

Weekly wrap-up, from the example log:

```bash
node scripts/weekly-wrap-up/cli.js \
  --log tests/fixtures/work-log.csv \
  --pull-requests tests/fixtures/pull-requests.json \
  --pages tests/fixtures/pages.json \
  --fail-on-mismatch
```

That example log is supposed to fail. It is a labelled set of bad rows, so you can see what a mismatch looks like. A clean log exits 0.

To check a real log, omit the fixture flags and add `--fetch`. `GITHUB_TOKEN` needs to be able to read the pull requests. Setup for the hourly job is separate, and it is all in [docs/setup-github-action.md](docs/setup-github-action.md).

## Placeholders

| You will see | Replace it with |
| --- | --- |
| `TICKET-000`, `TICKET-100` | The id from your tracker |
| `OWNER/THEME-REPO` | The theme repository |
| `PVT_example` | The project node id, stored as a secret |
| `example.myshopify.com` | The test theme or the live page, in your private log |
| `PROJECT_NUMBER` | The project number from GitHub |

## License

[MIT](LICENSE). Copyright 2026 Evodie Mwepu.
