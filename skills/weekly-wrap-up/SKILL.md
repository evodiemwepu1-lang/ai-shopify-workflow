---
name: weekly-wrap-up
description: >
  Compare the Shopify work log with GitHub pull requests and live or test
  URLs, and list mismatches. Use when the user asks for the weekly wrap-up,
  a work-log check, or to find rows whose ticket, pull request, status, or
  live URL do not agree.
---

# Weekly wrap-up

The work log is the list of what shipped. This skill checks that list against GitHub and against the URLs written in the log. It flags rows that do not match. It does not edit the store, and it does not change the log unless the user asks.

Run it once a week. If Claude Code is set up with a scheduled task, point that task at this skill and at the real work log path. The script below is the check itself, so a weekly cron of the same command is a valid stand-in.

## Find the files

- Kit root: the folder that contains `scripts/weekly-wrap-up/cli.js`.
- Work log: the CSV the user names. If they do not name one, ask. Do not pick a store URL yourself.
- The sample file `templates/work-log.csv` contains an example row (`TICKET-100`, `example.myshopify.com`). Do not treat that row as real work. If it is still in the file the user gave you, say so.

## Run the check

From the kit root, with a token that can read the repositories in the log (`GITHUB_TOKEN` or `GH_TOKEN`):

```bash
node scripts/weekly-wrap-up/cli.js \
  --log path/to/work-log.csv \
  --fetch \
  --out reports/weekly-wrap-up.md \
  --fail-on-mismatch
```

`--fetch` calls the GitHub API for each pull request URL and requests each test or live URL. The GitHub token is sent only to `api.github.com`, not to the store.

Exit code 0 means no mismatches. Exit code 1 means mismatches, or that the command itself failed. Read `reports/weekly-wrap-up.md` and the command output before you summarise.

If the user wants a dry run with saved responses instead of the network, they will pass `--pull-requests` and `--pages` fixture files. Without `--fetch` and without those files, missing evidence is a mismatch (`pull_request_not_checked`, `live_url_not_checked`). Do not describe that as a pass.

## How to read a mismatch

| Code | What to tell the user |
| --- | --- |
| `missing_ticket` | The row has no ticket id |
| `missing_pull_request` | This status needs a pull request URL |
| `missing_test_theme_url` | On test theme needs the preview URL |
| `missing_live_url` | Done needs the live URL |
| `missing_status` | The status cell is empty |
| `unknown_status` | The status is not one of the five names in `docs/process.md` |
| `duplicate_ticket` | The same ticket is on more than one row |
| `pull_request_url_unrecognised` | The link is not a `github.com/.../pull/N` URL |
| `pull_request_not_checked` | GitHub was not asked, or the call failed. Do not assume the pull request is fine |
| `pull_request_closed_unmerged` | The pull request was closed without a merge |
| `done_but_pull_request_not_merged` | The log says Done, and the pull request is still open |
| `status_lags_merged_pull_request` | The pull request is merged, and the status is still Backlog, In progress, or In review |
| `live_url_not_ok` / `test_theme_url_not_ok` | The URL did not return a success HTTP status |
| `live_url_not_checked` / `test_theme_url_not_checked` | The URL was not requested, or the request failed |
| `live_marker_missing` | The page loaded, and it does not contain the row's marker |
| `live_marker_not_checked` | The marker is set, and the page body was not available |

A success HTTP status does not prove the latest section is on the store. Say that when you summarise. When a row has a `live_marker`, that marker is the stronger check.

## After the report

For each mismatch, name the ticket, the code, and the smallest fix: fill a cell, correct a URL, merge or reopen the right pull request, or move the board status. Group duplicates together.

Do not delete rows to make the report clean. Do not mark a ticket Done inside this skill. Status changes belong to the ticket pickup skill, and only when the user wants the board updated.

If `PROJECT_NODE_ID` is set and the user also wants the board compared with the log, run `node scripts/days-in-status/cli.js` and point out tickets whose board status and log status disagree. Do not print the token.

## Privacy

The report repeats URLs from the log. Leave it in the place the user asked (the `reports/` path is gitignored in this kit). Do not copy client store URLs or real ticket ids into a public repository, the skill file, or a commit.
