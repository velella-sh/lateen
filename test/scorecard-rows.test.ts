import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium, type Browser } from "playwright";
import { measureNoJs } from "../scorecard/measures/no-js.ts";
import { measureRtl } from "../scorecard/measures/rtl.ts";
import { serve, type Server } from "../scorecard/serve.ts";

const prose = "Lateen documents are plain HTML first. ".repeat(20);
const links = '<a href="/a/">A</a><a href="/b/">B</a><a href="/c/">C</a>';

const PAGES: Record<string, string> = {
  "good/index.html": `<!doctype html><html lang="en"><body><a href="#main">Skip to content</a><nav>${links}</nav><form role="search"><input type="search"></form><main id="main"><h1>T</h1><p>${prose}</p></main></body></html>`,
  "bare/index.html": `<!doctype html><html lang="en"><body><div id="app"></div><script>document.getElementById("app").textContent="${prose}"</script></body></html>`,
  "fa-good/index.html": `<!doctype html><html lang="fa" dir="rtl"><body><nav style="position:absolute;right:0;width:200px">${links}</nav><main><p>متن فارسی</p><pre style="direction:ltr">code</pre></main></body></html>`,
  "fa-bad/index.html": `<!doctype html><html lang="en"><body><nav style="position:absolute;left:0;width:200px">${links}</nav><main><p>متن</p><div style="width:3000px">wide</div></main></body></html>`,
};

let dir: string;
let server: Server;
let browser: Browser;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), "rows-"));
  for (const [file, html] of Object.entries(PAGES)) {
    mkdirSync(join(dir, file, ".."), { recursive: true });
    writeFileSync(join(dir, file), html);
  }
  server = await serve(dir);
  browser = (await chromium.launch().catch(() => undefined)) as Browser;
});

after(async () => {
  await browser?.close();
  await server?.close();
  rmSync(dir, { recursive: true, force: true });
});

const skip = (): boolean => browser === undefined;

const byId = (rows: readonly { id: string; ok: boolean }[]) => Object.fromEntries(rows.map((row) => [row.id, row.ok]));

test("a page that works without JavaScript passes every no-JS row", async (t) => {
  if (skip()) return t.skip("Chromium is not installed (npx playwright install chromium)");
  const { rows } = await measureNoJs(browser, server.url, ["/good/"]);
  assert.deepEqual(byId(rows), { content: true, navigation: true, search: true, "skip-link": true });
});

test("a page that needs a script to show its text fails the no-JS rows, and the failure is published", async (t) => {
  if (skip()) return t.skip("Chromium is not installed (npx playwright install chromium)");
  const { rows, raw } = await measureNoJs(browser, server.url, ["/bare/"]);
  assert.deepEqual(byId(rows), { content: false, navigation: false, search: false, "skip-link": false });
  assert.equal(raw[0]?.url, "/bare/");
});

test("a right-to-left page with the sidebar on the right passes every RTL row", async (t) => {
  if (skip()) return t.skip("Chromium is not installed (npx playwright install chromium)");
  const { rows } = await measureRtl(browser, server.url, ["/fa-good/"]);
  assert.ok(rows.every((row) => row.ok), JSON.stringify(rows));
});

test("a left-to-right page with the sidebar on the left and sideways scrolling fails the RTL rows", async (t) => {
  if (skip()) return t.skip("Chromium is not installed (npx playwright install chromium)");
  const { rows } = await measureRtl(browser, server.url, ["/fa-bad/"]);
  assert.deepEqual(byId(rows), { direction: false, language: false, "sidebar-side": false, "no-overflow": false, "code-ltr": true });
});
