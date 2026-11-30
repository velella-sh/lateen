import { h } from "preact";
import type { ComponentChildren } from "preact";
import type { ComponentProps, SiteConfig } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { isEmpty } from "../../src/fields.ts";
import { isRecord, parseJson } from "../../src/guards.ts";
import { selectRecords } from "../../src/records.ts";
import { DEFAULT_TONE, type StatusTone } from "../status/index.ts";
import { resolveStatus } from "../status/values.ts";

/** The Markdown directive this component handles: `::progress{value=6 max=10 label="Pages moved"}`. */
export const directive = "progress";

/** Class on one progress meter: the label, the figure and the bar. */
export const METER_CLASS = "progress-meter";

/** Class on the line above the bar: the label and the figure as text. */
export const HEAD_CLASS = "progress-head";

/** Class on the native `<progress>` element of a simple meter. */
export const BAR_CLASS = "progress-bar";

/** Class on the decorative track of a segmented meter; its text equivalent is the legend. */
export const TRACK_CLASS = "progress-track";

/** Class on one segment in the track; the tone is appended: `progress-seg-positive`. */
export const SEGMENT_CLASS = "progress-seg";

/** Class on the list that gives every segment as text. */
export const LEGEND_CLASS = "progress-legend";

/** Class on the note shown instead of a meter. */
export const ERROR_CLASS = "progress-error";

/** Props from the directive or the page's front matter. */
export type ProgressProps = {
  /** The amount done, as a number; with `from`, the name of the field that holds it. */
  value?: string;
  /** The total, as a number; with `from`, the name of the field that holds it. Defaults to 100 for a number. */
  max?: string;
  /** The visible name of the meter; with `from`, the name of the field that holds each row's label. */
  label?: string;
  /** The collection to read: one meter per record, or one segmented meter with `group`. */
  from?: string;
  /** JSON array of `{label, value, status}` segments, drawn as one bar. */
  segments?: string;
  /** With `from`: count the records by this field and draw the counts as segments. */
  group?: string;
};

/** The option names the component reads, for the docs and their test. */
export const OPTIONS = [
  "value",
  "max",
  "label",
  "from",
  "segments",
  "group",
] as const satisfies readonly (keyof ProgressProps)[];

/** The fill of a segment, so segments differ by pattern as well as by tone: solid, hatched, dotted. */
export const PATTERNS = ["solid", "hatch", "dots"] as const;

/** One segment of a segmented meter. */
export type Segment = {
  readonly label: string;
  readonly value: number;
  readonly tone: StatusTone;
  /** Set on the segment the component adds for the part of the total no segment covers. */
  readonly rest?: boolean;
};

/** A positive number from a prop or a data field; undefined for anything else. */
export function numberOf(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string" || value.trim() === "") return undefined;
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** A share of the total as a whole-number percent, held between 0 and 100. */
export function percentOf(value: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((value / max) * 100)));
}

/** A number in the page language's digits. */
function digits(value: number, lang: string): string {
  return new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(value);
}

/** A percent as text in the page language's digits: `60%`. */
function percentText(percent: number, lang: string): string {
  return t(lang, "progress_percent", { percent: digits(percent, lang) });
}

/** A prop that may be absent or blank, as text. */
function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** A field name from the directive, or its default when absent or blank. */
function fieldName(value: unknown, fallback: string): string {
  const name = text(value);
  return name === "" ? fallback : name;
}

/** A visible message, in place of a meter that cannot be drawn. */
function error(lang: string, key: string, params?: Record<string, string>): ComponentChildren {
  return h("p", { class: ERROR_CLASS, role: "note" }, t(lang, key, params));
}

/** The tone of a status value, neutral when it has none or the site maps none. */
function toneOf(value: unknown, lang: string, config: SiteConfig | undefined): StatusTone {
  if (isEmpty(value)) return DEFAULT_TONE;
  return resolveStatus(String(value), lang, config).tone;
}

