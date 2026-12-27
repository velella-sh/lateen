/* The time slider over dated results. A record may carry `timeline`: the states it goes through, each
 * with the date it starts. When a result has one, the island draws a month slider, shows each record's
 * state in the chosen month, and counts the states. It is data only, so the tool contract is unchanged. */

import type { Strings, ToolDocument, ToolElement } from "./contract.ts";

/** The record key that holds a record's states. */
export const TIMELINE_KEY = "timeline";

const TONES = ["ok", "info", "warning", "danger"] as const;
/** Years 1900 to 2199, so a stray date cannot stretch the slider without bound. */
const DATE = /^((?:19|20|21)\d{2})-(0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?$/;

export interface State {
  /** The month the state starts, as `year * 12 + month`; `-Infinity` when it has no date. */
  from: number;
  label: string;
  tone: string;
}

/** A table cell that follows the slider, and the states of its record. */
export interface StateCell {
  cell: ToolElement;
  states: readonly State[];
}

/** The page's language and the current date, which decide how months are written and where the slider starts. */
export interface TimelineView {
  lang: string;
  now: Date;
  /** Says a message in the island's live region. */
  announce(message: string): void;
}

/** A record's `timeline` as states, or `undefined` when the value is not one, so it is shown as any other value. */
export function statesOf(value: unknown): State[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const states: State[] = [];
  for (const entry of value) {
    const { from, label, tone } = (entry ?? {}) as { from?: unknown; label?: unknown; tone?: unknown };
    if (typeof label !== "string" || label === "") return undefined;
    const date = typeof from === "string" ? DATE.exec(from) : null;
    if (from !== undefined && from !== null && date === null) return undefined;
    states.push({
      from: date === null ? -Infinity : Number(date[1]) * 12 + Number(date[2]) - 1,
      label,
      tone: TONES.find((t) => t === tone) ?? "none",
    });
  }
  return states;
}

/** The state in `month`: the latest one that has started. Of two that start together, the later entry wins. */
export function stateAt(states: readonly State[], month: number): State | undefined {
  let found: State | undefined;
  for (const state of states) if (state.from <= month && (found === undefined || state.from >= found.from)) found = state;
  return found;
}

function el(doc: ToolDocument, tag: string, className: string, text?: string): ToolElement {
  const node = doc.createElement(tag);
  if (className !== "") node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * The slider and its counts, or `undefined` when no record has a dated state: then the cells show the
 * one state each has, and there is nothing to slide. `records` is one entry per record, for the counts;
 * `cells` is every cell to update, which may show a record more than once.
 */
export function timelineControl(doc: ToolDocument, records: readonly (readonly State[])[], cells: readonly StateCell[], strings: Strings, view: TimelineView): ToolElement | undefined {
  let min = Infinity;
  let max = -Infinity;
  const kinds = new Map<string, string>();
  for (const states of records)
    for (const state of states) {
      if (!kinds.has(state.label)) kinds.set(state.label, state.tone);
      if (state.from === -Infinity) continue;
      min = Math.min(min, state.from);
      max = Math.max(max, state.from);
    }
  const today = view.now.getFullYear() * 12 + view.now.getMonth();
  const format = new Intl.DateTimeFormat(view.lang, { month: "long", year: "numeric", calendar: "gregory", timeZone: "UTC" });
  const monthText = (month: number): string => format.format(new Date(Date.UTC(Math.floor(month / 12), month % 12, 1)));

  const shown = new Map<ToolElement, State | undefined>();
  const paint = (month: number): void => {
    for (const { cell, states } of cells) {
      const state = stateAt(states, month);
      if (shown.has(cell) && shown.get(cell) === state) continue;
      shown.set(cell, state);
      cell.textContent = state?.label ?? "—";
      cell.setAttribute("data-tone", state?.tone ?? "none");
    }
  };
  if (min === Infinity) {
    paint(today);
    return undefined;
  }
  // One month before the first date, so the reader can see how things stood before anything changed.
  min = Math.min(min - 1, today);
  max = Math.max(max, today);

  const box = el(doc, "div", "tool-island-timeline");
  const label = el(doc, "label", "tool-island-label", strings.month);
  label.setAttribute("for", "tool-island-month");
  const output = el(doc, "output", "tool-island-month");
  output.setAttribute("for", "tool-island-month");
  const slider = el(doc, "input", "tool-island-slider");
  slider.setAttribute("id", "tool-island-month");
  slider.setAttribute("type", "range");
  slider.setAttribute("min", String(min));
  slider.setAttribute("max", String(max));
  slider.setAttribute("step", "1");
  slider.value = String(today);
  const ends = el(doc, "div", "tool-island-ends");
  ends.append(el(doc, "span", "", monthText(min)), el(doc, "span", "", monthText(max)));

  const list = el(doc, "ul", "stat-strip");
  list.setAttribute("aria-label", strings.month_counts);
  const counts = [...kinds].map(([name, tone]) => {
    const item = el(doc, "li", "stat");
    const value = el(doc, "span", "stat-value");
    const text = el(doc, "span", "stat-label tool-island-state", name);
    text.setAttribute("data-tone", tone);
    item.append(value, text);
    list.append(item);
    return { name, value };
  });

  /** Updates the screen for `month` and returns the counts as one sentence. */
  const draw = (month: number): string => {
    const text = monthText(month);
    output.textContent = text;
    slider.setAttribute("aria-valuetext", text);
    paint(month);
    const tally = new Map<string, number>();
    for (const states of records) {
      const name = stateAt(states, month)?.label;
      if (name !== undefined) tally.set(name, (tally.get(name) ?? 0) + 1);
    }
    for (const { name, value } of counts) value.textContent = String(tally.get(name) ?? 0);
    return `${text}: ${counts.map(({ name }) => `${name} ${tally.get(name) ?? 0}`).join(", ")}`;
  };
  draw(today);
  slider.addEventListener("input", () => void draw(Number(slider.value)));
  // Announced when the reader lets go (or on each key), not on every step of a drag.
  slider.addEventListener("change", () => view.announce(draw(Number(slider.value))));

  box.append(label, output, slider, ends, list);
  return box;
}
