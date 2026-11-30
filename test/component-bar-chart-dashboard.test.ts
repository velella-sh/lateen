import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { ComponentProps } from "@velella/mizzen/contracts";
import { renderToString } from "preact-render-to-string";
import barChart, { LIMIT_CLASS, MAX_CATEGORIES, MAX_SERIES } from "../components/bar-chart/index.ts";
import { clampTo, fixedDomainOf, formatOf, formatValue, referencesOf, safeHref } from "../components/chart-data/format.ts";
import lineChart from "../components/line-chart/index.ts";
import stackedBar from "../components/stacked-bar/index.ts";
import { contrast, parseHex } from "../src/color.ts";

const rows = (count: number, fields: readonly string[]) =>
  Array.from({ length: count }, (_, i) => ({
    id: `r${i}`,
    group: `Group ${i}`,
    link: `#row-r${i}`,
    ...Object.fromEntries(fields.map((field, k) => [field, 0.5 + ((i + k) % 5) / 12])),
  }));

function draw(component: (input: never) => unknown, props: Record<string, unknown>, data: unknown, page: object = {}): string {
  const input = { props, page: { lang: "en", ...page }, site: { data: { d: data }, collections: {} }, html: "" };
  return renderToString(component(input as unknown as ComponentProps<never> as never) as never);
}

const FIELDS = ["a", "b", "c"];

