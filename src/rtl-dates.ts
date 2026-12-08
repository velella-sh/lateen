import type { ReadinessStatus } from "@velella/mizzen/contracts";
import { isRecord } from "./guards.ts";

export type RtlDatesStatus = ReadinessStatus;
export type RtlDateCalendar = "gregory" | "persian" | "islamic";
export type RtlDateDirection = "ltr" | "rtl";
export type RtlDateOrderDirection = "ascending" | "descending";

export interface RtlDatesRule {
  readonly id: string;
  readonly title: string;
  readonly method: string;
}

export const RTL_DATES_RULES: readonly RtlDatesRule[] = [
  { id: "RD-001", title: "Valid engine dates and locales", method: "Parse Intl.Locale values and exact ISO date components before formatting." },
  { id: "RD-010", title: "Exact Intl calendar value", method: "Compare visible text with independent Intl.DateTimeFormat output for the selected calendar and numbering system." },
  { id: "RD-020", title: "Authored precision", method: "Compare normalized ISO precision and precision-specific date fields without inventing a day." },
  { id: "RD-030", title: "Chronological ordering in both directions", method: "Compare exact case-name sequences on the UTC timeline in LTR and RTL." },
  { id: "RD-040", title: "UTC instant and deterministic output", method: "Normalize complete instants and format with the UTC time zone." },
  { id: "RD-050", title: "Explicit unmapped and manual items", method: "Require a rendered value or an explicit manual reason; never pass an unavailable measurement." },
  { id: "RD-060", title: "Plain text and safe reports", method: "Scan rendered values and escape plain Markdown without page assets." },
];

export interface RtlDateViewModel {
  readonly datetime: string;
  readonly text: string;
}

export interface RtlDateCase {
  readonly name: string;
  readonly locale: string;
  readonly date: string;
  readonly calendar?: RtlDateCalendar;
  readonly numberingSystem?: string;
  readonly rendered: RtlDateViewModel | null;
  readonly manualReason?: string;
}

export interface RtlDateOrder {
  readonly name: string;
  readonly direction: RtlDateDirection;
  readonly order: RtlDateOrderDirection;
  readonly items: readonly string[];
  readonly actual: readonly string[];
}

export interface RtlDatesInput {
  readonly cases: readonly RtlDateCase[];
  readonly orders?: readonly RtlDateOrder[];
}

export interface RtlDatesCheck {
  readonly rule: string;
  readonly subject: string;
  readonly status: RtlDatesStatus;
  readonly message: string;
}

export interface RtlDatesReport {
  readonly reportVersion: 1;
  readonly profile: "rtl-dates/v1";
  readonly tool: "@velella/lateen/conformance";
  readonly status: RtlDatesStatus;
  readonly summary: { readonly pass: number; readonly fail: number; readonly unknown: number };
  readonly rules: readonly RtlDatesRule[];
  readonly checks: readonly RtlDatesCheck[];
}

type Precision = "year" | "month" | "day";
interface ParsedDate {
  readonly datetime: string;
  readonly utc: Date;
  readonly precision: Precision;
}

const CALENDARS = new Set(["gregory", "persian", "islamic"]);
const NUMBERING_SYSTEMS = new Set(Intl.supportedValuesOf("numberingSystem"));
const LANGUAGES = new Set(["en", "fa", "ar"]);
const DEFAULTS = {
  en: { calendar: "gregory", numberingSystem: "latn" },
  fa: { calendar: "persian", numberingSystem: "arabext" },
  ar: { calendar: "islamic", numberingSystem: "arab" },
} as const;
const DATE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
const INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;
const OPTIONS: Record<Precision, Intl.DateTimeFormatOptions> = {
  year: { year: "numeric" },
  month: { year: "numeric", month: "long" },
  day: { year: "numeric", month: "long", day: "numeric" },
};

function localeOf(value: unknown, subject: string): Intl.Locale {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`rtl-dates needs a valid supported locale for ${subject}`);
  let locale: Intl.Locale;
  try {
    locale = new Intl.Locale(value);
  } catch {
    throw new Error(`rtl-dates needs a valid supported locale for ${subject}`);
  }
  if (!LANGUAGES.has(locale.language)) throw new Error(`rtl-dates needs a supported locale for ${subject}: en, fa or ar`);
  return locale;
}

function utcDate(year: number, month: number, day: number): Date | undefined {
  if (year < 1) return undefined;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : undefined;
}

