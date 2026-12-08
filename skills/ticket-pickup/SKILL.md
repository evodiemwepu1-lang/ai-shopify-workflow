---
name: ticket-pickup
description: >
  Pick up a Shopify section ticket, write the section brief, and move the
  project status as the work moves. Use when the user asks to start a ticket,
  pick up a section, open the one pull request for that section, or update
  a board status to Backlog, In progress, In review, On test theme, or Done.
---

# Ticket pickup and status updates

Every section starts from the same brief, and the board status matches where the work actually is. One section, one branch, one pull request.

Paths below are from the root of this kit (the folder that contains `templates/section-brief.md`).

## Before you write code

1. Read the ticket the user points at. If there is no ticket id, ask for one. Use their tracker id as written. Do not invent one.
2. Copy `templates/section-brief.md` to a brief file the user chooses, usually `briefs/<ticket-id>.md` in the theme repo.
3. Fill the brief only with facts from the ticket, the design, and the user's answers. Leave a field blank and ask when you do not know. Do not add merchant copy, prices, or store URLs that are not in the ticket.
4. If this checkout is public, keep real tickets and store URLs out of it. Put the brief in the private theme repo.
5. Confirm the work is one Online Store 2.0 section. If the ticket asks for two sections, split it into two briefs and stop after the first unless the user wants both planned and neither built yet.

## Status names

Use these exact words, on the board and in the work log:

- Backlog
- In progress
- In review
- On test theme
- Done

## Move the status

When a step below finishes, update the project item to the status for that step. Tell the user the ticket id, the previous status, the new status, and the evidence (brief path, pull request URL, test theme URL, or live URL).

Look up ids with the GitHub CLI. Replace `OWNER` and `PROJECT_NUMBER`. Do not guess an option id.

```bash
gh project view PROJECT_NUMBER --owner OWNER --format json
gh project field-list PROJECT_NUMBER --owner OWNER --format json
gh project item-list PROJECT_NUMBER --owner OWNER --format json
```

`field-list` gives the Status field id and each option id. `item-list` gives the item id for this ticket.

```bash
gh project item-edit \
  --id ITEM_ID \
  --project-id PROJECT_NODE_ID \
  --field-id STATUS_FIELD_ID \
  --single-select-option-id OPTION_ID
```

If `gh` is not logged in, or the project is not available, say so and still write the status change the user should make. Do not pretend the board moved.

## The steps

### Start: In progress

- Branch from the theme's default branch: `section/<ticket-id>-short-name`.
- Build only the section in the brief: `sections/<name>.liquid`, its `{% schema %}` (settings, blocks, preset), and CSS or JavaScript that belongs to it.
- Settings hold merchant text and links. Scope CSS to the section. JavaScript must work if the section is on the page twice.
- A template JSON change or a locale line is allowed only so this section can render. Mention it in the pull request.

### Ready for review: In review

- Open one pull request using `templates/pull_request_template.md` (GitHub uses `.github/PULL_REQUEST_TEMPLATE.md` when the theme repo has that file).
- Title: `<ticket-id>: <section name>`.
- Fill the ticket, the section filename, and the test theme URL if you already have one.
- Do not add a second section to this pull request.

### On the unpublished theme: On test theme

- Walk `templates/test-theme-qa-checklist.md` in order. Write the result on the pull request, including any numbered check that failed.
- Put the preview URL in the pull request and in the brief.

### Shipped: Done

Done means the pull request is merged and the section is on the live theme. Both are required.

Append one row to the CSV work log. The header is:

```text
date,ticket,title,status,pull_request,test_theme_url,live_url,live_marker,notes
```

Quote any field that contains a comma, a quote, or a newline. Double a quote inside a quoted field. If the user also keeps `work-log.md`, add the same values there.

- `status` is `Done`.
- `pull_request` is the GitHub pull request URL.
- `live_url` is the live page.
- `live_marker` is optional. Use a section id or a heading that appears only when this section is present. Leave it blank rather than guessing.
- Mirror the row into the Markdown log when the user keeps one.

If the pull request is merged but the live page is not updated yet, the status stays **On test theme**. Do not call it Done early.

## What you do not do

- Do not change the live theme from this skill.
- Do not close or merge the pull request unless the user asks.
- Do not put access tokens, app secrets, or customer data in the brief, the code, or the log.
- Do not reuse example placeholders (`TICKET-000`, `TICKET-100`, `OWNER/THEME-REPO`, `example.myshopify.com`) as if they were real.
