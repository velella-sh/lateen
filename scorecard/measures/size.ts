// Shipped bytes: every script, stylesheet and font a page requests when it loads, counted as the raw
// body and as gzip at level 9, which is what a server with compression would send. Only requests to the
// site's own origin count, and the page's own HTML is not counted: the corpus is the same for every tool.
import { gzipSync } from "node:zlib";
import type { Browser } from "playwright";

export interface Bytes {
  raw: number;
  gzip: number;
}
export interface PageSize {
  readonly url: string;
  readonly js: Bytes;
  readonly css: Bytes;
  readonly font: Bytes;
}
export interface SizeMeasure {
  readonly pages: readonly PageSize[];
  readonly mean: { readonly js: Bytes; readonly css: Bytes; readonly font: Bytes };
}

const zero = (): Bytes => ({ raw: 0, gzip: 0 });

export function kindOf(resourceType: string, url: string): "js" | "css" | "font" | undefined {
  if (resourceType === "script") return "js";
  if (resourceType === "stylesheet") return "css";
  if (resourceType === "font") return "font";
  const path = new URL(url).pathname;
  if (/\.m?js$/.test(path)) return "js";
  if (/\.css$/.test(path)) return "css";
  if (/\.(woff2?|ttf|otf)$/.test(path)) return "font";
  return undefined;
}

export async function measureSize(browser: Browser, origin: string, urls: readonly string[]): Promise<SizeMeasure> {
  const pages: PageSize[] = [];
  for (const url of urls) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
    const page = await context.newPage();
    const size = { js: zero(), css: zero(), font: zero() };
    const pending: Promise<void>[] = [];
    page.on("response", (response) => {
      if (!response.url().startsWith(origin) || response.status() >= 400) return;
      const kind = kindOf(response.request().resourceType(), response.url());
      if (kind === undefined) return;
      pending.push(
        response.body().then(
          (body) => {
            size[kind].raw += body.length;
            size[kind].gzip += gzipSync(body, { level: 9 }).length;
          },
          () => undefined,
        ),
      );
    });
    await page.goto(origin + url, { waitUntil: "networkidle" });
    await Promise.all(pending);
    pages.push({ url, ...size });
    await context.close();
  }
  const mean = (kind: "js" | "css" | "font"): Bytes => ({
    raw: Math.round(pages.reduce((sum, page) => sum + page[kind].raw, 0) / pages.length),
    gzip: Math.round(pages.reduce((sum, page) => sum + page[kind].gzip, 0) / pages.length),
  });
  return { pages, mean: { js: mean("js"), css: mean("css"), font: mean("font") } };
}