function parseDate(value: unknown, subject: string): ParsedDate {
  if (typeof value !== "string") throw new Error(`rtl-dates needs an engine-provided ISO date for ${subject}`);
  const match = DATE.exec(value);
  if (match !== null) {
    const year = Number(match[1]);
    const month = match[2] === undefined ? 1 : Number(match[2]);
    const day = match[3] === undefined ? 1 : Number(match[3]);
    const utc = utcDate(year, month, day);
    if (utc === undefined) throw new Error(`rtl-dates needs a real engine-provided ISO date for ${subject}`);
    return {
      datetime: value,
      utc,
      precision: match[3] !== undefined ? "day" : match[2] !== undefined ? "month" : "year",
    };
  }
  const instant = INSTANT.exec(value);
  if (instant === null) throw new Error(`rtl-dates needs an engine-provided ISO date or complete instant for ${subject}`);
  const sourceDay = utcDate(Number(instant[1]), Number(instant[2]), Number(instant[3]));
  const utc = new Date(value);
  if (sourceDay === undefined || Number.isNaN(utc.getTime()) || utc.getUTCFullYear() < 1 || utc.getUTCFullYear() > 9999) {
    throw new Error(`rtl-dates needs a real engine-provided ISO instant for ${subject}`);
  }
  return { datetime: utc.toISOString().slice(0, 10), utc, precision: "day" };
}

function validateInput(input: RtlDatesInput): void {
  if (!isRecord(input) || !Array.isArray(input.cases) || input.cases.length === 0) {
    throw new Error("rtl-dates needs at least one case");
  }
  const names = new Set<string>();
  const caseNames = new Set<string>();
  for (const [index, item] of input.cases.entries()) {
    if (!isRecord(item)) throw new Error(`rtl-dates case ${index} must be an object`);
    if (typeof item.name !== "string" || item.name.trim() === "") throw new Error(`rtl-dates case ${index} needs a non-empty name`);
    if (names.has(item.name)) throw new Error("rtl-dates needs unique case names");
    names.add(item.name);
    caseNames.add(item.name);
    localeOf(item.locale, `case ${item.name}`);
    parseDate(item.date, item.name);
    if (item.calendar !== undefined && (typeof item.calendar !== "string" || !CALENDARS.has(item.calendar))) {
      throw new Error(`rtl-dates case ${item.name} has an unsupported calendar`);
    }
    if (item.numberingSystem !== undefined && (typeof item.numberingSystem !== "string" || !NUMBERING_SYSTEMS.has(item.numberingSystem))) {
      throw new Error(`rtl-dates case ${item.name} has an unsupported numbering system`);
    }
    if (item.rendered !== null && (!isRecord(item.rendered) || typeof item.rendered.datetime !== "string" || typeof item.rendered.text !== "string")) {
      throw new Error(`rtl-dates case ${item.name} needs a rendered datetime and text, or null`);
    }
    if (item.manualReason !== undefined && (typeof item.manualReason !== "string" || item.manualReason.trim() === "" || item.rendered !== null)) {
      throw new Error(`rtl-dates case ${item.name} needs a non-empty manualReason only with a null rendered value`);
    }
  }

  if (input.orders !== undefined && !Array.isArray(input.orders)) throw new Error("rtl-dates orders must be an array");
  for (const [index, order] of (input.orders ?? []).entries()) {
    if (!isRecord(order)) throw new Error(`rtl-dates order ${index} must be an object`);
    if (typeof order.name !== "string" || order.name.trim() === "") throw new Error(`rtl-dates order ${index} needs a non-empty name`);
    if (names.has(order.name)) throw new Error("rtl-dates needs unique case names");
    names.add(order.name);
    if (order.direction !== "ltr" && order.direction !== "rtl") throw new Error(`rtl-dates order ${order.name} needs ltr or rtl direction`);
    if (order.order !== "ascending" && order.order !== "descending") throw new Error(`rtl-dates order ${order.name} needs ascending or descending order`);
    if (!Array.isArray(order.items) || order.items.length < 2 || order.items.some((name) => typeof name !== "string")) {
      throw new Error(`rtl-dates order ${order.name} needs at least two items`);
    }
    if (new Set(order.items).size !== order.items.length) throw new Error(`rtl-dates order ${order.name} needs unique items`);
    if (order.items.some((name) => !caseNames.has(name))) throw new Error(`rtl-dates order ${order.name} must name an existing case`);
    if (!Array.isArray(order.actual) || order.actual.some((name) => typeof name !== "string")) {
      throw new Error(`rtl-dates order ${order.name} actual must be a case-name array`);
    }
  }
}

function check(rule: string, subject: string, status: RtlDatesStatus, message: string): RtlDatesCheck {
  return { rule, subject, status, message };
}

function outcome(rule: string, subject: string, ok: boolean, pass: string, fail: string): RtlDatesCheck {
  return check(rule, subject, ok ? "pass" : "fail", ok ? pass : fail);
}

function expectedText(item: RtlDateCase, locale: Intl.Locale, date: ParsedDate): string {
  const defaults = DEFAULTS[locale.language as keyof typeof DEFAULTS];
  return new Intl.DateTimeFormat(locale.baseName, {
    calendar: item.calendar ?? defaults.calendar,
    numberingSystem: item.numberingSystem ?? defaults.numberingSystem,
    timeZone: "UTC",
    ...OPTIONS[date.precision],
  }).format(date.utc);
}

