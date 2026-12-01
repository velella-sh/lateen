// A small, valid scorecard report for the tests: two sites, with Lateen behind on JavaScript so the
// "where Lateen is behind" list has something to say. It is test data, not a measurement.
export interface FixtureOptions {
  readonly sites?: readonly string[];
}

const impacts = (value: number) => ({ minor: 0, moderate: 0, serious: value, critical: 0 });
const range = (median: number) => ({ min: Math.max(0, median - 1), median, max: median + 1 });
const row = (id: string, ok: boolean) => ({ id, label: `Check ${id}`, ok, checked: `What ${id} checks`, seen: ok ? "as expected" : "not as expected" });

function site(name: string, label: string, js: number, rtlOk: boolean) {
  return {
    name,
    label,
    theme: `the default ${name} theme`,
    versions: [{ package: name === "lateen" ? "@velella/lateen" : `${name}-core`, version: "1.2.3" }],
    axe: { pages: 20, rules: impacts(name === "lateen" ? 0 : 2), nodes: impacts(name === "lateen" ? 0 : 5), raw: `raw/${name}/axe.json` },
    size: {
      pages: [{ url: "/en/01-index/", js: { raw: js * 3, gzip: js }, css: { raw: 9000, gzip: 3000 }, font: { raw: 4000, gzip: 4000 } }],
      mean: { js: { raw: js * 3, gzip: js }, css: { raw: 9000, gzip: 3000 }, font: { raw: 4000, gzip: 4000 } },
      raw: `raw/${name}/size.json`,
    },
    lighthouse: {
      pages: [{ url: "/en/01-index/", runs: 3, performance: range(96), accessibility: range(100), fcp: range(1200), lcp: range(1500), tbt: range(0), cls: range(0), speedIndex: range(1300) }],
      raw: `raw/${name}/lighthouse.json`,
    },
    noJs: { rows: [row("content", true), row("search", false)], raw: `raw/${name}/no-js.json` },
    rtl: { rows: [row("direction", true), row("sidebar-side", rtlOk)], raw: `raw/${name}/rtl.json` },
  };
}

/** A report that satisfies `schema/scorecard.schema.json`. */
export function fixtureReport(options: FixtureOptions = {}) {
  const names = options.sites ?? ["lateen", "other"];
  return {
    tool: "lateen/scorecard",
    version: 1,
    id: "1.2.3-abcdef0",
    commit: "abcdef0123456789abcdef0123456789abcdef01",
    date: "2026-11-30",
    tools: { node: "24.0.0", playwright: "1.65.1", axe: "4.14.1", lighthouse: "13.6.0", chromium: "159.0.0.0" },
    corpus: { pages: 20, english: 15, persian: 5 },
    lighthouse: { formFactor: "mobile", rttMs: 150, throughputKbps: 1638.4, cpuSlowdownMultiplier: 4, runs: 3, pages: ["01-index"] },
    sites: names.map((name) => (name === "lateen" ? site("lateen", "Lateen", 40000, true) : site(name, name.replace(/^./, (c) => c.toUpperCase()), 20000, false))),
  };
}