/** The figure beside the label: `6 of 10 (60%)`, all as text, so the number never depends on the bar. */
function figure(value: number, max: number, lang: string): ComponentChildren {
  return h(
    "span",
    { class: "progress-figure" },
    t(lang, "progress_of", { value: digits(value, lang), max: digits(max, lang) }),
    " ",
    h("span", { class: "progress-percent" }, `(${percentText(percentOf(value, max), lang)})`),
  );
}

/** One simple meter: the label and the figure as text, and a native `<progress>` under them. */
function simple(
  label: string,
  value: number,
  max: number,
  lang: string,
  url?: string,
): ComponentChildren {
  const name = label === "" ? t(lang, "progress_default_label") : label;
  const shown = Math.min(Math.max(value, 0), max);
  return h(
    "div",
    { class: METER_CLASS },
    h(
      "div",
      { class: HEAD_CLASS },
      label === ""
        ? null
        : h("span", { class: "progress-label" }, url === undefined ? label : h("a", { href: url }, label)),
      figure(value, max, lang),
    ),
    h(
      "progress",
      { class: BAR_CLASS, value: shown, max, "aria-label": name },
      percentText(percentOf(value, max), lang),
    ),
  );
}

/**
 * One segmented meter. The track is decoration (`aria-hidden`); the legend lists every segment with its
 * number and share as text. Segments differ by fill pattern as well as by tone, so no two read as the same
 * in print or forced colours. A part of the total that no segment covers becomes a last, empty segment.
 */
function segmented(
  label: string,
  parts: readonly Segment[],
  max: number,
  lang: string,
): ComponentChildren {
  const sum = parts.reduce((total, part) => total + part.value, 0);
  const all: Segment[] =
    sum < max
      ? [...parts, { label: t(lang, "progress_remaining"), value: max - sum, tone: DEFAULT_TONE, rest: true }]
      : [...parts];
  const name = label === "" ? t(lang, "progress_default_label") : label;
  const marks = all.map((part, index) => ({
    part,
    pattern: part.rest === true ? "empty" : (PATTERNS[index % PATTERNS.length] ?? "solid"),
  }));
  return h(
    "div",
    { class: `${METER_CLASS} progress-segmented`, role: "group", "aria-label": name },
    h(
      "div",
      { class: HEAD_CLASS },
      label === "" ? null : h("span", { class: "progress-label" }, label),
      h("span", { class: "progress-figure" }, t(lang, "progress_total", { total: digits(max, lang) })),
    ),
    h(
      "div",
      { class: TRACK_CLASS, "aria-hidden": "true" },
      marks.map(({ part, pattern }) =>
        part.value <= 0
          ? null
          : h("span", {
              class: `${SEGMENT_CLASS} ${SEGMENT_CLASS}-${part.tone}`,
              "data-pattern": pattern,
              style: `flex-grow:${Math.round((part.value / max) * 10000) / 100}`,
            }),
      ),
    ),
    h(
      "ul",
      { class: LEGEND_CLASS },
      marks.map(({ part, pattern }) =>
        h(
          "li",
          null,
          h("span", {
            class: `${SEGMENT_CLASS} ${SEGMENT_CLASS}-${part.tone}`,
            "data-pattern": pattern,
            "aria-hidden": "true",
          }),
          h("span", { class: "progress-legend-label" }, part.label),
          " ",
          h(
            "span",
            { class: "progress-legend-value" },
            `${digits(part.value, lang)} (${percentText(percentOf(part.value, max), lang)})`,
          ),
        ),
      ),
    ),
  );
}

/** Segments from a JSON array of `{label, value, status}`, or undefined when it is not one. */
function segmentsOf(json: string, lang: string, config: SiteConfig | undefined): Segment[] | undefined {
  const parsed = parseJson(json);
  if (!Array.isArray(parsed)) return undefined;
  const parts: Segment[] = [];
  for (const item of parsed.filter(isRecord)) {
    const value = numberOf(item.value);
    if (value === undefined || value < 0) return undefined;
    const label = item.label;
    parts.push({
      label: isEmpty(label) ? t(lang, "progress_segment") : String(label),
      value,
      tone: toneOf(item.status, lang, config),
    });
  }
  return parts.length === 0 ? undefined : parts;
}

