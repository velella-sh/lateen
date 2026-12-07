import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import * as visual from "../visual/index.ts";
import type { VisualRegressionReport } from "../visual/index.ts";

const root = new URL("../", import.meta.url);
const fixture = (name: string): string => readFileSync(new URL(`../fixtures/visual-regression-contract/${name}`, import.meta.url), "utf8");
const manifest = JSON.parse(fixture("manifest.json")) as { version: 1; pass: string; fail: string };
const passFixture = JSON.parse(fixture(manifest.pass)) as VisualRegressionReport;
const failFixture = JSON.parse(fixture(manifest.fail)) as VisualRegressionReport;
const schema = JSON.parse(readFileSync(new URL("../schema/visual-regression-contract-report.schema.json", import.meta.url), "utf8")) as object;
const validate = new Ajv2020({ strict: false }).compile(schema);
const contract = visual as unknown as {
  readonly VISUAL_REGRESSION_RULES: readonly { readonly id: string }[];
  visualRegressionMarkdown(report: VisualRegressionReport): string;
};
const check = (options: unknown) => visual.visualCheck(options as Parameters<typeof visual.visualCheck>[0]);
const withReport = (result: Awaited<ReturnType<typeof visual.visualCheck>>) => result as Awaited<ReturnType<typeof visual.visualCheck>> & {
  readonly report: VisualRegressionReport;
  readonly markdown: string;
};

const hasChromium = await (async (): Promise<boolean> => {
  try {
    await (await visual.launchChromium()).close();
    return true;
  } catch {
    return false;
  }
})();
const skip = hasChromium ? false : "Chromium is not installed (npx playwright install chromium)";

test("the specification, stable rules and pass/fail fixtures describe the same contract", () => {
  const spec = readFileSync(new URL("../spec/visual-regression-contract/v1.md", import.meta.url), "utf8");
  assert.ok(Array.isArray(contract.VISUAL_REGRESSION_RULES), "the public rule list exists");
  const defined = [...spec.matchAll(/\*\*(VRC-\d{3})/g)].map((match) => match[1]);
  const ids = contract.VISUAL_REGRESSION_RULES.map((rule) => rule.id);
  assert.deepEqual([...new Set(defined)].sort(), [...ids].sort());
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(manifest.version, 1);
  assert.match(spec, /not a standard/i);
  assert.match(spec, /320 CSS-pixel/);
  assert.match(spec, /document\.fonts\.ready/);
});

test("pass and fail fixtures satisfy the schema and render equivalent safe Markdown", () => {
  for (const report of [passFixture, failFixture]) {
    assert.equal(validate(report), true, JSON.stringify(validate.errors));
    const markdown = contract.visualRegressionMarkdown(report);
    assert.match(markdown, /visual-regression-contract\/v1/);
    assert.match(markdown, new RegExp(report.cases[0]?.name ?? "missing"));
    if (report.status === "fail") assert.match(markdown, /side-by-side/);
  }
  const hostile = "<script>alert(1)</script> | next\nline";
  const report = { ...passFixture, cases: [{ ...passFixture.cases[0]!, page: hostile, name: hostile }] };
  const markdown = contract.visualRegressionMarkdown(report);
  assert.doesNotMatch(markdown, /<script>/i);
  assert.ok(markdown.includes("\\| next line"));
  assert.throws(() => contract.visualRegressionMarkdown({ ...passFixture, reportVersion: 2 } as unknown as VisualRegressionReport), /unsupported visual regression/);
});

test("local request matching does not trust an origin lookalike", () => {
  const origin = "http://127.0.0.1:4321";
  assert.equal(visual.isLocalRequest(`${origin}/asset.css`, origin), true);
  assert.equal(visual.isLocalRequest(`${origin}.evil.example/asset.css`, origin), false);
  assert.equal(visual.isLocalRequest(`${origin}.evil.example@evil.example/asset.css`, origin), false);
});

