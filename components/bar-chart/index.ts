import { publicFieldsOf } from "../../src/public-fields.ts";
import { h } from "preact";
import type { ComponentChildren } from "preact";
import type { ComponentProps } from "@velella/mizzen/contracts";
import chartData from "../chart-data/index.ts";
import {
  clampTo,
  fixedDomainOf,
  formatOf,
  formatValue,
  referencesOf,
  safeHref,
  type FixedDomain,
  type Reference,
} from "../chart-data/format.ts";
import {
  fieldOf,
  idBaseOf,
  isJson,
  labelDir,
  labelOf,
  lookup,
  MAX_SERIES,
  numericValue,
  seriesColour,
  shortenLabel as shorten,
  slugOf,
  text,
  type Json,
} from "../chart-data/input.ts";
import { extentOf, ticksOf, xScaleOf, yScaleOf } from "../chart-data/scale.ts";
import { instanceId } from "../../src/page-ids.ts";
import {
  barMark,
  labelMark,
  lineMark,
  linkMark,
  patternDefs,
  patternStyle,
  referenceMarks,
  textMark,
  zoomableFrame,
} from "../chart-data/svg.ts";

/** The shared input validation every chart reads through; re-exported for the bar chart's callers. */
export { labelDir, lookup, numericValue } from "../chart-data/input.ts";

/** The shared tick calculation; re-exported for the bar chart's callers. */
export { ticksOf } from "../chart-data/scale.ts";

/** The Markdown directive this component handles: `::bar-chart{from="sales"}`. */
export const directive = "bar-chart";

/** The directive's options; the docs page and its test read this list. */
export const OPTIONS = [
  "from",
  "category",
  "value",
  "direction",
  "format",
  "domain",
  "reference",
  "href",
  "missing",
  "title",
  "id",
] as const;

/** Class on the `<figure>`. `style.css` styles it. */
export const CLASS = "bar-chart";

/** Class on the chart's title. */
export const TITLE_CLASS = "bar-chart-title";

/** Class on the `<svg>`. */
export const SVG_CLASS = "bar-chart-svg";

/** Class on a bar. Its fill comes from the chart colour tokens, never from status or state. */
export const BAR_CLASS = "bar-chart-bar";

/** Class on the axis line. */
export const AXIS_CLASS = "bar-chart-axis";

/** Class on a grid line, one per tick. */
export const GRID_CLASS = "bar-chart-grid";

/** Class on a tick label. */
export const TICK_CLASS = "bar-chart-tick";

/** Class on a category label. */
export const LABEL_CLASS = "bar-chart-label";

/** Class on the value written at the end of a bar. */
export const VALUE_CLASS = "bar-chart-value";

/** Class on the gap and the table cell that stand for a row with no value. */
export const NO_VALUE_CLASS = "bar-chart-no-value";

/** Class on the visible note shown when the source is absent or empty. */
export const MISSING_CLASS = "bar-chart-missing";

/** Class on a reference line; `-1` or `-2` is appended so neighbouring lines differ by dash and not only by position. */
export const REFERENCE_CLASS = "bar-chart-reference";

/** The two dash variants a reference line alternates between, and the class of its label. */
export const REFERENCE_CLASSES = {
  line: REFERENCE_CLASS,
  variants: ["bar-chart-reference-1", "bar-chart-reference-2"],
  label: "bar-chart-reference-label",
} as const;

/** One class per series colour, so a stylesheet rule and a source file name the same class. */
export const SERIES_CLASSES = [
  "bar-chart-series-1",
  "bar-chart-series-2",
  "bar-chart-series-3",
  "bar-chart-series-4",
  "bar-chart-series-5",
  "bar-chart-series-6",
  "bar-chart-series-7",
  "bar-chart-series-8",
] as const;

/** Class on the link that wraps one row's label, bars and values. */
export const LINK_CLASS = "bar-chart-link";

/** Class on the legend of a grouped chart, and on its swatches. */
export const LEGEND_CLASS = "bar-chart-legend";
export const SWATCH_CLASS = "bar-chart-swatch";

/** Class on the note shown when a grouped chart has more categories or series than it draws. */
export const LIMIT_CLASS = "bar-chart-limit";

/** The most categories a grouped chart draws, and the most series: the limits in `docs/design/charts.md`. */
export const MAX_CATEGORIES = 24;
export { MAX_SERIES };

/** The name of the legend list. */
export const LEGEND_TEXT = "Legend";

/** The directions a chart can draw: bars run along the inline axis, or along the block axis. */
export const DIRECTIONS = ["horizontal", "vertical"] as const;
export type Direction = (typeof DIRECTIONS)[number];