/**
 * A progress meter, as text first. `value` and `max` give a simple meter: the label, "6 of 10 (60%)" and a
 * native `<progress>`. `segments`, or `from` with `group`, give one bar of several parts such as done, in
 * review and remaining, listed as text under the bar. `from` with `value` and `max` as field names draws one
 * meter per record. The component calculates nothing the data does not hold and never reads the clock.
 */
export default function progress({ props, page, site }: ComponentProps<Readonly<Record<string, unknown>>>) {
  const input = props as ProgressProps;
  const lang = page?.lang ?? "en";
  const config = site?.config;
  const from = text(input.from);
  const json = text(input.segments);

  if (from !== "") {
    const selection = selectRecords(site, page, { collection: from });
    if (!selection.ok) {
      const key =
        selection.error.code === "unknown-collection" ? "progress_unknown_collection" : "progress_unknown_field";
      return error(lang, key, { name: selection.error.name });
    }
    const records = selection.records;
    const group = text(input.group);
    if (group !== "") {
      const counts = new Map<string, number>();
      for (const record of records) {
        const value = record.fields[group];
        if (isEmpty(value)) continue;
        counts.set(String(value), (counts.get(String(value)) ?? 0) + 1);
      }
      if (counts.size === 0) return error(lang, "progress_unknown_field", { name: group });
      const parts: Segment[] = [...counts].map(([value, count]) => {
        const resolved = resolveStatus(value, lang, config);
        return { label: resolved.label ?? value, value: count, tone: resolved.tone };
      });
      const total = parts.reduce((sum, part) => sum + part.value, 0);
      const max = numberOf(input.max) ?? total;
      return segmented(text(input.label), parts, Math.max(max, total), lang);
    }
    const valueField = fieldName(input.value, "value");
    const maxField = fieldName(input.max, "max");
    const labelField = fieldName(input.label, "label");
    const meters: ComponentChildren[] = [];
    for (const record of records) {
      if (!Object.hasOwn(record.fields, valueField)) {
        return error(lang, "progress_unknown_field", { name: valueField });
      }
      const value = numberOf(record.fields[valueField]);
      if (value === undefined) {
        return error(lang, "progress_invalid_number", { name: valueField, value: String(record.fields[valueField]) });
      }
      const max = Object.hasOwn(record.fields, maxField) ? numberOf(record.fields[maxField]) : 100;
      if (max === undefined || max <= 0) {
        return error(lang, "progress_invalid_number", { name: maxField, value: String(record.fields[maxField]) });
      }
      const label = record.fields[labelField];
      meters.push(simple(isEmpty(label) ? "" : String(label), value, max, lang, record.url));
    }
    return h("div", { class: "progress-list" }, meters);
  }

  if (json !== "") {
    const parts = segmentsOf(json, lang, config);
    if (parts === undefined) return error(lang, "progress_invalid_segments");
    const total = parts.reduce((sum, part) => sum + part.value, 0);
    const given = text(input.max) === "" ? undefined : numberOf(input.max);
    if (text(input.max) !== "" && (given === undefined || given <= 0)) {
      return error(lang, "progress_invalid_number", { name: "max", value: text(input.max) });
    }
    const max = given ?? total;
    if (max <= 0 || total > max) return error(lang, "progress_segments_exceed", { total: String(total), max: String(max) });
    return segmented(text(input.label), parts, max, lang);
  }

  if (text(input.value) === "") return error(lang, "progress_missing_setup");
  const value = numberOf(input.value);
  if (value === undefined) return error(lang, "progress_invalid_number", { name: "value", value: text(input.value) });
  const max = text(input.max) === "" ? 100 : numberOf(input.max);
  if (max === undefined || max <= 0) return error(lang, "progress_invalid_number", { name: "max", value: text(input.max) });
  return simple(text(input.label), value, max, lang);
}
