# Test-theme QA checklist

Run these checks on an unpublished test theme before anything goes live. Keep the preview URL. Number extra checks for this section under the last item, and do not renumber the shared list.

Record the result on the pull request. When a check fails, fix it or write down why it is accepted before go-live.

1. The section is on the template from the brief, in the agreed order.
2. At a wide window (about 1440px) the layout matches the brief.
3. At a tablet width (about 768px) the layout still matches the brief.
4. At a phone width (about 390px) the layout still matches the brief. Text stays inside the section. Nothing overlaps the header or the next section.
5. A second browser shows the same structure. Include Safari when you can.
6. In the theme editor, change each setting. The preview updates, and the default still looks acceptable if you reset it.
7. Add a block, reorder blocks, and remove a block. The section does not break, and the preset can be added again.
8. With no custom content, the preset is something you would let a merchant start from.
9. Clear an optional image. The section shows a normal placeholder, or hides the image, and does not show a broken image with misleading alt text.
10. Put a long heading and a long paragraph in the settings. The text wraps and stays inside the section.
11. Leave optional text empty. The empty bits collapse instead of leaving a large blank gap.
12. Every button and link goes to the destination in the brief, including an empty state when the link setting is blank.
13. Using the keyboard only, you can reach every link and button, and you can see which one is focused.
14. Text on coloured backgrounds is readable. If the brief specifies colours, use those.
15. The browser console shows no errors from this section while you load the page and use the controls.
16. Theme Check reports nothing new for the files in this pull request.
17. Spot-check other templates this change could touch: home, product, collection, and a content page. A layout fix needs a wider pass than a new unused section.
18. The preview URL is the unpublished test theme, and that URL is on the pull request.
19. The work log has the ticket and the pull request. Add the live URL only when the status becomes Done.

After the last check, set the board status to match where the work actually is: On test theme while these checks are in progress, Done only after merge and go-live.
