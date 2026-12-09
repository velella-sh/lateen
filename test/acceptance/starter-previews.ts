import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import type { Browser } from "playwright";
import { listStarters } from "../../scripts/check-starters.ts";
import { startServer } from "../../visual/index.ts";
import type { CaseResult } from "./ledger.ts";

export const STARTER_CASE = "starter-live-previews";

// Each term occurs in the demo's own indexed content, so a result from another project cannot pass.
const queries: Record<string, string> = {
  api: "buoy", blog: "tide", changelog: "tidewater", data: "driftwood",
  docs: "sandbar", mixed: "juniper", report: "tidemark",
};
const feeds = {
  blog: { "blog/feed.xml": /<feed\b/ },
  changelog: { "feed/": /Most recent|most recent/ },
  data: { "feeds/kit-updates.xml": /<feed\b/, "feeds/kit-updates.rss.xml": /<rss\b/, "feeds/kit-updates.json": /jsonfeed.org/ },
};

export async function runStarterPreviews(browser: Browser, root: string, project: string): Promise<CaseResult> {
  const theme = join(project, "node_modules/@velella/lateen");
  const mizzen = join(project, "node_modules/.bin/mizzen");
  const build = (...args: string[]): void => {
    execFileSync(mizzen, args, { cwd: project, encoding: "utf8", timeout: 60_000 });
  };
  try {
    const sources = join(theme, "starters");
    const names = listStarters(sources);
    assert.deepEqual(names, Object.keys(queries).sort(), "installed starter inventory");
    const dist = join(project, "starter-sites");
    for (const name of names) {
      const source = join(project, `my-${name}`);
      const manifest = JSON.parse(readFileSync(join(sources, name, "starter.json"), "utf8")) as {
        languages?: { optional: { code: string; prefix: string }[] };
      };
      const languages = manifest.languages?.optional ?? [];
      build("init", `my-${name}`, "--theme", "node_modules/@velella/lateen", "--starter", name);
      const out = join(dist, name);
      mkdirSync(out, { recursive: true });
      build("build", source, "--out", out);
      const server = await startServer(out, "");
      const page = await browser.newPage();
      try {
        const home = await page.goto(server.url);
        assert.ok(home?.ok(), `${name}: home`);
        const href = await page.locator("main a[href]").evaluateAll((links) =>
          links.map((link) => (link as HTMLAnchorElement).href).find((url) => {
            const target = new URL(url);
            return target.origin === location.origin && target.pathname.endsWith("/") && target.pathname !== location.pathname;
          }),
        );
        assert.ok(href, `${name}: internal link`);
        assert.ok((await page.goto(href))?.ok(), `${name}: ${href}`);
        await page.goto(server.url);
        await page.locator('[data-search-open]').first().click({ timeout: 5_000 });
        await page.locator('[data-search-input]').fill(queries[name]!);
        await page.locator('dialog [data-search-results] .search-result-link').first().waitFor({ timeout: 10_000 });
        for (const { code, prefix } of languages) {
          assert.ok((await page.goto(`${server.url}${prefix}/`))?.ok(), `${name}: ${code}`);
          assert.equal(await page.locator("html").getAttribute("lang"), code);
          assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
        }
        for (const [path, pattern] of Object.entries(feeds[name as keyof typeof feeds] ?? {})) {
          const response = await page.request.get(`${server.url}/${path}`);
          assert.ok(response.ok(), `${name}: ${path}`);
          assert.match(await response.text(), pattern);
        }
        assert.ok((await page.goto(`${server.url}/404.html`))?.ok(), `${name}: 404 document`);
        await page.locator("main h1").first().waitFor({ timeout: 5_000 });
        assert.equal((await page.request.get(`${server.url}/missing-starter-page/`)).status(), 404);
      } catch (error) {
        throw new Error(`${name}: ${String(error)}`);
      } finally {
        await page.close();
        await server.close();
      }
    }

    const docs = join(project, "starter-catalogue");
    build("build", join(root, "site"), "--theme", theme, "--out", docs);
    const server = await startServer(docs, "/lateen");
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 800 }, forcedColors: "active", reducedMotion: "reduce" });
    try {
      const context = await browser.newContext();
      try {
        const accessible = await context.newPage();
        await accessible.goto(`${server.url}/lateen/starters/`);
        const results = await new AxeBuilder({ page: accessible }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        assert.deepEqual(results.violations.map(({ id }) => id), [], "catalogue accessibility violations");
      } finally {
        await context.close();
      }
      assert.ok((await page.goto(`${server.url}/lateen/starters/`))?.ok());
      for (const name of names) {
        const image = page.getByRole("img", { name: `Homepage of the ${name} starter` });
        await image.scrollIntoViewIfNeeded();
        assert.ok(await image.evaluate((element: HTMLImageElement) => element.decode().then(() => element.naturalWidth > 0)));
        const link = page.getByRole("link", { name: `Open the ${name} live demo` });
        assert.equal(await link.getAttribute("href"), `https://velella.sh/lateen/starters/${name}/`);
        const summary = page.getByText(`View the ${name} configuration`, { exact: true });
        await summary.focus();
        await page.keyboard.press("Enter");
        const details = page.locator("details[open]").filter({ has: summary });
        const config = readFileSync(join(sources, name, "mizzen.yml"), "utf8").trimEnd();
        assert.equal((await details.locator("pre code").textContent())?.trimEnd(), config);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "catalogue must reflow at 320px");
      await page.emulateMedia({ media: "print" });
      assert.ok(await page.getByRole("heading", { level: 1, name: "Starters" }).isVisible());
    } finally {
      await page.close();
      await server.close();
    }
    return { name: STARTER_CASE, ok: true };
  } catch (error) {
    return { name: STARTER_CASE, ok: false, error: String(error) };
  }
}
