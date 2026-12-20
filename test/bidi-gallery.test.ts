/// <reference lib="dom" />
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { AxeBuilder } from "@axe-core/playwright";
import { launchChromium, startServer } from "../visual/index.ts";
import { withCleanup } from "../scripts/runner-cleanup.ts";
import { root } from "./integration-helpers.ts";

const samples = [
  ["fa", "راهنمای پیکربندی", "بازگشت به گالری"],
  ["ar", "دليل الإعداد", "العودة إلى المعرض"],
  ["he", "מדריך הגדרות", "חזרה לגלריה"],
] as const;
const command = "npx mizzen build ./site --out ./dist";
const base = "/preview";

test("the gallery works from a clean Mizzen project using the packed theme", async (t) => {
  await withCleanup(async (cleanup) => {
    const browser = await launchChromium().catch(() => null);
    if (browser === null) return t.skip("Chromium is not installed (npx playwright install chromium)");
    cleanup.add(() => browser.close());

    const project = cleanup.tempDir("lateen-bidi-gallery-installed-");
    const packed = JSON.parse(execFileSync("npm", ["pack", "--json", "--pack-destination", project], { cwd: root, encoding: "utf8" })) as Record<string, { filename: string }>;
    const [tarball] = Object.values(packed);
    assert.ok(tarball, "npm pack names its tarball");
    const { filename } = tarball;
    writeFileSync(join(project, "package.json"), '{"private":true,"type":"module"}\n');
    execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", join(project, filename)], { cwd: project });
    const site = join(project, "site");
    mkdirSync(site);
    for (const name of ["bidi-gallery", "bidi-gallery.md", "bidi-profile.md"]) {
      cpSync(join(root, "site", name), join(site, name), { recursive: true });
    }
    writeFileSync(join(site, "mizzen.yml"), `title: Gallery fixture\nlang: en\nbase: ${base}\nurl: https://example.com\n`);
    writeFileSync(join(site, "index.md"), "---\ntitle: Unrelated page\nlayout: doc\n---\n\nPlain documentation.\n");
    const out = join(project, "out");
    execFileSync(process.execPath, [join(root, "node_modules/.bin/mizzen"), "build", site, "--theme", join(project, "node_modules/@velella/lateen"), "--out", out], { cwd: project });
    const server = await startServer(out, base);
    cleanup.add(() => server.close());
    const gallery = `${server.url}${base}/bidi-gallery/`;

    const staticContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
    const page = await staticContext.newPage();
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    assert.equal((await page.goto(`${server.url}${base}/`))?.status(), 200);
    assert.ok(requests.every((url) => !url.includes("/bidi-gallery/")));
    assert.equal((await page.goto(gallery))?.status(), 200);
    assert.equal(await page.locator("main a[download]").count(), 6);
    assert.equal(await page.locator("main a").evaluateAll((links) => links.every((link) => ["http:", "https:"].includes(new URL((link as HTMLAnchorElement).href).protocol))), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement?.tagName), "A");

    const enhanced = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] });
    const interactive = await enhanced.newPage();
    for (const [lang, heading, back] of samples) {
      const sample = `${gallery}${lang}/`;
      const link = page.locator(`main a[href="./${lang}/"]`);
      assert.equal(await link.evaluate((element: HTMLAnchorElement) => element.href), sample);
      for (const theme of ["light", "dark"]) {
        const image = page.locator(`a[download] img[src$="${lang}/${theme}.webp"]`);
        assert.deepEqual(await image.evaluate((element: HTMLImageElement) => [element.naturalWidth, element.naturalHeight]), [900, 650]);
        const link = image.locator("..");
        assert.equal(await link.evaluate((element: HTMLAnchorElement) => element.href), `${sample}${theme}.webp`);
        const response = await page.request.get(`${sample}${theme}.webp`);
        assert.equal(response.status(), 200);
        assert.equal((await response.body()).toString("ascii", 8, 12), "WEBP");
      }

      await page.goto(sample);
      assert.deepEqual(await page.locator("html").evaluate((html) => [html.getAttribute("lang"), html.getAttribute("dir")]), [lang, "rtl"]);
      assert.equal(await page.locator("main h1").textContent(), heading);
      assert.equal(await page.locator("main table").evaluate((table) => getComputedStyle(table).direction), "rtl");
      assert.deepEqual(await page.locator("main tbody code").allTextContents(), ["path", "config/site.yml", "version", "v0.2.9"]);
      assert.equal((await page.locator("main pre code").textContent())?.trim(), command);
      assert.equal(await page.locator("main code").evaluateAll((elements) => elements.every((element) => {
        const style = getComputedStyle(element);
        return style.direction === "ltr" && style.unicodeBidi.includes("isolate");
      })), true);
      const arrow = page.locator('main [data-icon="arrow-left"]');
      assert.equal(await arrow.locator("svg").getAttribute("aria-hidden"), "true");
      assert.equal(await arrow.locator("svg").evaluate((element) => getComputedStyle(element).transform), "matrix(-1, 0, 0, 1, 0, 0)");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
      await page.emulateMedia({ media: "print", forcedColors: "active", reducedMotion: "reduce" });
      assert.equal(await page.locator("main table").isVisible(), true);
      assert.equal(await page.locator("main pre").isVisible(), true);
      await page.emulateMedia({ media: "screen", forcedColors: "none" });
      await page.getByRole("link", { name: back }).click();
      assert.equal(page.url(), gallery);

      await interactive.goto(sample);
      await interactive.evaluate(() => navigator.clipboard.writeText(""));
      const copy = interactive.locator("main .code-copy");
      await copy.focus();
      await copy.press("Enter");
      await interactive.locator("main .code-copy-status:not(:empty)").waitFor({ state: "attached" });
      assert.equal((await interactive.evaluate(() => navigator.clipboard.readText())).trim(), command);
      assert.deepEqual((await new AxeBuilder({ page: interactive }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((issue) => issue.id), []);
    }
    assert.equal((await page.request.get(`${gallery}unknown/`)).status(), 404);
    assert.equal((await page.request.get(`${gallery}fa/missing.webp`)).status(), 404);
  });
});
