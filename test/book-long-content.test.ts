import assert from "node:assert/strict";
import { after, test } from "node:test";
import { chromium, firefox, type Browser } from "playwright";
import { serve } from "./integration-helpers.ts";
import { englishBook, persianBook } from "./helpers/book.ts";

const engines: [string, Browser | undefined][] = [
  ["Chromium", await chromium.launch().catch(() => undefined)],
  ["Firefox", await firefox.launch().catch(() => undefined)],
];

after(async () => {
  await Promise.all(engines.map(([, browser]) => browser?.close()));
});

for (const [label, site] of [["English", englishBook(true)], ["Persian", persianBook(true)]] as const) {
  for (const [engine, browser] of engines) {
    test(`${label} long content prints without clipping in ${engine}`, { skip: browser === undefined ? `${engine} is not installed (npx playwright install)` : false }, async () => {
      const server = await serve(site.out);
      const page = await browser!.newPage();
      try {
        await page.goto(`${server.url}/book/`);
        await page.emulateMedia({ media: "print" });
        const measured = await page.evaluate(() => {
          const width = document.documentElement.clientWidth;
          const code = document.querySelector(".book-chapter-body pre")!;
          const style = getComputedStyle(code);
          const table = document.querySelector(".book-chapter-body table")!.getBoundingClientRect();
          const header = getComputedStyle(document.querySelector(".book-chapter-body thead")!).display;
          const overflow = [...document.querySelectorAll(".book-chapter-body *")].filter((el) => {
            const box = el.getBoundingClientRect();
            return box.width > 0 && (box.right > width + 1 || box.left < -1);
          }).length;
          return { wraps: style.whiteSpace, codeScroll: code.scrollWidth - code.clientWidth, tableRight: table.right, tableLeft: table.left, width, header, overflow };
        });
        assert.match(measured.wraps, /pre-wrap|break-spaces/);
        assert.ok(measured.codeScroll <= 1, "the code block is wider than its box");
        assert.ok(measured.tableRight <= measured.width + 1 && measured.tableLeft >= -1, "the table runs off the page");
        assert.equal(measured.header, "table-header-group");
        assert.equal(measured.overflow, 0, "some content runs off the page");
      } finally {
        await page.close();
      }
    });
  }
}
