---
title: Icon
description: An icon from the bundled Lucide set, inline in running text.
layout: doc
permalink: /components/icon/
---

An icon sits inside a sentence, drawn from the Lucide set that ships with the theme. There is no icon font and no request at runtime. It is the equivalent of Material for MkDocs' `:material-…:` icon shortcodes.

## Syntax

```markdown
Open the :icon{name=settings label="Settings"} menu, then press :icon{name=arrow-right}.
```

## Options

| Name | Type | Default | What it does |
| --- | --- | --- | --- |
| `name` | string | required | The icon's kebab-case name in Lucide, such as `arrow-right`. |
| `label` | string | none | What a screen reader says. Without it the icon is decorative and hidden from assistive technology. |

## Example

A labelled icon: :icon{name=settings label="Settings"}. A decorative one next to its text: :icon{name=check} Done.

A direction-bearing icon mirrors in a right-to-left page: :icon{name=arrow-right}.

An unknown name stays visible as an error, so the mistake is seen before it ships: :icon{name=not-an-icon}.

## Notes

- Only icons that mean "forward" or "back" mirror in right-to-left pages (arrows, chevrons, undo and redo). A check, a search glass or a play button keeps its shape.
- Use a `label` when the icon carries meaning on its own. When text beside it says the same thing, leave the label out.
- The icon takes the colour and size of the text around it.
