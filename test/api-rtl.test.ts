import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";
import { chromium, type Browser } from "playwright";
import { build, serve } from "./integration-helpers.ts";

let browser: Browser | undefined;
try {
  browser = await chromium.launch();
} catch {
  browser = undefined;
}
const skip = browser === undefined ? "Chromium is not installed (npx playwright install chromium)" : false;
after(async () => browser?.close());

const config = readFileSync(new URL("../fixtures/api-reference/mizzen.yml", import.meta.url), "utf8");
const routes = ["/reference/createWidget/", "/reference/ping/", "/reference/"];

for (const lang of ["en", "fa", "ar"]) {
  test(`the API reference has no sideways scroll at 375px in ${lang}`, { skip }, async () => {
    const site = build("api-reference", process.env, { "mizzen.yml": config.replace(/^lang: .+$/m, `lang: ${lang}`) });
    const server = await serve(site.out);
    const page = await (browser as Browser).newPage({ viewport: { width: 375, height: 800 } });
    try {
      for (const route of routes) {
        await page.goto(`${server.url}${route}`);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          true,
          `${lang} ${route} overflows at 375px`,
        );
      }
    } finally {
      await page.close();
    }
  });
}

test("in Persian and Arabic paths, field names and samples stay left to right while the page mirrors", { skip }, async () => {
  for (const lang of ["fa", "ar"]) {
    const site = build("api-reference", process.env, { "mizzen.yml": config.replace(/^lang: .+$/m, `lang: ${lang}`) });
    const server = await serve(site.out);
    const page = await (browser as Browser).newPage({ viewport: { width: 1440, height: 900 } });
    try {
      await page.goto(`${server.url}/reference/createWidget/`);
      assert.equal(await page.evaluate(() => document.documentElement.dir), "rtl");
      const dirs = await page.evaluate(() => ({
        path: getComputedStyle(document.querySelector(".api-reference-path") as Element).direction,
        sample: getComputedStyle(document.querySelector(".api-reference-samples pre") as Element).direction,
        field: getComputedStyle(document.querySelector(".api-reference-table code") as Element).direction,
      }));
      assert.deepEqual(dirs, { path: "ltr", sample: "ltr", field: "ltr" }, lang);
      // The tab list starts at the reading edge: the first tab sits right of the second.
      const tabs = page.locator(".api-reference-samples [role=tab]");
      await tabs.first().waitFor();
      const [first, second] = await tabs.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().left));
      assert.ok((first ?? 0) > (second ?? 0), `${lang} tabs follow the reading edge`);
    } finally {
      await page.close();
    }
  }
});
