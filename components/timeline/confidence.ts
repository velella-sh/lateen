import { t } from "../../i18n/index.ts";
import { isEmpty } from "../../src/fields.ts";

/** How sure a prediction is, as the three levels the dashes and the text tell apart. */
export const LEVELS = ["high", "medium", "low"] as const;

export type ConfidenceLevel = (typeof LEVELS)[number];

/** A confidence as the reader sees it: the text, and the level that sets the dash spacing. */
export type Confidence = { readonly text: string; readonly level: ConfidenceLevel | undefined };

/** A share between 0 and 1 (`0.8`) or between 1 and 100 (`80`, `"80%"`) as a fraction, or undefined. */
function fractionOf(value: unknown): number | undefined {
  const raw = typeof value === "string" ? value.trim().replace(/%$/, "") : value;
  if (raw === "" || (typeof raw !== "string" && typeof raw !== "number")) return undefined;
  const number = Number(raw);
  if (!Number.isFinite(number) || number < 0 || number > 100) return undefined;
  return number <= 1 && typeof value !== "string" ? number : number > 1 ? number / 100 : number;
}

/** The level a fraction falls in: at least three quarters is high, at least two fifths is medium. */
function levelOf(fraction: number): ConfidenceLevel {
  return fraction >= 0.75 ? "high" : fraction >= 0.4 ? "medium" : "low";
}

/**
 * A row's confidence from its data. A word (`high`, `medium`, `low`) reads in the page language, a number
 * or a percent reads as a percent, and any other text shows as written without a level. The text is always
 * shown: the dash spacing is a second cue and never the only one.
 */
export function confidenceOf(value: unknown, lang: string): Confidence | undefined {
  if (isEmpty(value)) return undefined;
  const word = typeof value === "string" ? value.trim().toLowerCase() : "";
  if ((LEVELS as readonly string[]).includes(word)) {
    const level = word as ConfidenceLevel;
    return { text: t(lang, "timeline_confidence", { level: t(lang, `timeline_confidence_${level}`) }), level };
  }
  const fraction = fractionOf(value);
  if (fraction !== undefined) {
    const percent = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 }).format(Math.round(fraction * 100));
    return { text: t(lang, "timeline_confidence", { level: `${percent}%` }), level: levelOf(fraction) };
  }
  return { text: t(lang, "timeline_confidence", { level: String(value) }), level: undefined };
}
