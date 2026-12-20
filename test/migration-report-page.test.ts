import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "playwright";
import { snapshot } from "../scripts/migration-audit.ts";
import { migrationReport, SOURCES } from "../src/migration-report.ts";
import { build, root, serve } from "./integration-helpers.ts";

const read = (path: string) => readFileSync(join(root, path), "utf8");
const inventoryFile = read("site/_data/migration.json");
const auditPath = `_data/migration-audit/${snapshot}`;
const raw = (source: string) => read(`site/${auditPath}/${source}.json`);
const material = JSON.parse(raw("material"));
const nextra = JSON.parse(raw("nextra"));
const inventory = JSON.parse(inventoryFile);

test("the frozen corpus reproduces the official accuracy records and keeps gaps separate", () => {
  execFileSync(process.execPath, [join(root, "scripts/migration-audit.ts"), "--check"]);
  const report = migrationReport(inventory, { material, nextra }, snapshot);
  assert.ok(report);
  assert.deepEqual(report.counts, { automatic: 3, manual: 21, gap: 4, unknown: 0 });
  assert.deepEqual(report.entries.filter((entry) => entry.status === "automatic").map((entry) => entry.id), [
    "material-admonitions", "material-content-tabs", "nextra-callout",
  ]);
  assert.equal(report.entries.find(({ id }) => id === "nextra-tabs")?.status, "manual");
});

test("stale, missing, contradictory and unknown evidence cannot credit an automatic migration", () => {
  const bad = structuredClone(nextra);
  bad.accuracy.files.find((file: { source: string }) => file.source === "pages/nextra-callout.mdx").blocks[0].status = "manual";
  for (const [reports, date] of [
    [{ material: undefined, nextra: undefined }, snapshot],
    [{ material, nextra }, "2026-11-30"],
    [{ material, nextra }, "2026-12-32"],
  ] as const) assert.deepEqual(migrationReport(inventory, reports, date)?.counts, { automatic: 0, manual: 0, gap: 4, unknown: 24 });
  for (const report of [{ ...nextra, version: 99 }, bad, { ...nextra, files: [...nextra.files, ...nextra.files] }]) {
    const callout = migrationReport(inventory, { material, nextra: report }, snapshot)?.entries.find(({ id }) => id === "nextra-callout");
    assert.equal(callout?.status, "unknown");
    assert.equal(callout?.evidence, false);
  }
  assert.equal(migrationReport({ ...inventory, rows: [inventory.rows[0], inventory.rows[0]] }, { material, nextra }, snapshot), undefined);
});

const hostile = structuredClone(inventory);
hostile.rows[0].name = '<img src=x onerror="alert(1)">';
hostile.rows[0].url = "javascript:alert(1)";
hostile.rows[0].see = "//example.test";
hostile.rows[0].lateen.page = "/\\example.test";
const sample = read("fixtures/migration-report-page/report.md").replace("https://velella.sh/lateen/migrate/evidence/", "/migrate/evidence/");
const site = build("integration", process.env, {
  "migration-coverage.md": sample,
  "fa/migration-coverage.md": sample,
  "unsafe.md": sample.replace(`snapshot=${snapshot}`, "from=hostile").replace("/migrate/evidence/", "javascript:alert(1)"),
  "missing.md": sample.replace(`snapshot=${snapshot}`, "from=missing"),
  "_data/hostile.json": JSON.stringify(hostile),
  "_data/migration.json": inventoryFile,
  ...Object.fromEntries(SOURCES.map((source) => [`${auditPath}/${source}.json`, raw(source)])),
  ...Object.fromEntries(SOURCES.map((source) => {
    const file = `migrate/evidence/${snapshot}/${source}.md`;
    return [file, read(`site/${file}`)];
  })),
});

test("all examples and accuracy fragments resolve, data is escaped, and ordinary pages get no assets", () => {
  const doc = site.document("/migration-coverage/");
  const list = doc.querySelectorAll(".migration-report-list > li");
  assert.equal(list.length, 28);
  for (const item of list) {
    const links = [...item.querySelectorAll("a")];
    assert.equal(links.length, item.getAttribute("data-status") === "gap" ? 2 : 3);
    for (const link of links) {
      const [path, fragment] = link.getAttribute("href")!.split("#");
      assert.ok(site.document(path!).getElementById(fragment!), link.href);
    }
  }
  const unsafe = site.document("/unsafe/").querySelector(".migration-report-list > li[data-status=unknown]")!;
  assert.match(unsafe.textContent!, /<img src=x onerror="alert\(1\)">/);
  assert.equal(unsafe.querySelector("img, a"), null);
  assert.match(site.document("/missing/").body.textContent!, /Migration inventory is missing or invalid/);
  assert.match(site.html("/migration-coverage/"), /islands\/components\/migration-report-page\//);
  const normal = site.document("/guide/install/");
  assert.ok(!site.html("/guide/install/").includes("islands/components/migration-report-page/"));
  const styles = (page: Document) => [...page.querySelectorAll("link[rel=stylesheet]")].map((link) => site.file(link.getAttribute("href")!.slice(1)));
  assert.ok(styles(doc).some((css) => css.includes(".migration-report-page")));
  assert.ok(!styles(normal).some((css) => css.includes(".migration-report-page")));
});

test("RTL keyboard filtering, no-JS, forced colors, print and 400% reflow", async (context) => {
  const browser = await chromium.launch().catch(() => undefined);
  if (!browser) return context.skip("Chromium is not installed");
  try {
    const server = await serve(site.out);
    const path = `${server.url}/fa/migration-coverage/`;
    const viewport = { width: 320, height: 800 };
    const noJS = await browser.newPage({ javaScriptEnabled: false, viewport, reducedMotion: "reduce" });
    await noJS.goto(path);
    assert.equal(await noJS.locator(".migration-report-list li:visible").count(), 28);
    assert.equal(await noJS.locator(".migration-report-filters").isVisible(), false);
    assert.ok(await noJS.locator(".migration-report-page").evaluate((element) => element.scrollWidth <= element.clientWidth));

    const interactive = await browser.newContext({ viewport, colorScheme: "dark", reducedMotion: "reduce" });
    const page = await interactive.newPage();
    await page.goto(path);
    assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
    const source = page.locator("[data-filter=source]");
    const status = page.locator("[data-filter=status]");
    await source.waitFor({ state: "visible" });
    await source.focus();
    await source.press("Tab");
    assert.ok(await status.evaluate((element) => document.activeElement === element));
    await source.selectOption("nextra");
    await status.selectOption("automatic");
    assert.equal(await page.locator(".migration-report-list li:visible").count(), 1);
    assert.match(await page.locator(".migration-report-count").innerText(), /۱/);
    assert.match(await page.locator("[data-count=gap] dd").innerText(), /۴/);
    const results = await new AxeBuilder({ page }).include(".migration-report-page").analyze();
    assert.deepEqual(results.violations.map((violation) => violation.id), []);
    await page.emulateMedia({ forcedColors: "active" });
    assert.ok(await page.locator(".migration-report-status:visible").isVisible());
    await page.emulateMedia({ media: "print" });
    assert.equal(await page.locator(".migration-report-list li:visible").count(), 28);
  } finally {
    await browser.close();
  }
});