test("bad contract input fails before a browser starts", async () => {
  const dir = mkdtempSync(join(tmpdir(), "visual-contract-input-"));
  try {
    const baselines = join(dir, "baselines");
    await assert.rejects(() => check({ site: dir, pages: [{ name: "", path: "/" }], baselines }), /non-empty name/);
    await assert.rejects(() => check({ site: dir, pages: [{ name: "remote", path: "//evil.example/" }], baselines }), /exactly one "\/"/);
    await assert.rejects(() => check({ site: dir, pages: [{ name: "bad", path: "/", direction: "sideways" }], baselines }), /direction/);
    await assert.rejects(() => check({ site: dir, pages: [{ name: "bad", path: "/", viewport: { width: 0, height: 900 } }], baselines }), /positive integers/);
    await assert.rejects(() => check({ site: dir, pages: [{ name: "bad", path: "/", javaScript: "no" }], baselines }), /javaScript must be a boolean/);
    await assert.rejects(() => check({ site: dir, pages: [{ name: "bad", path: "/", forcedColors: "yes" }], baselines }), /forcedColors must be a boolean/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("an independent site records scenarios and reports a real diff with portable evidence", { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "visual-contract-"));
  const site = join(dir, "site");
  const baselines = join(dir, "baselines");
  const out = join(dir, "out");
  try {
    mkdirSync(site, { recursive: true });
    copyFileSync(new URL("../fonts/manrope/manrope-latin-400-normal.woff2", import.meta.url), join(site, "font.woff2"));
    const html = (color: string): string => `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
      @font-face{font-family:ContractFont;src:url('/font.woff2') format('woff2');font-display:block}
      @font-face{font-family:UnusedFont;src:url('/missing.woff2') format('woff2');font-display:block}
      :root{color-scheme:light}:root[data-theme=dark]{color-scheme:dark;background:#111;color:#eee}
      body{margin:0;font:16px ContractFont,sans-serif}main{padding:24px}.block{width:240px;height:120px;background:${color}}
      @media print{nav{display:none}}
    </style></head><body><nav><a href="/">Home</a></nav><main><h1>Independent site</h1><div class="block"></div><p>Stable text.</p></main></body></html>`;
    const home = join(site, "index.html");
    writeFileSync(home, html("#36c"));
    const pages = [
      { name: "home", path: "/", javaScript: false },
      { name: "home-rtl-dark", path: "/", viewport: "mobile", direction: "rtl", scheme: "dark" },
      { name: "home-reflow", path: "/", viewport: { width: 320, height: 900 }, forcedColors: true },
      { name: "home-print", path: "/", media: "print" },
    ];
    const updated = withReport(await check({ site, pages, baselines, out, update: true }));
    assert.equal(updated.ok, true);
    assert.equal(updated.report.status, "pass");
    assert.deepEqual(updated.report.summary, { pass: 0, fail: 0, missing: 0, updated: 4 });
    assert.equal(validate(updated.report), true, JSON.stringify(validate.errors));
    assert.equal(updated.report.environment.browser, "chromium");
    assert.ok(updated.report.environment.browserVersion.length > 0);
    assert.ok(updated.report.environment.playwrightVersion.length > 0);
    assert.equal(updated.report.cases[0]?.javaScript, false);
    assert.equal(updated.report.cases[1]?.direction, "rtl");
    assert.equal(updated.report.cases[1]?.scheme, "dark");
    assert.deepEqual(updated.report.cases[2]?.viewport, { name: "320x900", width: 320, height: 900 });
    assert.equal(updated.report.cases[2]?.forcedColors, true);
    assert.equal(updated.report.cases[3]?.media, "print");
    assert.ok(updated.report.cases.every((entry) => entry.fonts.includes("ContractFont")));
    assert.ok(updated.report.cases.every((entry) => !entry.fonts.includes("UnusedFont")));
    assert.doesNotMatch(JSON.stringify(updated.report), new RegExp(dir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));

    const passed = withReport(await check({ site, pages, baselines, out }));
    assert.equal(passed.ok, true);
    assert.equal(passed.report.status, "pass");
    assert.deepEqual(passed.report.summary, { pass: 4, fail: 0, missing: 0, updated: 0 });
    assert.match(passed.markdown, /4 passed/);

    writeFileSync(home, html("#c33"));
    const failed = withReport(await check({ site, pages, baselines, out }));
    assert.equal(failed.ok, false);
    assert.equal(failed.report.status, "fail");
    const changed = failed.report.cases.find((entry) => entry.page === "home");
    assert.equal(changed?.status, "fail");
    assert.ok((changed?.changedShare ?? 0) > 0);
    for (const kind of ["current", "baseline", "before", "after", "diff", "side-by-side"] as const) {
      const artifact: VisualRegressionReport["cases"][number]["artifacts"][number] | undefined = changed?.artifacts.find((candidate) => candidate.kind === kind);
      assert.ok(artifact, `${kind} evidence is named`);
      const file: string = kind === "baseline" ? join(baselines, artifact.path) : join(out, artifact.path);
      assert.equal(existsSync(file), true, `${kind} evidence exists`);
    }
    assert.match(failed.markdown, /side-by-side/);
    assert.equal(validate(failed.report), true, JSON.stringify(validate.errors));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
