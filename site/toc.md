---
title: Page outline
description: Collapse the side table of contents to give the width back to the text, and choose which headings and levels the outline lists.
layout: doc
permalink: /toc/
toc:
  min: 2
  max: 4
---

The "On this page" outline sits beside the article on wide screens and in a closed disclosure on narrow ones. This page opens level 4 in its own outline, so you can try both parts below.

## Collapse the outline

On wide screens the **Page tools** menu has a **Hide outline** row. It folds the outline into a one-button rail, labelled **Show outline**, and gives the width to the text. The row is a native `<button>` with `aria-expanded`, so Enter and Space work, and the choice lasts for the browser session: the next page opens the way you left it. In right-to-left languages the rail sits on the left and the arrow points the other way.

A site that does not want the button turns it off:

```yaml
theme:
  options:
    toc:
      collapsible: false
```

`theme.options.toc.collapsible` defaults to `true`.

### Without JavaScript

The button is hidden until the page's script runs, so a reader without JavaScript sees an open outline and no control that would do nothing. The narrow-page disclosure is a native `<details>` and works the same way with or without scripts.

### In print

The outline and its button are hidden in print, as the outline always was.

## Choose the headings

The engine decides which headings the outline lists. The theme only draws the list, so the side outline and the narrow-page disclosure always hold the same headings. See the engine's [table of contents control](https://velella.sh/mizzen/toc/) for the full reference. Three controls matter here:

- `{.no-toc}` after a heading leaves that heading out of the outline.
- `toc: { min, max }` in `mizzen.yml` or a page's front matter sets the listed levels. This page sets `min: 2` and `max: 4`.
- `toc: false` turns the outline off for a page.

A site that sets none of these gets the usual outline of levels 2 and 3.

## A heading left out {.no-toc}

This heading is not in the outline, but it keeps its anchor: `#a-heading-left-out` still works.

## Deep outlines

When the outline lists level 4, it opens only the branch you are reading. Headings under the other sections stay folded until you reach them, or until you tab to their parent link. Without JavaScript every level is open.

### Reading position

The branch follows the section in view, the same one the outline marks with a filled rail. It does not animate, so the setting for reduced motion needs no special case.

#### Level 4 under reading position

A level 4 heading appears in the outline only while its section is open.

#### Another level 4 heading

A second level 4 heading to show the branch.

### Keyboard

Tabbing to a link in the open branch moves through it. Tabbing to a parent link also opens its children, so every entry stays reachable from the keyboard.
