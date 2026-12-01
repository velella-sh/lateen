// The right-to-left rows: the Persian pages, measured on what the browser computes. Where a tool puts
// `dir="rtl"` (on the root, or on the body) is recorded, because a reader sees the effective direction.
import type { Browser } from "playwright";
import { mergeRows, type Row, type RowsMeasure } from "./no-js.ts";

export async function measureRtl(browser: Browser, origin: string, urls: readonly string[]): Promise<RowsMeasure> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const perPage: { url: string; rows: Row[] }[] = [];
  try {
    for (const url of urls) {
      const page = await context.newPage();
      await page.goto(origin + url, { waitUntil: "load" });
      const facts = await page.evaluate(() => {
        const root = document.documentElement;
        const main = document.querySelector("main") ?? document.body;
        const paragraph = main.querySelector("p");
        const pre = main.querySelector("pre, code");
        const navs = [...document.querySelectorAll("nav, aside")].map((element) => ({ element, links: element.querySelectorAll("a[href]").length })).filter((entry) => entry.links >= 3);
        const sidebar = navs.map((entry) => entry.element.getBoundingClientRect()).filter((box) => box.width > 0 && box.width < window.innerWidth / 2)[0];
        const where = root.getAttribute("dir") === "rtl" ? "html" : document.body.getAttribute("dir") === "rtl" ? "body" : "none";
        return {
          lang: root.getAttribute("lang") ?? "",
          where,
          direction: paragraph === null ? "" : getComputedStyle(paragraph).direction,
          align: paragraph === null ? "" : getComputedStyle(paragraph).textAlign,
          sidebarCenter: sidebar === undefined ? null : (sidebar.left + sidebar.right) / 2,
          width: window.innerWidth,
          overflow: root.scrollWidth - root.clientWidth,
          codeDirection: pre === null ? "ltr" : getComputedStyle(pre).direction,
        };
      });
      const sidebarOnRight = facts.sidebarCenter === null ? true : facts.sidebarCenter > facts.width / 2;
      perPage.push({
        url,
        rows: [
          { id: "direction", label: "Text runs right to left", ok: facts.direction === "rtl", checked: "The computed direction of a paragraph on a Persian page", seen: `${facts.direction || "no paragraph"}; dir=rtl set on ${facts.where}` },
          { id: "language", label: "The page declares its language", ok: /^fa/.test(facts.lang), checked: "The lang attribute on the root element", seen: facts.lang === "" ? "no lang attribute" : `lang="${facts.lang}"` },
          { id: "sidebar-side", label: "The sidebar is on the right", ok: sidebarOnRight, checked: "The horizontal centre of the first navigation with three links or more", seen: facts.sidebarCenter === null ? "no sidebar at this width" : `centre at ${Math.round(facts.sidebarCenter)} of ${facts.width} pixels` },
          { id: "no-overflow", label: "Nothing scrolls sideways", ok: facts.overflow <= 0, checked: "The page is not wider than the window", seen: `${facts.overflow} pixels of overflow` },
          { id: "code-ltr", label: "Code stays left to right", ok: facts.codeDirection === "ltr", checked: "The computed direction of the first code block", seen: facts.codeDirection },
        ],
      });
      await page.close();
    }
  } finally {
    await context.close();
  }
  return { rows: mergeRows(perPage), raw: perPage };
}