test("grouped bars draw one bar per series and keep every row in the table", () => {
  const html = draw(barChart, { from: "d", category: "group", value: "a,b,c" }, rows(4, FIELDS));
  assert.match(html, /bar-chart-grouped/);
  assert.equal((html.match(/class="bar-chart-bar bar-chart-series-\d"/g) ?? []).length, 12);
  assert.equal((html.match(/<th scope="row">/g) ?? []).length, 4);
  assert.equal((html.match(/class="bar-chart-swatch/g) ?? []).length, 3);
});

test("grouped bars stop at 24 categories and 8 series with a visible note", () => {
  const eight = ["a", "b", "c", "d", "e", "f", "g", "h"];
  assert.doesNotMatch(draw(barChart, { from: "d", category: "group", value: eight.join(",") }, rows(MAX_CATEGORIES, eight)), new RegExp(LIMIT_CLASS));
  const manyRows = draw(barChart, { from: "d", category: "group", value: "a,b" }, rows(MAX_CATEGORIES + 1, ["a", "b"]));
  assert.match(manyRows, new RegExp(`class="${LIMIT_CLASS}"`));
  assert.doesNotMatch(manyRows, /<svg/);
  const nine = [...eight, "i"];
  assert.equal(nine.length, MAX_SERIES + 1);
  assert.match(draw(barChart, { from: "d", category: "group", value: nine.join(",") }, rows(3, nine)), new RegExp(LIMIT_CLASS));
});

test("grouped bars carry a print pattern for every series", () => {
  const html = draw(barChart, { from: "d", category: "group", value: "a,b,c" }, rows(3, FIELDS));
  for (let n = 1; n <= 8; n++) assert.match(html, new RegExp(`pattern id="[^"]+-pattern-${n}"`));
  assert.match(html, /--chart-print-fill-1:url\(#[^)]+-pattern-1\)/);
  const print = readFileSync("styles/print.css", "utf8");
  const forced = readFileSync("styles/forced-colors.css", "utf8");
  for (let n = 1; n <= 8; n++) {
    assert.match(print, new RegExp(`\\.bar-chart-series-${n},[\\s\\S]*?fill: var\\(--chart-print-fill-${n}\\)`));
    assert.match(forced, new RegExp(`\\.bar-chart-series-${n},[\\s\\S]*?stroke-dasharray`));
  }
});

test("the eight series colours keep 3:1 contrast on the page in light and dark", () => {
  const tokens = readFileSync("styles/tokens.css", "utf8");
  const pair = (name: string) => {
    const m = new RegExp(`--${name}:\\s*light-dark\\((#[0-9a-f]{6}),\\s*(#[0-9a-f]{6})\\)`).exec(tokens);
    assert.ok(m, name);
    return [m[1]!, m[2]!] as const;
  };
  const surface = pair("color-surface");
  for (let n = 1; n <= 8; n++) {
    const colour = pair(`chart-cat-${n}`);
    for (const mode of [0, 1] as const) {
      assert.ok(contrast(parseHex(colour[mode])!, parseHex(surface[mode])!) >= 3, `series ${n} mode ${mode}`);
    }
  }
});

test("value formats, domains, reference lines and links are decided at build time", () => {
  assert.equal(formatValue("percent", "en", 0.875), "87.5%");
  assert.equal(formatValue("ratio", "en", 0.875), "0.88");
  assert.equal(formatOf("PERCENT"), "percent");
  assert.equal(formatOf("bogus"), "number");
  assert.deepEqual(fixedDomainOf("0,1"), { low: 0, high: 1 });
  assert.deepEqual(fixedDomainOf("-1..1"), { low: -1, high: 1 });
  assert.equal(fixedDomainOf("1,0"), undefined);
  assert.equal(fixedDomainOf("x,1"), undefined);
  assert.equal(clampTo({ low: 0, high: 1 }, 1.4), 1);
  assert.deepEqual(referencesOf("Floor=0.8, Target=0.9,=3,bad"), [{ label: "Floor", value: 0.8 }, { label: "Target", value: 0.9 }]);
  assert.equal(referencesOf("a=1,b=2,c=3,d=4,e=5").length, 4);
  assert.equal(safeHref("javascript:alert(1)"), undefined);
  assert.equal(safeHref("#row-a"), "#row-a");
});

test("a bar chart writes percent values, a fixed domain, reference lines, links and gaps", () => {
  const data = [{ id: "a", group: "Alpha", p: 0.93, link: "#row-a" }, { id: "b", group: "Beta", p: null, link: "#row-b" }];
  const html = draw(barChart, { from: "d", category: "group", value: "p", format: "percent", domain: "0,1", reference: "Floor=0.8", href: "link", missing: "Not measured" }, data);
  assert.match(html, />93%</);
  assert.match(html, /bar-chart-reference/);
  assert.match(html, />Floor 80%</);
  assert.match(html, /<a class="bar-chart-link" href="#row-a"/);
  assert.match(html, /Not measured/);
  assert.doesNotMatch(html, /javascript:/);
  const hostile = draw(barChart, { from: "d", category: "group", value: "p", href: "link" }, [{ id: "a", group: "A", p: 1, link: "javascript:alert(1)" }]);
  assert.doesNotMatch(hostile, /javascript:/);
});

test("stacked and line charts read the same format, domain, reference and missing options", () => {
  const line = draw(lineChart, { from: "d", category: "x", value: "y", format: "percent", domain: "0,1", reference: "Target=0.9" }, [{ id: "1", x: 1, y: 0.5 }, { id: "2", x: 2, y: 0.95 }]);
  assert.match(line, /line-chart-reference/);
  assert.match(line, />95%</);
  const stacked = draw(stackedBar, { from: "d", category: "c", series: "s", value: "v", format: "percent", missing: "Not measured" }, [
    { id: "1", c: "A", s: "x", v: 0.4 },
    { id: "2", c: "A", s: "y", v: null },
  ]);
  assert.match(stacked, /40%/);
  assert.match(stacked, /Not measured/);
});

test("grouped bars keep their labels and table in right-to-left pages", () => {
  const html = draw(barChart, { from: "d", category: "group", value: "a,b" }, rows(3, ["a", "b"]), { lang: "fa", dir: "rtl" });
  assert.match(html, /class="bar-chart-label"[^>]*dir="ltr"/);
  assert.equal((html.match(/<th scope="row">/g) ?? []).length, 3);
});
