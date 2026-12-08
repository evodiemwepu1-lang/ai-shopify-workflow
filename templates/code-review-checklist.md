# Code review checklist

Use this on the pull request before merge. One section per pull request. Tick the box only after you have looked.

## Scope

- [ ] The pull request matches one section brief, and the title includes the ticket id
- [ ] The diff does not include a second section
- [ ] Template JSON or locale changes are only there so this section can render, and the description says so

## Section file

- [ ] The filename matches the brief (`sections/<name>.liquid`)
- [ ] The `{% schema %}` is valid JSON and includes a name, settings, and a preset
- [ ] Blocks match the brief. Each block has an id type, a name, and settings
- [ ] Every setting has a label, a type, and a default that looks acceptable with no extra content
- [ ] The preset can be added from the theme editor without filling required fields first

## Content and safety

- [ ] Copy, prices, and URLs are settings or blocks, not hardcoded merchant content
- [ ] No access tokens, app secrets, or customer data are in the diff
- [ ] Image alt text comes from a setting, or the alt is empty when the image is decorative

## Liquid, CSS, and JavaScript

- [ ] Liquid uses `section`, `block`, and `settings`. It does not call shop resources inside a loop of blocks
- [ ] CSS is scoped to this section (a section class or `{{ section.id }}`) and does not restyle the rest of the theme
- [ ] If there is JavaScript, it works when the section appears twice on a page, and it does not assume a global from another section
- [ ] Links and buttons have an accessible name

## Fit with the brief

- [ ] Desktop and mobile behaviour match the brief
- [ ] Empty optional content collapses instead of leaving a blank gap or a broken image
- [ ] Theme Check is clean for the files in this pull request

## Handoff

- [ ] The pull request description uses the template and includes the test theme URL
- [ ] The work log row has the ticket and the pull request link