export type BarChartProps = {
  /** Collection name, or path in `_data` (dots or slashes), that holds the rows. */
  readonly from?: string;
  /** Field holding the category label; defaults to `id`. Nested fields use dots. */
  readonly category?: string;
  /** Field holding the number; defaults to `value`. Several fields, comma-separated, draw grouped bars. */
  readonly value?: string;
  /** `horizontal` (the default) or `vertical`. */
  readonly direction?: string;
  /** `number` (default), `percent` (a ratio from 0 to 1 written as a percentage) or `ratio` (two decimals). */
  readonly format?: string;
  /** A fixed value axis, `0,1`; the range of the data when absent. */
  readonly domain?: string;
  /** Reference lines, `Floor=0.8,Target=0.9`. */
  readonly reference?: string;
  /** Field holding where a bar and its row link to. */
  readonly href?: string;
  /** What a row with no value says, "Not measured" on a dashboard; "No value" when absent. */
  readonly missing?: string;
  /** Title: the chart's accessible name and its caption. */
  readonly title?: string;
  /** Id of the figure; give one when two charts read the same source. */
  readonly id?: string;
  /** `true` opens the chart larger in a panel when it is selected. */
  readonly zoom?: string;
};

/** What the chart says when it has no source to read. */
export const NO_SOURCE_TEXT = "This chart has no source.";

/** The note in the chart and in the table for a row with no value. */
export const NO_VALUE_TEXT = "No value";

/** The name a chart without a title takes. */
export const DEFAULT_TITLE = "Bar chart";

/** Category and value headings of the table under the chart. */
export const CATEGORY_HEADING = "Category";
export const VALUE_HEADING = "Value";

/** The longest category label drawn in the SVG; the table always shows the whole label. */
export const MAX_LABEL_LENGTH = 28;

/** The longest category label drawn under a vertical bar. */
export const MAX_VERTICAL_LABEL_LENGTH = 12;

/** One row of the chart: its identity, its full label, its values and where it links. */
export interface BarRow {
  readonly id: string;
  readonly label: string;
  /** The first series' value, or undefined; `values` holds every series for a grouped chart. */
  readonly value: number | undefined;
  readonly values: readonly (number | undefined)[];
  readonly href?: string;
}

/** The fields a `value` option names: one, or several separated by commas for grouped bars. */
export function valueFieldsOf(raw: string): string[] {
  const fields = raw
    .split(",")
    .map((field) => field.trim())
    .filter((field) => field !== "");
  return fields.length === 0 ? ["value"] : fields;
}

/** The name a series goes by in the legend and the table: the last part of its field path. */
export function seriesName(field: string): string {
  return field.split(".").filter((part) => part !== "").at(-1) ?? field;
}

function rowOf(id: string, fields: Json, category: string, value: string, hrefField: string): BarRow {
  const values = valueFieldsOf(value).map((field) => numericValue(fieldOf(fields, field)));
  const href = hrefField === "" ? undefined : safeHref(fieldOf(fields, hrefField));
  return {
    id,
    label: labelOf(fieldOf(fields, category), id),
    value: values[0],
    values,
    ...(href === undefined ? {} : { href }),
  };
}

/**
 * The rows a chart reads: a collection's records, or a list or keyed object in `_data`. Every row keeps
 * its record's id and its whole label. `undefined` means the source names neither, which the chart
 * reports instead of drawing an empty frame.
 */
export function rowsOf(
  site: ComponentProps<BarChartProps>["site"],
  from: string,
  category: string,
  value: string,
  hrefField = "",
): BarRow[] | undefined {
  const collections = site.collections ?? {};
  const collection = Object.hasOwn(collections, from) ? collections[from] : undefined;
  if (collection !== undefined) {
    return collection.records.map((record) =>
      rowOf(record.id, { ...publicFieldsOf(site, from, record.fields), id: record.id }, category, value, hrefField),
    );
  }
  const found = lookup(site.data, from);
  if (Array.isArray(found)) {
    return found.flatMap((entry, index) =>
      isJson(entry) ? [rowOf(String(entry.id ?? index + 1), entry, category, value, hrefField)] : [],
    );
  }
  if (isJson(found)) {
    return Object.entries(found).flatMap(([id, entry]) =>
      isJson(entry) ? [rowOf(id, { ...entry, id }, category, value, hrefField)] : [],
    );
  }
  return undefined;
}

/** A label cut to `max` characters, with an ellipsis; the table under the chart keeps the whole label. */
export function shortenLabel(label: string, max = MAX_LABEL_LENGTH): string {
  return shorten(label, max);
}

