// The no-JavaScript rows: the same pages opened with JavaScript turned off. Each row is a plain check on
// the page a reader would see, and a row that fails is published as a failure.
import type { Browser } from "playwright";

export interface Row {
  id: string;
  label: string;
  ok: boolean;
  checked: string;
  seen: string;
}

export interface RowsMeasure {
  readonly rows: readonly Row[];
  readonly raw: readonly { url: string; rows: readonly Row[] }[];
}

/** Merges per-page rows into one row each: a row passes only when it passed on every page. */
export function mergeRows(perPage: readonly { url: string; rows: readonly Row[] }[]): Row[] {
  const first = perPage[0];
  if (first === undefined) return [];
  return first.rows.map((row) => {
    const same = perPage.map((page) => page.rows.find((candidate) => candidate.id === row.id)).filter((candidate): candidate is Row => candidate !== undefined);
    const failed = same.filter((candidate) => !candidate.ok);
    return { ...row, ok: failed.length === 0, seen: failed.length === 0 ? row.seen : `${failed.length} of ${same.length} pages failed: ${(failed[0] as Row).seen}` };
  });
}

export async function measureNoJs(browser: Browser, origin: string, urls: readonly string[]): Promise<RowsMeasure> {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 800 } });
  const perPage: { url: string; rows: Row[] }[] = [];
  try {
    for (const url of urls) {
      const page = await context.newPage();
      await page.goto(origin + url, { waitUntil: "load" });
      const facts = await page.evaluate(() => {
        const visible = (element: Element): boolean => {
          const box = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          return box.width > 0 && box.height > 0 && style.visibility !== "hidden" && style.display !== "none";
        };
        const main = document.querySelector("main") ?? document.body;
        const text = (main.textContent ?? "").replace(/\s+/g, " ").trim();
        const headings = [...document.querySelectorAll("h1, h2")].filter(visible).length;
        const internal = [...document.querySelectorAll("nav a[href], aside a[href]")].filter((link) => {
          const href = link.getAttribute("href") ?? "";
          return href !== "" && !href.startsWith("#") && !/^[a-z]+:/i.test(href);
        });
        const search = [...document.querySelectorAll("input[type=search], form[role=search], form[action*=search], [role=search]")].filter(visible);
        const skip = [...document.querySelectorAll("a[href^='#']")].find((link) => /skip|پرش|main|content/i.test(`${link.textContent} ${link.getAttribute("href")}`));
        return { textLength: text.length, headings, navLinks: internal.length, search: search.length, skip: skip !== undefined };
      });
      perPage.push({
        url,
        rows: [
          { id: "content", label: "The page text is in the HTML", ok: facts.textLength >= 400 && facts.headings >= 1, checked: "At least 400 characters of text and a heading in the main area with scripts off", seen: `${facts.textLength} characters, ${facts.headings} visible headings` },
          { id: "navigation", label: "Navigation links work", ok: facts.navLinks >= 3, checked: "At least three links to other pages inside a nav or sidebar with scripts off", seen: `${facts.navLinks} links` },
          { id: "search", label: "Search is usable", ok: facts.search > 0, checked: "A visible search form or search input that needs no script", seen: facts.search > 0 ? `${facts.search} search controls` : "no search control is visible" },
          { id: "skip-link", label: "A skip link is present", ok: facts.skip, checked: "A link to the main content for keyboard readers", seen: facts.skip ? "present" : "absent" },
        ],
      });
      await page.close();
    }
  } finally {
    await context.close();
  }
  return { rows: mergeRows(perPage), raw: perPage };
}
