import type { SiteConfig } from "@velella/mizzen/contracts";
import { isRecord } from "../../src/guards.ts";
import { optionOf } from "../../src/options.ts";
import { toneOf, type StatusTone } from "./index.ts";

/** What a rendered status shows for a data value. */
export type ResolvedStatus = { tone: StatusTone; label: string };

/** The values map per site options object, so a config is read once though every fact asks. */
const configs = new WeakMap<object, Record<string, unknown> | undefined>();
const resolutions = new WeakMap<object, Map<string, ResolvedStatus>>();

function valuesOfOptions(options: unknown): Record<string, unknown> | undefined {
  if (!isRecord(options)) return undefined;
  if (configs.has(options)) return configs.get(options);
  const status = optionOf(options, "status");
  const values = isRecord(status) && isRecord(status.values) ? status.values : undefined;
  configs.set(options, values);
  return values;
}

/** The `theme.options.status.values` map as the config wrote it, or undefined when the site has none. */
export function valuesOf(config: Pick<SiteConfig, "theme"> | undefined): Record<string, unknown> | undefined {
  return valuesOfOptions(config?.theme?.options);
}

/** The label for a language: its own text, then its primary subtag (`fa-IR` reads `fa`), then English. */
export function labelOf(label: unknown, lang: string): string | undefined {
  if (typeof label === "string") return label.trim() === "" ? undefined : label;
  if (!isRecord(label)) return undefined;
  const code = lang.toLowerCase();
  for (const key of [lang, code, code.split("-")[0] ?? "", "en"]) {
    const text = label[key];
    if (typeof text === "string" && text.trim() !== "") return text;
  }
  return undefined;
}

/**
 * The tone and label for a data value. A value the map has no entry for (or a site with no map)
 * shows the raw value with the `neutral` tone. A mapped entry with no label for the language shows
 * the raw value in the mapped tone.
 */
export function resolveStatus(
  value: string,
  lang: string,
  config: Pick<SiteConfig, "theme"> | undefined,
): ResolvedStatus {
  const options = config?.theme?.options;
  const cacheKey = `${lang}\u0000${value}`;
  if (isRecord(options)) {
    const cached = resolutions.get(options)?.get(cacheKey);
    if (cached !== undefined) return cached;
  }
  const values = valuesOf(config);
  const entry = values !== undefined && Object.hasOwn(values, value) ? values[value] : undefined;
  if (!isRecord(entry)) return { tone: "neutral", label: value };
  const resolved: ResolvedStatus = { tone: toneOf(entry.tone), label: labelOf(entry.label, lang) ?? value };
  if (isRecord(options)) {
    let byKey = resolutions.get(options);
    if (byKey === undefined) {
      byKey = new Map();
      resolutions.set(options, byKey);
    }
    byKey.set(cacheKey, resolved);
  }
  return resolved;
}