/** The direction the directive asked for; an unknown value falls back to horizontal. */
export function directionOf(raw: unknown): Direction {
  return typeof raw === "string" && (DIRECTIONS as readonly string[]).includes(raw.trim().toLowerCase())
    ? (raw.trim().toLowerCase() as Direction)
    : "horizontal";
}

/** The id prefix of the chart: the `id` prop, or its source path. */
export function idBase(raw: unknown, from: string): string {
  return idBaseOf(raw, from, "bar-chart");
}

/** The id of a row in the chart's own table, which a bar's link or a link elsewhere can land on. */
export function rowAnchor(base: string, id: string): string {
  const slug = slugOf(id);
  return slug === "" ? `${base}-row` : `${base}-row-${slug}`;
}

/** Everything a drawing needs besides the rows: how values read, what the axis is, what stands for a gap. */
interface Look {
  readonly lang: string;
  readonly rtl: boolean;
  readonly write: (value: number) => string;
  readonly missing: string;
  readonly series: number;
  readonly references: readonly Reference[];
  readonly domain: FixedDomain | undefined;
}

/** The class of series `index`, from the eight colours in order. */
export function seriesClassOf(index: number): string {
  return SERIES_CLASSES[seriesColour(index) - 1] ?? SERIES_CLASSES[0];
}

/** The mark class of one bar: a grouped chart tells its series apart, a single one keeps the plain class. */
function barClass(look: Look, series: number): string {
  return look.series > 1 ? `${BAR_CLASS} ${seriesClassOf(series)}` : BAR_CLASS;
}

/** One row's marks, wrapped in a link when the row has one; the link's name is the row's whole label. */
function rowMarks(row: BarRow, marks: readonly ComponentChildren[]) {
  return row.href === undefined ? marks : [linkMark(LINK_CLASS, row.href, row.label, marks)];
}

/** The marks and size of a horizontal chart: labels at the inline start, bars along the inline axis. */
function horizontalChart(rows: readonly BarRow[], ticks: readonly number[], look: Look) {
  const { lang, rtl, write } = look;
  const width = 720;
  const barHeight = look.series > 1 ? 12 : 16;
  const gap = 2;
  const groupHeight = look.series * barHeight + (look.series - 1) * gap;
  const rowHeight = Math.max(28, groupHeight + 12);
  const valueGutter = 72;
  const labelGutter = 12 + 168 + 8;
  const plotX = rtl ? valueGutter : labelGutter;
  const plotWidth = width - labelGutter - valueGutter;
  const lines = Math.min(2, look.references.length);
  const plotTop = 12 + (lines === 0 ? 0 : lines * 14 + 2);
  const plotBottom = plotTop + rows.length * rowHeight;
  const height = plotBottom + 30;
  const low = look.domain?.low ?? ticks[0] ?? 0;
  const high = look.domain?.high ?? ticks[ticks.length - 1] ?? 1;
  // On a right-to-left page the axis starts at the right edge, so values grow toward the left.
  const scale = xScaleOf(low, high, plotX, plotWidth, rtl);
  const x = (value: number): number => scale(look.domain === undefined ? value : clampTo(look.domain, value));
  const zero = x(0);
  const marks: ComponentChildren[] = [];

  for (const tick of ticks) marks.push(lineMark(GRID_CLASS, x(tick), x(tick), plotTop, plotBottom));
  marks.push(lineMark(AXIS_CLASS, plotX, plotX + plotWidth, plotBottom, plotBottom));
  for (const tick of ticks) marks.push(textMark(TICK_CLASS, x(tick), plotBottom + 16, "middle", write(tick)));

  rows.forEach((row, index) => {
    const top = plotTop + index * rowHeight;
    const center = top + rowHeight / 2;
    const first = top + (rowHeight - groupHeight) / 2;
    const own: ComponentChildren[] = [];
    const short = shortenLabel(row.label);
    own.push(
      labelMark(
        LABEL_CLASS,
        rtl ? width - 12 : plotX - 8,
        center + 4,
        rtl ? "start" : "end",
        row.label,
        short,
        labelDir(row.label, rtl),
      ),
    );
    row.values.forEach((value, series) => {
      const barTop = first + series * (barHeight + gap);
      const middle = barTop + barHeight / 2 + 4;
      if (value === undefined) {
        own.push(textMark(NO_VALUE_CLASS, rtl ? plotX + plotWidth - 4 : plotX + 4, middle, rtl ? "end" : "start", look.missing));
        return;
      }
      const end = x(value);
      own.push(barMark(barClass(look, series), Math.min(zero, end), barTop, Math.abs(end - zero), barHeight));
      const side = (value >= 0 ? 1 : -1) * (rtl ? -1 : 1);
      // The value label sits beyond the bar's end, on whichever side the axis grows.
      own.push(textMark(VALUE_CLASS, end + side * 6, middle, side > 0 ? "start" : "end", write(value)));
    });
    marks.push(...rowMarks(row, own));
  });

  look.references.forEach((reference, index) => {
    const at = x(reference.value);
    marks.push(
      ...referenceMarks(
        REFERENCE_CLASSES,
        { x1: at, x2: at, y1: plotTop - 2, y2: plotBottom },
        { x: at, y: plotTop - 6 - (index % 2) * 14, anchor: "middle", content: `${reference.label} ${write(reference.value)}` },
        index,
      ),
    );
  });

  return { width, height, marks };
}

