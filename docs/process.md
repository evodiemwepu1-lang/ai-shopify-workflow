# The process

This is the path for one Shopify section, from the ticket to the live page. The same steps happen every time. Claude Code builds the section. You direct the work and you review it.

Use these status names on the project board and in the work log:

| Status | Meaning |
| --- | --- |
| Backlog | Accepted, not started |
| In progress | The section is being built |
| In review | A pull request is open |
| On test theme | The section is on an unpublished theme and QA is in progress |
| Done | Merged, and the live URL is in the work log |

## 1. Pick up the ticket

Run the ticket pickup skill (`skills/ticket-pickup/SKILL.md`).

The skill starts every piece of work from `templates/section-brief.md`. It writes the brief in your own words from the ticket. It does not invent requirements. It moves the board status to **In progress**.

If the brief is missing a design note or an acceptance check, stop and ask. That is cheaper than reviewing the wrong section.

## 2. Build one section

Claude Code adds one Online Store 2.0 section in Liquid, CSS, and JavaScript when the section needs it.

- The branch name looks like `section/TICKET-000-short-name`.
- Copy and images come from settings or blocks.
- The section is safe to add twice on a page.
- A template or locale change is allowed in the same branch only when the section cannot render without it.

## 3. Open one pull request

One section, one pull request. A small diff is easier to review and easier to revert.

Use the pull request template. GitHub picks up `.github/PULL_REQUEST_TEMPLATE.md`. The same text lives in `templates/pull_request_template.md` for theme repos where you want to copy it in.

Fill in the ticket, the section filename, and the test theme URL. Then move the board status to **In review**.

## 4. Review the code

Go through `templates/code-review-checklist.md` before merge. The author can tick it, and a second person ticks it again when you have a second person.

Review the diff against the brief. Theme Check, from `.github/workflows/theme-check.yml`, covers the mechanical Liquid and theme rules on the pull request. It does not replace reading the section.

## 5. Test on a theme that is not live

Merge is not go-live. Put the section on an unpublished test theme and walk `templates/test-theme-qa-checklist.md`. The checks are numbered so a result can say "check 4 failed" without a long description.

Move the board status to **On test theme** while that pass is happening. Keep the preview URL on the pull request.

## 6. Write the work log, then go live

When the section is merged and live, set the status to **Done** and add one row to the work log.

Every row carries:

- the ticket
- the pull request
- the live URL

The CSV (`templates/work-log.csv`) is the file the weekly script reads. `templates/work-log.md` is the same log for people. Keep them together. Delete the example row. It is fake.

Store the real log in a private repo if the tickets or store URLs should not be public. This kit's sample row uses `TICKET-100`, `OWNER/THEME-REPO`, and `example.myshopify.com` so nothing here points at a real store.

## 7. Check the log once a week

Run the weekly wrap-up skill (`skills/weekly-wrap-up/SKILL.md`), or run the script it wraps:

```bash
node scripts/weekly-wrap-up/cli.js \
  --log path/to/work-log.csv \
  --fetch \
  --fail-on-mismatch
```

The script compares the log with GitHub and with the URLs in the log. It flags a row when:

- a required link is missing
- a Done row's pull request is not merged
- a live or test URL does not return a success status
- a live marker is set and the page does not contain it
- the same ticket appears twice
- the status is not one of the five names above

A success status only means the URL responded. Open the page when a row looks wrong. The skill writes the mismatches down. It does not change the store.

## 8. Watch for stuck tickets every hour

The workflow in `.github/workflows/days-in-status.yml` runs every hour. It reads the project with the GitHub GraphQL API and reports how many whole days each item has been in its current status.

An item is marked stuck after 3 days, unless you change `STUCK_AFTER_DAYS`. Done items are left out of the table so the report stays about current work.

Setup, the token, and the project id are in [setup-github-action.md](setup-github-action.md).

## What you still do yourself

The skills and the checks keep the board, the log, and the pull requests aligned. You still decide that the section matches the design, and you still decide when it goes live.
