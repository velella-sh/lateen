import { calendarParts, calendarYear, type DateCalendar } from "../../src/dates.ts";
import { isEmpty } from "../../src/fields.ts";
import { isRecord } from "../../src/guards.ts";
import { percentOf } from "../chart-data/scale.ts";
import { DAY, dayOf, iso } from "./scale.ts";

export { DAY, dayOf, iso };

/**
 * The timeline's date arithmetic, with no rendering: date conversion, spans, the axis range,
 * phase segments, overlaps and tick labels. Every function is pure data in, data out, so the
 * calculations can be tested and reused without a DOM or a component tree.
 */

/** One row's or phase's fields as data; where its page lives is the renderer's concern. */
export type DateRow = { readonly fields: Readonly<Record<string, unknown>> };

/** The field names holding a row's start and end dates, and optionally its predicted end date. */
export type DateFields = { readonly start: string; readonly end: string; readonly predicted?: string };

/** The axis a segment is placed on: its first day and its length, in epoch milliseconds. */
export type Axis = { readonly from: number; readonly span: number };

/** A span of whole days, in epoch milliseconds at UTC midnight; both ends are days the row covers. */
export type Span = { readonly from: number; readonly to: number };

/** A row's or a phase's dates as epoch days; a missing end runs to its start, and a bad date is ignored. */
export function spanOf(row: DateRow, fields: DateFields): Span | undefined {
  const start = dayOf(row.fields[fields.start]);
  const end = dayOf(row.fields[fields.end]);
  const from = start ?? end;
  const to = end ?? start;
  return from === undefined || to === undefined ? undefined : { from, to };
}

/** The phases a row lists in its phases field; anything that is not a list of objects is ignored. */
export function phasesOf(row: DateRow, field: string): DateRow[] {
  const value = row.fields[field];
  return Array.isArray(value) ? value.filter(isRecord).map((fields) => ({ fields })) : [];
}

/** One row's dates widened to its phases, so a phase never draws past the axis. */
export function rangeOf(
  row: DateRow,
  phases: readonly DateRow[],
  fields: DateFields,
): { start: string; end: string } | undefined {
  const guess = predictedDayOf(row, fields);
  const spans = [
    spanOf(row, fields),
    ...phases.map((phase) => spanOf(phase, fields)),
    guess === undefined ? undefined : { from: guess, to: guess },
  ].filter((span): span is Span => span !== undefined);
  if (spans.length === 0) return undefined;
  return {
    start: iso(Math.min(...spans.map((span) => span.from))),
    end: iso(Math.max(...spans.map((span) => span.to))),
  };
}

/** The day a row predicts it will end, from its predicted field; undefined when it has none or the value is not a date. */
export function predictedDayOf(row: DateRow, fields: DateFields): number | undefined {
  return fields.predicted === undefined ? undefined : dayOf(row.fields[fields.predicted]);
}

/** A bar on the axis, with the ends that no date closes left open. */
export type Segment = {
  readonly start: number;
  readonly length: number;
  readonly openStart: boolean;
  readonly openEnd: boolean;
};

/**
 * A row's or a phase's dates as a bar on the axis. An empty date leaves its end open and runs it to
 * the edge of the axis; no end date is ever made up. A field the row does not have stays a visible
 * message, so a mistyped field name is never read as ongoing.
 */
export function segmentOf(row: DateRow, fields: DateFields, axis: Axis): Segment | undefined {
  const span = spanOf(row, fields);
  if (span === undefined) return undefined;
  const openStart = Object.hasOwn(row.fields, fields.start) && isEmpty(row.fields[fields.start]);
  const openEnd = Object.hasOwn(row.fields, fields.end) && isEmpty(row.fields[fields.end]);
  const from = openStart ? axis.from : span.from;
  const to = openEnd ? axis.from + axis.span : span.to + DAY;
  return {
    start: percentOf(from - axis.from, 0, axis.span),
    length: percentOf(to - from, 0, axis.span),
    openStart,
    openEnd,
  };
}

/**
 * The dashed range of a row that predicts its end. It starts the day after the declared end and runs to the
 * predicted day; a prediction at or before the declared end covers the days from the prediction to that end;
 * a row with no declared end is predicted whole, from its start. The bar is placed only from the dates the
 * data holds: nothing is calculated and the clock is never read.
 */
export function predictedSegmentOf(row: DateRow, fields: DateFields, axis: Axis): Segment | undefined {
  const guess = predictedDayOf(row, fields);
  if (guess === undefined) return undefined;
  const end = dayOf(row.fields[fields.end]);
  const start = dayOf(row.fields[fields.start]);
  let from: number;
  let to: number;
  if (end === undefined) {
    from = Math.min(start ?? guess, guess);
    to = guess + DAY;
  } else if (guess > end) {
    from = end + DAY;
    to = guess + DAY;
  } else {
    from = guess;
    to = end + DAY;
  }
  return {
    start: percentOf(from - axis.from, 0, axis.span),
    length: percentOf(to - from, 0, axis.span),
    openStart: false,
    openEnd: false,
  };
}

/** Each phase's bar on the axis; a phase without a real date has none. */
export function segmentsOf(phases: readonly DateRow[], fields: DateFields, axis: Axis): (Segment | undefined)[] {
  return phases.map((phase) => segmentOf(phase, fields, axis));
}

/** The phases of one row that share a day with another phase in the same row, in the order listed. */
export function overlaps<T extends DateRow>(phases: readonly T[], fields: DateFields): T[] {
  const spans = phases
    .map((phase) => ({ phase, span: spanOf(phase, fields) }))
    .filter((item): item is { phase: T; span: Span } => item.span !== undefined);
  const hit = new Set<T>();
  for (const [index, a] of spans.entries()) {
    for (const b of spans.slice(index + 1)) {
      if (a.span.from <= b.span.to && b.span.from <= a.span.to) {
        hit.add(a.phase);
        hit.add(b.phase);
      }
    }
  }
  return phases.filter((phase) => hit.has(phase));
}

/** A tick's label: the year, or the year and quarter, in the page's calendar and digits. */
export function tickLabel(date: string, unit: "year" | "quarter", lang: string, calendar?: DateCalendar): string {
  const year = calendarYear(date, lang, calendar) ?? date.split("-")[0] ?? date;
  if (unit === "year") return year;
  const month = calendarParts(date, lang, calendar)?.month ?? 1;
  const quarter = new Intl.NumberFormat(lang, { useGrouping: false }).format(Math.floor((month - 1) / 3) + 1);
  return `${year} Q${quarter}`;
}