/** The marks and size of a vertical chart: categories along the axis, bars rising from zero. */
function verticalChart(rows: readonly BarRow[], ticks: readonly number[], look: Look) {
  const { rtl, write } = look;
  const width = 720;
  const gutter = look.references.length === 0 ? 16 : 104;
  const left = rtl ? gutter : 48;
  const right = rtl ? 48 : gutter;
  const plotTop = 16;
  const plotHeight = 200;
  const baseline = plotTop + plotHeight;
  const height = baseline + 36;
  const low = look.domain?.low ?? ticks[0] ?? 0;
  const high = look.domain?.high ?? ticks[ticks.length - 1] ?? 1;
  const slot = (width - left - right) / Math.max(1, rows.length);
  const inner = look.series * 2 > 0 ? (slot * 0.7) / look.series : slot * 0.6;
  const barWidth = Math.min(look.series > 1 ? 28 : 56, Math.max(8, look.series > 1 ? inner : slot * 0.6));
  const groupWidth = look.series * barWidth + (look.series - 1) * 2;
  const scale = yScaleOf(low, high, plotTop, plotHeight);
  const y = (value: number): number => scale(look.domain === undefined ? value : clampTo(look.domain, value));
  const zero = y(0);
  const marks: ComponentChildren[] = [];

  for (const tick of ticks) {
    marks.push(lineMark(GRID_CLASS, left, width - right, y(tick), y(tick)));
    marks.push(textMark(TICK_CLASS, rtl ? width - right + 8 : left - 8, y(tick) + 4, rtl ? "start" : "end", write(tick)));
  }
  marks.push(lineMark(AXIS_CLASS, left, width - right, baseline, baseline));

  rows.forEach((row, index) => {
    const center = left + (rtl ? rows.length - 1 - index : index) * slot + slot / 2;
    const own: ComponentChildren[] = [];
    const short = shortenLabel(row.label, MAX_VERTICAL_LABEL_LENGTH);
    own.push(labelMark(LABEL_CLASS, center, baseline + 18, "middle", row.label, short, labelDir(row.label, rtl)));
    row.values.forEach((value, series) => {
      const order = rtl ? look.series - 1 - series : series;
      const barX = center - groupWidth / 2 + order * (barWidth + 2);
      if (value === undefined) {
        // A gap says so once per bar when there is room, and always in the table.
        if (look.series === 1) own.push(textMark(NO_VALUE_CLASS, center, baseline - 6, "middle", look.missing));
        else own.push(textMark(NO_VALUE_CLASS, barX + barWidth / 2, baseline - 6, "middle", "–"));
        return;
      }
      const end = y(value);
      own.push(barMark(barClass(look, series), barX, Math.min(zero, end), barWidth, Math.abs(end - zero)));
      // The value is written when the bar is wide enough for its digits; the table always has it.
      const label = write(value);
      if (barWidth + 2 >= Array.from(label).length * 6.5) {
        own.push(textMark(VALUE_CLASS, barX + barWidth / 2, value >= 0 ? end - 6 : end + 14, "middle", label));
      }
    });
    marks.push(...rowMarks(row, own));
  });

  look.references.forEach((reference, index) => {
    const at = y(reference.value);
    marks.push(
      ...referenceMarks(
        REFERENCE_CLASSES,
        { x1: left, x2: width - right, y1: at, y2: at },
        {
          x: rtl ? left - 6 : width - right + 6,
          y: at + 4,
          anchor: rtl ? "end" : "start",
          content: `${reference.label} ${write(reference.value)}`,
        },
        index,
      ),
    );
  });

  return { width, height, marks };
}

