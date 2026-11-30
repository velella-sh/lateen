/**
 * The SVG marks the build-time charts share: axis and grid lines, bars, tick and value text, category
 * labels with their whole-label title, and the labelled `<svg>` frame. Each chart keeps its own
 * semantics — what it plots and where — while the marks that must stay consistent are built once.
 * Attribute order here is the order the charts have always rendered, so the bytes stay stable.
 */
import { h } from "preact";
import type { ComponentChildren } from "preact";
import { zoomable } from "../../src/zoom.ts";

/** A straight mark: an axis line or one grid line per tick. */
export function lineMark(className: string, x1: number, x2: number, y1: number, y2: number) {
  return h("line", { class: className, x1, x2, y1, y2 });
}

/** A bar or a segment: its top-left corner and its size. */
export function barMark(className: string, x: number, y: number, width: number, height: number) {
  return h("rect", { class: className, x, y, width, height });
}

/** A text mark at a point, anchored to start, middle, or end; an unset anchor or dir is left off. */
export function textMark(
  className: string,
  x: number,
  y: number,
  anchor: string | undefined,
  content: string,
  dir?: "ltr",
) {
  return h("text", { class: className, x, y, "text-anchor": anchor, dir }, content);
}

/** A label cut for the plot, with the whole label in a `<title>` when the cut removed anything. */
export function labelMark(
  className: string,
  x: number,
  y: number,
  anchor: string | undefined,
  label: string,
  short: string,
  dir?: "ltr",
) {
  return h(
    "text",
    { class: className, x, y, "text-anchor": anchor, dir },
    short === label ? null : h("title", null, label),
    short,
  );
}

/** A link around the marks of one row, so a bar and its label are one focus stop with the row's name. */
export function linkMark(className: string, href: string, label: string, marks: readonly ComponentChildren[]) {
  return h("a", { class: className, href, "aria-label": label }, ...marks);
}

/** A reference line across the plot with its name written at the end, in the order the lines were given. */
export function referenceMarks(
  classes: { readonly line: string; readonly variants: readonly [string, string]; readonly label: string },
  line: { readonly x1: number; readonly x2: number; readonly y1: number; readonly y2: number },
  text: { readonly x: number; readonly y: number; readonly anchor: string | undefined; readonly content: string },
  index: number,
) {
  return [
    h("line", { class: `${classes.line} ${classes.variants[index % 2]}`, ...line }),
    h("text", { class: classes.label, x: text.x, y: text.y, "text-anchor": text.anchor }, text.content),
  ];
}

/**
 * Eight hatch patterns, one per categorical series, and the custom properties that point each series at
 * its own. Print and forced colours paint a series with its pattern instead of its colour, so two
 * series stay apart on paper. The ids carry the chart's id, so two charts never share one.
 */
export function patternDefs(prefix: string) {
  const strokes = { stroke: "currentColor", "stroke-width": 1.5 } as const;
  const tile = (n: number, children: readonly ComponentChildren[]) =>
    h("pattern", { id: `${prefix}-pattern-${n}`, width: 6, height: 6, patternUnits: "userSpaceOnUse" }, ...children);
  const rect = h("rect", { width: 6, height: 6, fill: "none" });
  return h(
    "defs",
    null,
    tile(1, [h("rect", { width: 6, height: 6, fill: "currentColor" })]),
    tile(2, [rect, h("path", { d: "M0 6L6 0", ...strokes })]),
    tile(3, [rect, h("circle", { cx: 3, cy: 3, r: 1, fill: "currentColor" })]),
    tile(4, [rect, h("path", { d: "M0 6L6 0M0 0L6 6", ...strokes })]),
    tile(5, [rect, h("path", { d: "M3 0V6", ...strokes })]),
    tile(6, [rect, h("path", { d: "M0 3H6", ...strokes })]),
    tile(7, [rect, h("path", { d: "M0 0L6 6", ...strokes })]),
    tile(8, [rect, h("path", { d: "M3 0V6M0 3H6", ...strokes })]),
  );
}

/** The inline style that names each series' print fill: `--chart-print-fill-1` to `-8`. */
export function patternStyle(prefix: string): string {
  return Array.from({ length: 8 }, (_, i) => `--chart-print-fill-${i + 1}:url(#${prefix}-pattern-${i + 1})`).join(";");
}

/** The chart's `<svg>`: its size, its accessible name, and the marks in the order they draw. */
export function svgFrame(
  className: string,
  width: number,
  height: number,
  titleId: string,
  name: string,
  marks: readonly ComponentChildren[],
  style?: string,
) {
  return h(
    "svg",
    {
      class: className,
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-labelledby": titleId,
      preserveAspectRatio: "xMidYMid meet",
      style,
    },
    h("title", { id: titleId }, name),
    ...marks,
  );
}
/** Whether a mark is a `<defs>` block; the zoom panel reuses the inline drawing's, so its ids never repeat. */
function isDefs(mark: ComponentChildren): boolean {
  return typeof mark === "object" && mark !== null && (mark as { type?: unknown }).type === "defs";
}

/**
 * The chart's `<svg>`, or, when `zoom` carries a panel id, the same chart in a button that opens it larger
 * in a native popover. The panel holds a second drawing of the same marks whose title id has a `-zoom`
 * suffix, so no id repeats on the page.
 */
export function zoomableFrame(
  zoom: { readonly id: string; readonly lang: string } | undefined,
  className: string,
  width: number,
  height: number,
  titleId: string,
  name: string,
  marks: readonly ComponentChildren[],
  style?: string,
) {
  const inline = svgFrame(className, width, height, titleId, name, marks, style);
  if (zoom === undefined) return inline;
  return zoomable({
    id: zoom.id,
    lang: zoom.lang,
    alt: name,
    trigger: inline,
    content: svgFrame(`${className} figure-zoom-svg`, width, height, `${titleId}-zoom`, name, marks.filter((mark) => !isDefs(mark)), style),
  });
}
