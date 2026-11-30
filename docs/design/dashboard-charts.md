# Dashboard charts

What a data dashboard needs from Lateen's charts and tables, and where each need is met. Made-up numbers only;
no project names. The limits in [Charts](charts.md) still hold.

## Needs and where they land

| Need | Where |
| --- | --- |
| Two or more measures side by side per category (for example precision and recall) | `bar-chart` with `value="a,b"`: grouped bars, up to 24 categories and 8 series, with a legend. |
| A value written as a percentage, not `0.875` | `format="percent"` (or `ratio` for two decimals) on `bar-chart`, `stacked-bar`, `line-chart`. Digits follow the page language. |
| A scale that does not move with the data, such as 0 to 1 | `domain="0,1"` on `bar-chart` and `line-chart`. A value past an end stops at the edge. |
| A floor or a target to read bars against | `reference="Floor=0.8,Target=0.9"`: up to four labelled lines, told apart by dash pattern, repeated in the table description. |
| A bar that opens the row behind it | `href="field"` on `bar-chart`; `anchor="prefix-"` on `record-table` gives each row an id (`prefix-<record id>`). The row is highlighted with `:target`. |
| An honest "no number" | `missing="Not measured"` on a chart or `record-table`; a gap is drawn as the words, never as zero. |
| A stacked table cell that reads apart from its value | `record-table` labels end with `: ` in the markup, so "Title: Alpha" reads right with no stylesheet. |

## Rules

- Everything is decided at build time. No script, no sorting, no calculation on the reader's device.
- A link must be a fragment, a path, or `http`, `https` or `mailto`; anything else is dropped.
- Series use `chart-cat-1` to `chart-cat-8` (3:1 on canvas and surface) and, in print and forced colours, the
  matching hatch pattern, so a grouped chart reads in grayscale.
- Right-to-left: bars grow from the right, labels keep their direction, the table keeps its order.

## Fixture

`site/components/charts.md` shows one chart of each kind. The dashboard fixture there draws precision and recall
for four made-up groups from `site/_data/charts.json` with grouped bars, a 0 to 1 domain, percent values, floor
and target lines, links from each bar to its row, and a `record-table` with `missing="Not measured"`.
