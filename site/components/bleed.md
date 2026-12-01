---
title: Bleed
description: A block that uses the space beside the article column on wide screens.
layout: doc
permalink: /components/bleed/
---

A bleed lets a wide table, image or diagram grow past the article column into the gutters beside it. On narrow screens it stays in the column. It is the equivalent of Nextra's `Bleed`.

## Syntax

```markdown
:::bleed
| Name | A | B | C |
| --- | --- | --- | --- |
| row | 1 | 2 | 3 |
:::
```

## Options

| Name | Type | Default | What it does |
| --- | --- | --- | --- |
| `side` | `both`, `start` or `end` | `both` | Which side grows. `start` and `end` follow the reading direction, so they swap in a right-to-left page. |

## Example

:::bleed
| Column | One | Two | Three | Four | Five | Six | Seven |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A wide row | alpha | bravo | charlie | delta | echo | foxtrot | golf |
:::

## Notes

- The block stops at the gutter. It never covers the sidebar or the table of contents.
- Content wider than the space scrolls inside the block.
- In print the block returns to the column.
