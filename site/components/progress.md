---
title: Progress
description: How far something has got, as a number, text and a bar, from a value, from data, or in several segments.
layout: doc
permalink: /components/progress/
---

A progress meter says how far something has got. The number is text: "6 of 10 (60%)" sits above the bar, so a reader with a screen reader, a printed page, or no CSS gets the same figure the bar draws. The bar is a native `<progress>` element, so it works without JavaScript and keeps its meaning for assistive technology.

The theme calculates nothing beyond the share a value takes of its total, and it never reads the clock. The numbers come from the directive or from your data.

## Syntax

A single value and its total. `max` defaults to 100:

```markdown
::progress{value=6 max=10 label="Pages moved"}
```

One meter for each record of a collection, where `value`, `max`, and `label` name the fields that hold the numbers and the name:

```markdown
::progress{from=migrations value=done max=total label=name}
```

One bar of several parts, such as done, in review, and remaining. Each part has a label, a number, and a status that gives it a tone:

```markdown
::progress{segments='[{"label":"Done","value":6,"status":"shipped"},{"label":"In review","value":2,"status":"pending"}]' max=10 label="Release checklist"}
```

Or count the records of a collection by one field, and draw the counts as parts:

```markdown
::progress{from=tasks group=status label="Open tasks"}
```

## Options

| Name | Type | Default | What it does |
| --- | --- | --- | --- |
| `value` | string | none | The amount done, as a number. With `from`, the name of the field that holds it (default `value`). |
| `max` | string | `100` | The total, as a number. With `from`, the name of the field that holds it (default `max`). With `segments` or `group`, the total the parts are shares of. |
| `label` | string | none | The visible name of the meter. With `from`, the name of the field that holds each record's name (default `label`). |
| `from` | string | none | The collection to read: one meter per record, or one segmented meter with `group`. |
| `segments` | string | none | A JSON array of parts, each with `label`, `value`, and `status`. |
| `group` | string | none | With `from`, the field to count the records by. Each distinct value becomes a part. |

## Example

::progress{value=6 max=10 label="Pages moved to the new layout"}

::progress{segments='[{"label":"Done","value":6,"status":"shipped"},{"label":"In review","value":2,"status":"pending"}]' max=10 label="Release checklist"}

The second meter has two parts and a total of 10, so the component adds the last part itself: the 2 that no part covers is listed as "Remaining" and drawn as an empty segment.

## Reading it without the bar

A segmented bar is decoration, marked `aria-hidden`. Under it, a list gives every part with its number and its share, so the same information is in text. The parts differ by fill pattern (solid, hatched, dotted, empty) as well as by tone, so they stay apart in forced colours and on a black and white printout.

## Notes

- A value above the total fills the bar and the figure shows the real number, so "12 of 10" is never hidden.
- Parts that add up to more than the total show a visible message instead of a bar. A value that is not a number does too.
- A burndown chart is the [line chart](/components/charts/) with a reference line. It does not use this component.
- In a right-to-left page the bar fills from the right.
