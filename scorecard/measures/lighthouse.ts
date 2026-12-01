// Lighthouse numbers: simulated throttling with fixed values, several runs per page, and the range of the
// runs is what gets published. Lighthouse drives the same Chromium Playwright launched, over its debugging port.
import { type Range, rangeOf, round } from "../ranges.ts";

export const THROTTLING = { formFactor: "mobile", rttMs: 150, throughputKbps: 1638.4, cpuSlowdownMultiplier: 4 } as const;

export interface LighthousePage {
  readonly url: string;
  readonly runs: number;
  readonly performance: Range;
  readonly accessibility: Range;
  readonly fcp: Range;
  readonly lcp: Range;
  readonly tbt: Range;
  readonly cls: Range;
  readonly speedIndex: Range;
}

type RunLighthouse = (url: string, flags: Record<string, unknown>, config: Record<string, unknown>) => Promise<{ lhr: unknown } | undefined>;

/** Lighthouse is installed in scorecard/node_modules, not in the root package, so it is loaded by name at run time. */
async function loadLighthouse(): Promise<RunLighthouse> {
  const name = "lighthouse";
  return ((await import(name)) as { default: RunLighthouse }).default;
}

interface Audit {
  numericValue?: number;
}
interface Lhr {
  categories: Record<string, { score: number | null }>;
  audits: Record<string, Audit>;
}

export async function measureLighthouse(port: number, origin: string, urls: readonly string[], runs: number): Promise<{ pages: LighthousePage[]; raw: unknown[] }> {
  const pages: LighthousePage[] = [];
  const raw: unknown[] = [];
  const lighthouse = await loadLighthouse();
  for (const url of urls) {
    const samples: Lhr[] = [];
    for (let run = 0; run < runs; run += 1) {
      const result = await lighthouse(
        origin + url,
        { port, output: "json", logLevel: "error", onlyCategories: ["performance", "accessibility"] },
        {
          extends: "lighthouse:default",
          settings: {
            formFactor: "mobile",
            screenEmulation: { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false },
            throttlingMethod: "simulate",
            throttling: { rttMs: THROTTLING.rttMs, throughputKbps: THROTTLING.throughputKbps, cpuSlowdownMultiplier: THROTTLING.cpuSlowdownMultiplier, requestLatencyMs: 0, downloadThroughputKbps: 0, uploadThroughputKbps: 0 },
          },
        },
      );
      if (result === undefined) throw new Error(`Lighthouse returned nothing for ${url}`);
      samples.push(result.lhr as unknown as Lhr);
    }
    const audit = (id: string, scale = 1, digits = 0): Range => {
      const range = rangeOf(samples.map((lhr) => (lhr.audits[id]?.numericValue ?? 0) * scale));
      return { min: round(range.min, digits), median: round(range.median, digits), max: round(range.max, digits) };
    };
    const score = (id: string): Range => {
      const range = rangeOf(samples.map((lhr) => (lhr.categories[id]?.score ?? 0) * 100));
      return { min: round(range.min), median: round(range.median), max: round(range.max) };
    };
    pages.push({
      url,
      runs,
      performance: score("performance"),
      accessibility: score("accessibility"),
      fcp: audit("first-contentful-paint"),
      lcp: audit("largest-contentful-paint"),
      tbt: audit("total-blocking-time"),
      cls: audit("cumulative-layout-shift", 1, 3),
      speedIndex: audit("speed-index"),
    });
    raw.push({ url, runs: samples.map((lhr) => ({ categories: lhr.categories, audits: Object.fromEntries(["first-contentful-paint", "largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift", "speed-index"].map((id) => [id, lhr.audits[id]])) })) });
  }
  return { pages, raw };
}
