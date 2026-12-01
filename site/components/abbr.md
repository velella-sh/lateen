---
title: Abbreviation
description: An abbreviation with its explanation, for keyboard, touch, no JavaScript and print.
layout: doc
permalink: /components/abbr/
---

An abbreviation shows its expansion where the reader needs it. It is the equivalent of Material for MkDocs' abbreviations, and of the `<abbr>` element in Nextra.

## Syntax

```markdown
Call the :abbr[API]{title="Application programming interface"} from a script.
```

## Options

| Name | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | string | required | The explanation. Without it the page shows an error beside the abbreviation. |

## Example

Call the :abbr[API]{title="Application programming interface"} from a script. The :abbr[API]{title="Application programming interface"} appears again here, and print shows its expansion only after the first use.

## How it reads

- **Keyboard and touch:** the abbreviation is a button that opens the explanation in a native popover.
- **Without JavaScript or popover support:** the `<abbr>` carries the explanation in its `title`.
- **In print:** the explanation appears in brackets after the first use on the page.

## Notes

- If the site's [glossary](/components/glossary/) has the same word, the popover links to its entry. Do not repeat a definition the glossary already holds.
