# Work log

One row per section. The CSV file is the one the weekly wrap-up reads. Keep this Markdown copy for people, and keep the same values in `work-log.csv`.

Delete the example row before you add real work. Ticket ids, pull request links, and store URLs in the example are placeholders.

| Date | Ticket | Title | Status | Pull request | Test theme URL | Live URL | Live marker | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-01-15 | TICKET-100 | Example announcement bar | Done | https://github.com/OWNER/THEME-REPO/pull/100 | https://example.myshopify.com/?preview_theme_id=000 | https://example.myshopify.com/pages/example | example-announcement | EXAMPLE DATA - replace this row |

Status is one of: Backlog, In progress, In review, On test theme, Done.

A Done row needs the ticket, the pull request, and the live URL. `live_marker` is optional. When you set it, the weekly check looks for that exact text in the live page (a section id or a heading that belongs to this section).

The test theme URL is required while the status is On test theme.
