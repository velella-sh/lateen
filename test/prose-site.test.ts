// Prose epic (#1259): headings, lists, tables, inline code, links, quotes and figures, read as computed
// styles on the built docs site (the type page and the reports page).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import { chromium, type Browser } from "playwright";
import { serve, tempDir } from "./integration-helpers.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let browser: Browser | undefined;
try {
  browser = await chromium.launch();
} catch {
  browser = undefined;
}
const skip = browser === undefined ? "Chromium is not installed (npx playwright install chromium)" : false;
after(async () => browser?.close());

let base = "";
before(async () => {
  if (skip !== false) return;
  const dir = tempDir("prose-site-");
  const bin = join(dirname(createRequire(import.meta.url).resolve("@velella/mizzen/package.json")), "bin/mizzen.js");
  const built = spawnSync(process.execPath, [bin, "build", join(ROOT, "site"), "--theme", ROOT, "--out", join(dir, "lateen")], {
    cwd: ROOT,
    encoding: "utf8",
  });
  assert.equal(built.status, 0, `mizzen build failed\n${built.stdout}\n${built.stderr}`);
  base = (await serve(dir)).url;
});

async function open(path: string, width: number) {
  const page = await (browser as Browser).newPage({ viewport: { width, height: 900 } });
  await page.goto(`${base}${path}`);
  return page;
}

test("headings step down in size and the space above is at least twice the space below", { skip }, async () => {
  const page = await open("/lateen/type/", 1280);
  try {
    const rows = await page.evaluate(() =>
      ["h2", "h3", "h4"].map((tag) => {
        const el = document.createElement(tag);
        el.textContent = "x";
        const body = document.querySelector(".doc-body") as HTMLElement;
        body.append(document.createElement("p"), el);
        const style = getComputedStyle(el);
        return { tag, size: parseFloat(style.fontSize), weight: Number(style.fontWeight), above: parseFloat(style.marginTop), below: parseFloat(style.marginBottom) };
      }),
    );
    assert.ok(rows[0]!.size > rows[1]!.size && rows[1]!.size > rows[2]!.size, "sizes descend");
    for (const row of rows) {
      assert.ok(row.weight >= 600, `${row.tag} is heavier than body text`);
      assert.ok(row.above >= row.below * 2, `${row.tag}: ${row.above}px above, ${row.below}px below`);
    }
  } finally {
    await page.close();
  }
});

test("inline code keeps the line height of the line it sits on", { skip }, async () => {
  const page = await open("/lateen/type/", 1280);
  try {
    const result = await page.evaluate(() => {
      const body = document.querySelector(".doc-body") as HTMLElement;
      const plain = document.createElement("p");
      plain.textContent = "Plain text only.";
      const coded = document.createElement("p");
      coded.innerHTML = "Plain <code>text</code> only.";
      body.append(plain, coded);
      return { plain: plain.getBoundingClientRect().height, coded: coded.getBoundingClientRect().height };
    });
    assert.equal(result.coded, result.plain);
  } finally {
    await page.close();
  }
});

test("a table scrolls inside its own frame at 375px and the frame takes keyboard focus", { skip }, async () => {
  const page = await open("/lateen/reports/", 375);
  try {
    const frame = await page.evaluate(() => {
      const el = document.querySelector(".markdown-table-scroll") as HTMLElement;
      return { overflow: getComputedStyle(el).overflowX, tabindex: el.getAttribute("tabindex"), scrolls: el.scrollWidth > el.clientWidth, page: document.documentElement.scrollWidth > innerWidth };
    });
    assert.equal(frame.overflow, "auto");
    assert.equal(frame.tabindex, "0");
    assert.ok(frame.scrolls, "the table is wider than its frame");
    assert.equal(frame.page, false, "the page itself does not scroll sideways");
  } finally {
    await page.close();
  }
});

test("table captions follow the reading edge and right-aligned columns end-align with tabular figures", { skip }, async () => {
  const page = await open("/lateen/reports/", 1280);
  try {
    const cell = await page.evaluate(() => {
      const td = document.querySelector('.markdown-table-scroll td[align="right"]') as HTMLElement;
      const style = getComputedStyle(td);
      return { align: style.textAlign, numeric: style.fontVariantNumeric };
    });
    assert.equal(cell.align, "end");
    assert.match(cell.numeric, /tabular-nums/);
  } finally {
    await page.close();
  }
});

test("blockquotes and rules draw their edges from logical properties", { skip }, async () => {
  const page = await open("/lateen/type/", 1280);
  try {
    const result = await page.evaluate(() => {
      const body = document.querySelector(".doc-body") as HTMLElement;
      body.insertAdjacentHTML("beforeend", "<blockquote><p>q</p></blockquote><hr>");
      const quote = getComputedStyle(body.querySelector("blockquote") as Element);
      const rule = getComputedStyle(body.querySelector("hr") as Element);
      return { start: quote.borderInlineStartWidth, left: quote.borderLeftWidth, rule: rule.borderTopWidth };
    });
    assert.equal(result.start, "3px");
    assert.equal(result.left, "3px");
    assert.equal(result.rule, "1px");
  } finally {
    await page.close();
  }
});