/**
 * `::bar-chart{from="sales" category="name" value="total" direction="vertical" title="Sales"}` draws
 * one value per category from a collection or a list in `_data`, as fixed SVG written at build time:
 * no script, no fetch, and no computation on the reader's device. Bars grow from zero, the axis ticks
 * are chosen from the data range, and each value is written at its bar's end. A row with no value keeps
 * its place as a gap and says "No value" (or the `missing` text) in the table under the chart, which is
 * the text alternative and always shows the whole category label. Colours come from the chart tokens,
 * so light and dark follow the theme and no status or callout colour is borrowed.
 *
 * Dashboard options, all fixed at build time: several fields in `value` draw grouped bars side by side;
 * `format="percent"` and a fixed `domain="0,1"` write and scale a ratio; `reference="Floor=0.8"` draws a
 * labelled line; `href` links each row's bar and label; `missing` names a gap.
 */
export default function barChart({ props, site, page }: ComponentProps<BarChartProps>) {
  const from = text(props.from);
  if (from === "") return h("p", { class: MISSING_CLASS, role: "note" }, NO_SOURCE_TEXT);

  const category = text(props.category) || "id";
  const valueField = text(props.value) || "value";
  const fields = valueFieldsOf(valueField);
  const rows = rowsOf(site, from, category, valueField, text(props.href));
  if (rows === undefined || rows.length === 0) {
    return h("p", { class: MISSING_CLASS, role: "note" }, `${DEFAULT_TITLE}: no rows in "${from}".`);
  }
  if (fields.length > 1 && (fields.length > MAX_SERIES || rows.length > MAX_CATEGORIES)) {
    return h(
      "p",
      { class: LIMIT_CLASS, role: "note" },
      `${DEFAULT_TITLE}: a grouped chart draws at most ${MAX_CATEGORIES} categories and ${MAX_SERIES} series.`,
    );
  }

  const direction = directionOf(props.direction);
  const title = text(props.title);
  const name = title === "" ? `${DEFAULT_TITLE}: ${from}` : title;
  const base = idBase(props.id, from);
  const titleId = `${base}-title`;
  const lang = page.lang;
  const rtl = page.dir === "rtl";
  const format = formatOf(props.format);
  const write = (value: number): string => formatValue(format, lang, value);
  const missing = text(props.missing) || NO_VALUE_TEXT;
  const references = referencesOf(props.reference);
  const domain = fixedDomainOf(props.domain);
  const look: Look = { lang, rtl, write, missing, series: fields.length, references, domain };

  const values = [
    ...rows.flatMap((row) => row.values.flatMap((value) => (value === undefined ? [] : [value]))),
    ...references.map((reference) => reference.value),
  ];
  const extent = extentOf(values);
  const ticks =
    domain === undefined
      ? ticksOf(extent?.low ?? 0, extent?.high ?? 0)
      : ticksOf(domain.low, domain.high).filter((tick) => tick >= domain.low && tick <= domain.high);
  const chart =
    direction === "vertical" ? verticalChart(rows, ticks, look) : horizontalChart(rows, ticks, look);
  const grouped = fields.length > 1;
  const marks = grouped ? [patternDefs(base), ...chart.marks] : chart.marks;
  const names = fields.map(seriesName);
  const description =
    `Values of ${fields.join(", ")} by ${category}, ${rows.length} ${rows.length === 1 ? "row" : "rows"}.` +
    (references.length === 0
      ? ""
      : ` Reference lines: ${references.map((reference) => `${reference.label} ${write(reference.value)}`).join(", ")}.`);

  const zoom = props.zoom === "true" ? { id: instanceId(page, `${base}-zoom`), lang: page.lang } : undefined;

  return h(
    "figure",
    { class: `${CLASS} ${CLASS}-${direction}${grouped ? ` ${CLASS}-grouped` : ""}`, id: base, "data-bar-chart": from },
    title === "" ? null : h("figcaption", { class: TITLE_CLASS }, title),
    zoomableFrame(zoom, SVG_CLASS, chart.width, chart.height, titleId, name, marks, grouped ? patternStyle(base) : undefined),
    grouped
      ? h(
          "ul",
          { class: LEGEND_CLASS, "aria-label": LEGEND_TEXT },
          ...names.map((label, index) =>
            h(
              "li",
              { key: label },
              h("span", { class: `${SWATCH_CLASS} ${seriesClassOf(index)}`, "aria-hidden": "true" }),
              label,
            ),
          ),
        )
      : null,
    chartData({
      title: name,
      description,
      labelHeading: CATEGORY_HEADING,
      columns: grouped ? names : [VALUE_HEADING],
      rows: rows.map((row) => ({
        id: row.id,
        label: row.label,
        values: row.values,
        anchor: rowAnchor(base, row.id),
        ...(row.href === undefined ? {} : { href: row.href }),
      })),
      lang,
      id: base,
      format: write,
      noValueText: missing,
    }),
  );
}
