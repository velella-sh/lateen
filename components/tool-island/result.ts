/* Draws one tool result from the contract's records: a message, a summary, a findings table (grouped
 * when the result has groups), and the files the reader may save. It is built from the markup of the
 * `stat-strip` and `table` components, so a tool needs no component of its own. Every value is set as
 * text, never as HTML, and a link is made only from an http(s) or root-relative address. */

import type { ToolDocument, ToolElement, Strings } from "./contract.ts";
import { statesOf, TIMELINE_KEY, timelineControl, type State, type StateCell, type TimelineView } from "./timeline.ts";
import { nodeOf, TREE_KEY, treeView } from "./tree.ts";

/** The shape of a result as the island reads it; the module's own result, checked before drawing. */
export interface DrawnResult {
  status: string;
  message: string;
  records: readonly Readonly<Record<string, unknown>>[];
  summary?: readonly { label: string; value: number }[];
  groups?: readonly { label: string; records: readonly number[] }[];
  downloads?: readonly { name: string; mediaType: string; text?: string; bytes?: Uint8Array }[];
}

/** Root-relative (not protocol-relative) or http(s). */
const SAFE_URL = /^(?:\/(?![/\\])|https?:\/\/)[^\s"'<>\\]*$/i;

/** Keys whose value is an address to link to. */
const LINK_KEY = /^(?:url|href|link|source|source[_-]?url)$/i;

/** True when `value` has the fields of the contract's `ToolResult`. */
export function isResult(value: unknown): value is DrawnResult {
  if (typeof value !== "object" || value === null) return false;
  const r = value as Partial<DrawnResult>;
  return (r.status === "ok" || r.status === "no-data" || r.status === "error") && typeof r.message === "string" && Array.isArray(r.records);
}

/** A cell's text: a string as written, a number or boolean as text, anything else as JSON. */
export function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

/** The columns of a set of records: every key, in the order first seen. */
export function columnsOf(records: readonly Readonly<Record<string, unknown>>[]): string[] {
  const seen = new Set<string>();
  for (const record of records) for (const key of Object.keys(record)) seen.add(key);
  return [...seen];
}

function el(doc: ToolDocument, tag: string, className: string, text?: string): ToolElement {
  const node = doc.createElement(tag);
  if (className !== "") node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** One table of `records`, with a caption when `caption` is set. With `cells`, the `timeline` column is a state column the slider fills. */
export function recordTable(doc: ToolDocument, records: readonly Readonly<Record<string, unknown>>[], caption: string | undefined, strings: Strings, cells?: StateCell[]): ToolElement {
  // A tree node is drawn in the tree above, not as a column.
  const columns = columnsOf(records).filter((c) => c !== TREE_KEY || !records.some((r) => nodeOf(r[c]) !== undefined));
  const scroll = el(doc, "div", "table-scroll");
  const table = el(doc, "table", "table");
  if (caption !== undefined) table.append(el(doc, "caption", "", caption));
  const head = el(doc, "tr", "");
  for (const column of columns) {
    const th = el(doc, "th", "", cells !== undefined && column === TIMELINE_KEY ? strings.state : column);
    th.setAttribute("scope", "col");
    head.append(th);
  }
  const thead = el(doc, "thead", "");
  thead.append(head);
  table.append(thead);
  const body = el(doc, "tbody", "");
  for (const record of records) {
    const row = el(doc, "tr", "");
    for (const column of columns) {
      const text = cellText(record[column]);
      const cell = el(doc, "td", "");
      const states = cells !== undefined && column === TIMELINE_KEY ? statesOf(record[column]) : undefined;
      if (states !== undefined) {
        cell.className = "tool-island-state";
        cells?.push({ cell, states });
      } else if (LINK_KEY.test(column) && SAFE_URL.test(text)) {
        const a = el(doc, "a", "", text);
        a.setAttribute("href", text);
        a.setAttribute("rel", "noopener noreferrer");
        a.setAttribute("aria-label", `${strings.link}: ${text}`);
        cell.append(a);
      } else cell.append(text);
      row.append(cell);
    }
    body.append(row);
  }
  table.append(body);
  scroll.append(table);
  return scroll;
}

/** The summary as the markup of a stat strip. */
export function summaryList(doc: ToolDocument, summary: NonNullable<DrawnResult["summary"]>, label: string): ToolElement {
  const list = el(doc, "ul", "stat-strip");
  list.setAttribute("aria-label", label);
  for (const item of summary) {
    const li = el(doc, "li", "stat");
    li.append(el(doc, "span", "stat-value", String(item.value)), el(doc, "span", "stat-label", item.label));
    list.append(li);
  }
  return list;
}

/** Written out so a rule in the stylesheet can be found by searching for its class. */
const MESSAGE_CLASS = {
  ok: "tool-island-message tool-island-message-ok",
  "no-data": "tool-island-message tool-island-message-no-data",
  error: "tool-island-message tool-island-message-error",
} as const;

/**
 * Fills `target` with the result and returns the heading the island moves focus to. An error or a
 * `no-data` result shows its message and no table; `downloads` that the browser could not turn into
 * a URL are left out.
 */
export function drawResult(doc: ToolDocument, target: ToolElement, result: DrawnResult, strings: Strings, urlOf: (d: NonNullable<DrawnResult["downloads"]>[number]) => string | undefined, view: TimelineView): ToolElement {
  const heading = el(doc, "h3", "tool-island-result-heading", strings.result_heading);
  heading.setAttribute("tabindex", "-1");
  const message = el(doc, "p", MESSAGE_CLASS[result.status as keyof typeof MESSAGE_CLASS] ?? MESSAGE_CLASS.error, result.message);
  const parts: ToolElement[] = [heading, message];
  if (result.status === "ok") {
    if (result.summary !== undefined && result.summary.length > 0) parts.push(summaryList(doc, result.summary, strings.summary));
    const groups = (result.groups ?? []).filter((g) => g.records.length > 0);
    const dated = result.records.map((r) => statesOf(r?.[TIMELINE_KEY])).filter((s): s is State[] => s !== undefined);
    const cells: StateCell[] | undefined = dated.length > 0 ? [] : undefined;
    const tables: ToolElement[] = [];
    if (groups.length > 0) {
      for (const group of groups) {
        const rows = group.records.map((i) => result.records[i]).filter((r): r is Readonly<Record<string, unknown>> => r !== undefined);
        if (rows.length > 0) tables.push(recordTable(doc, rows, group.label, strings, cells));
      }
    } else if (result.records.length > 0) tables.push(recordTable(doc, result.records, undefined, strings, cells));
    if (cells !== undefined) {
      const control = timelineControl(doc, dated, cells, strings, view);
      if (control !== undefined) parts.push(control);
    }
    const tree = treeView(doc, result.records, strings.tree);
    if (tree !== undefined) parts.push(tree);
    parts.push(...tables);
    const files = (result.downloads ?? []).map((d) => ({ d, url: urlOf(d) })).filter((f): f is { d: NonNullable<DrawnResult["downloads"]>[number]; url: string } => f.url !== undefined);
    if (files.length > 0) {
      const list = el(doc, "ul", "tool-island-downloads");
      list.setAttribute("aria-label", strings.download_heading);
      for (const { d, url } of files) {
        const li = el(doc, "li", "");
        const a = el(doc, "a", "btn", `${strings.download}: ${d.name}`);
        a.setAttribute("data-variant", "outline");
        a.setAttribute("href", url);
        a.setAttribute("download", d.name);
        li.append(a);
        list.append(li);
      }
      parts.push(list);
    }
  }
  target.replaceChildren(...parts);
  target.hidden = false;
  return heading;
}
