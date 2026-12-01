// Prints a built book page to a PDF with Playwright Chromium and checks the result.
// Usage: node scripts/print-pdf.ts --site <built-site> --out <file.pdf> [--base /lateen] [--path /book/] [--min-pages <n>]
//
// It serves the built folder, opens the book page, and prints it. The checks fail the run when the PDF has too few
// pages, embeds no font, or the book has a link that does not resolve: every `#` link of the page needs its target,
// and the PDF needs one link annotation for each. No PDF library is used; the checks read the PDF's own text.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { chromium } from "playwright";
import { startServer } from "../visual/index.ts";
import { withCleanup } from "./runner-cleanup.ts";

const flags = process.argv.slice(2);
const arg = (name: string): string | undefined => (flags.includes(name) ? flags[flags.indexOf(name) + 1] : undefined);

/** The number of pages of a PDF: its `/Type /Page` objects, not the `/Pages` tree. */
export function pageCount(pdf: Buffer): number {
  return pdf.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g)?.length ?? 0;
}

/** True when the PDF embeds at least one font program. */
export function embedsFonts(pdf: Buffer): boolean {
  return /\/FontFile[23]?\b/.test(pdf.toString("latin1"));
}

/** The number of link annotations of a PDF. */
export function linkCount(pdf: Buffer): number {
  return pdf.toString("latin1").match(/\/Subtype\s*\/Link\b/g)?.length ?? 0;
}

if (import.meta.main) {
  await withCleanup(async (cleanup) => {
    const site = arg("--site");
    const out = arg("--out");
    assert.ok(site !== undefined && out !== undefined, "usage: print-pdf.ts --site <built-site> --out <file.pdf>");
    const base = (arg("--base") ?? "").replace(/\/$/, "");
    const path = arg("--path") ?? "/book/";
    const minPages = Number(arg("--min-pages") ?? "3");
    const server = await startServer(resolve(site), base);
    cleanup.add(() => server.close());
    const browser = await chromium.launch();
    cleanup.add(() => browser.close());
    const page = await browser.newPage();
    await page.goto(`${server.url}${base}${path}`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.emulateMedia({ media: "print" });

    const problems = await page.evaluate(() => {
      const ids = new Set([...document.querySelectorAll("[id]")].map((el) => el.id));
      const seen = new Set<string>();
      const duplicates = [...document.querySelectorAll("[id]")].map((el) => el.id).filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
      const dangling = [...document.querySelectorAll("a[href^='#']")]
        .map((a) => decodeURIComponent((a.getAttribute("href") ?? "").slice(1)))
        .filter((id) => !ids.has(id));
      const leaving = [...document.querySelectorAll("section.book-chapter a[href]")]
        .map((a) => a.getAttribute("href") ?? "")
        .filter((href) => /^\/[^/]/.test(href) && document.querySelector(`[data-chapter-url="${href.split("#")[0]}"]`) !== null);
      const internal = document.querySelectorAll("a[href^='#']").length;
      return { duplicates, dangling, leaving, internal };
    });
    assert.deepEqual(problems.duplicates, [], `duplicate ids in the book: ${problems.duplicates.join(", ")}`);
    assert.deepEqual(problems.dangling, [], `links with no target in the book: ${problems.dangling.join(", ")}`);
    assert.deepEqual(problems.leaving, [], `links to a page of the book that were not rewritten: ${problems.leaving.join(", ")}`);

    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    assert.ok(pageCount(pdf) >= minPages, `the PDF has ${pageCount(pdf)} pages, fewer than ${minPages}`);
    assert.ok(embedsFonts(pdf), "the PDF embeds no font");
    assert.ok(linkCount(pdf) >= problems.internal, `the PDF has ${linkCount(pdf)} link annotations for ${problems.internal} internal links`);
    mkdirSync(dirname(resolve(out)), { recursive: true });
    writeFileSync(resolve(out), pdf);
    console.log(`${out}: ${pageCount(pdf)} pages, ${linkCount(pdf)} links, ${(pdf.length / 1024).toFixed(0)} KiB`);
  });
}
