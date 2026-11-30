/**
 * What a precision dashboard needs from a chart's numbers, decided at build time: a value format, a
 * fixed domain, and reference lines (a floor or a target). Pure and dependency-free like the rest of
 * `chart-data`, so every chart reads these options through one path and the reader's device does no
 * arithmetic.
 */
import { numericValue } from "./input.ts";

/** The formats a chart can write a value in; `number` is the page's own number formatting. */
export const FORMATS = ["number", "percent", "ratio"] as const;
export type ValueFormat = (typeof FORMATS)[number];

/** The format the directive asked for; an unknown or empty value is the plain number. */
export function formatOf(raw: unknown): ValueFormat {
  const name = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return (FORMATS as readonly string[]).includes(name) ? (name as ValueFormat) : "number";
}

/**
 * A value written for the page. `percent` reads a ratio from 0 to 1 and writes it as a percentage
 * (`0.875` is "87.5%"); `ratio` keeps the ratio with two decimals ("0.88"); `number` is the page's
 * number formatting. Digits follow the page language.
 */
export function formatValue(format: ValueFormat, lang: string, value: number): string {
  const options: Intl.NumberFormatOptions =
    format === "percent"
      ? { style: "percent", maximumFractionDigits: 1 }
      : format === "ratio"
        ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
        : {};
  try {
    return new Intl.NumberFormat(lang, options).format(value);
  } catch {
    return String(value);
  }
}

/** The ends of a fixed domain. */
export interface FixedDomain {
  readonly low: number;
  readonly high: number;
}

/**
 * A fixed domain from `"0,1"` (or `"0..1"`, or `"0-1"` is not accepted: a minus sign belongs to a number).
 * Anything that is not two finite numbers with the low end below the high end is no domain, so the chart
 * falls back to the range of its data instead of drawing a broken scale.
 */
export function fixedDomainOf(raw: unknown): FixedDomain | undefined {
  if (typeof raw !== "string") return undefined;
  const parts = raw.split(/\s*(?:,|\.\.)\s*/);
  if (parts.length !== 2) return undefined;
  const low = numericValue(parts[0]);
  const high = numericValue(parts[1]);
  return low === undefined || high === undefined || low >= high ? undefined : { low, high };
}

/** A value held inside a domain, so a bar past the scale stops at the edge instead of leaving the plot. */
export function clampTo(domain: FixedDomain, value: number): number {
  return Math.min(domain.high, Math.max(domain.low, value));
}

/** One reference line: its name and where it sits on the value axis. */
export interface Reference {
  readonly label: string;
  readonly value: number;
}

/** The most reference lines a chart draws; more would crowd the plot and the labels. */
export const MAX_REFERENCES = 4;

/**
 * Reference lines from `"Floor=0.8,Target=0.9"`: a name, an equals sign, a number. An entry with no name
 * or no finite number is left out, and so is anything past `MAX_REFERENCES`.
 */
export function referencesOf(raw: unknown): Reference[] {
  if (typeof raw !== "string") return [];
  return raw
    .split(",")
    .flatMap((entry) => {
      const at = entry.lastIndexOf("=");
      if (at < 0) return [];
      const label = entry.slice(0, at).trim();
      const value = numericValue(entry.slice(at + 1));
      return label === "" || value === undefined ? [] : [{ label, value }];
    })
    .slice(0, MAX_REFERENCES);
}

/** A link target a chart may carry: a fragment, a path, or an http(s) or mailto address; never a script. */
export function safeHref(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const value = raw.trim();
  if (value === "" || /[\u0000-\u001f\u007f\s]/.test(value)) return undefined;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value)?.[1]?.toLowerCase();
  return scheme === undefined || ["http", "https", "mailto"].includes(scheme) ? value : undefined;
}