function overall(checks: readonly RtlDatesCheck[]): RtlDatesStatus {
  if (checks.some((item) => item.status === "fail")) return "fail";
  if (checks.some((item) => item.status === "unknown")) return "unknown";
  return "pass";
}

function markdownText(value: string): string {
  return value.replace(/[\\!"#$%&'()*+,\-./:;<=>?@\[\\\]^_`{|}~]/g, "\\$&").replace(/\r\n?|\n/g, " ");
}

/** Checks rtl-dates/v1 against engine dates and independently rendered date view models. */
export function runRtlDates(input: RtlDatesInput): RtlDatesReport {
  validateInput(input);
  const parsed = new Map(input.cases.map((item) => [item.name, parseDate(item.date, item.name)]));
  const checks: RtlDatesCheck[] = [];

  for (const item of input.cases) {
    const locale = new Intl.Locale(item.locale);
    const date = parsed.get(item.name) as ParsedDate;
    checks.push(outcome("RD-001", item.name, true, "The locale and engine-provided date are valid.", ""));
    if (item.rendered === null) {
      const manual = item.manualReason !== undefined;
      checks.push(outcome(
        "RD-050",
        item.name,
        manual,
        "The unmapped date has an explicit manual reason and is not presented as passing.",
        "The date has no rendered value and no manual reason; it was silently dropped.",
      ));
      for (const rule of ["RD-010", "RD-020", "RD-040"]) {
        checks.push(check(rule, item.name, "unknown", manual ? "This date is explicitly manual and was not automatically measured." : "No rendered date is available to measure."));
      }
      continue;
    }

    const expected = expectedText(item, locale, date);
    const textMatches = item.rendered.text === expected;
    const valueMatches = item.rendered.datetime === date.datetime && textMatches;
    checks.push(outcome(
      "RD-010",
      item.name,
      textMatches,
      "The visible date exactly matches independent Intl calendar formatting.",
      "The visible date differs from the locale, calendar or numbering-system result.",
    ));
    checks.push(outcome(
      "RD-020",
      item.name,
      valueMatches,
      `The ${date.precision} precision is preserved without an invented day.`,
      "The rendered value changes the authored precision or fabricates a day.",
    ));
    checks.push(outcome(
      "RD-040",
      item.name,
      valueMatches,
      "The rendered value matches the deterministic UTC timeline day.",
      "The rendered value does not match the normalized UTC instant and calendar day.",
    ));
    checks.push(outcome("RD-050", item.name, true, "The date has an explicit rendered value.", ""));
    const plain = item.rendered.text !== "" && !/[<>\u202A-\u202E\u2066-\u2069]/.test(item.rendered.text);
    checks.push(outcome(
      "RD-060",
      item.name,
      plain,
      "The rendered date is non-empty plain text without HTML or bidi controls.",
      "The rendered date must be non-empty plain text without HTML or bidi controls.",
    ));
  }

  for (const order of input.orders ?? []) {
    const factor = order.order === "ascending" ? 1 : -1;
    const expected = [...order.items].sort((left, right) => {
      const a = parsed.get(left) as ParsedDate;
      const b = parsed.get(right) as ParsedDate;
      return factor * (a.utc.getTime() - b.utc.getTime()) || (left < right ? -1 : left > right ? 1 : 0);
    });
    const matches = expected.length === order.actual.length && expected.every((name, index) => order.actual[index] === name);
    checks.push(outcome(
      "RD-030",
      order.name,
      matches,
      `The ${order.direction.toUpperCase()} sequence preserves ${order.order} chronology with every item once.`,
      "The actual sequence does not match chronological order, or drops or duplicates an item.",
    ));
  }

  return {
    reportVersion: 1,
    profile: "rtl-dates/v1",
    tool: "@velella/lateen/conformance",
    status: overall(checks),
    summary: {
      pass: checks.filter((item) => item.status === "pass").length,
      fail: checks.filter((item) => item.status === "fail").length,
      unknown: checks.filter((item) => item.status === "unknown").length,
    },
    rules: RTL_DATES_RULES,
    checks,
  };
}

/** Renders an RTL dates report as escaped plain Markdown without embedding date text. */
export function rtlDatesMarkdown(report: RtlDatesReport): string {
  if (report.reportVersion !== 1 || report.profile !== "rtl-dates/v1" || report.tool !== "@velella/lateen/conformance") {
    throw new Error("unsupported rtl dates report contract");
  }
  const lines = [
    "# RTL dates rtl-dates/v1",
    "",
    `Status: **${report.status}** — ${report.summary.pass} passed, ${report.summary.fail} failed, ${report.summary.unknown} unknown.`,
    "",
    "| Subject | Rule | Status | Message |",
    "| --- | --- | --- | --- |",
  ];
  for (const item of report.checks) lines.push(`| ${markdownText(item.subject)} | ${item.rule} | ${item.status} | ${markdownText(item.message)} |`);
  return `${lines.join("\n")}\n`;
}
