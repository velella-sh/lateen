import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToString } from "preact-render-to-string";
import type { LanguageConfig, Page, Site, SiteConfig, SourcePos } from "@velella/mizzen/contracts";
import { translationNotice } from "../../../chrome/language-switcher/notice.ts";
import { siteConfig } from "../../helpers/site.ts";

const pos: SourcePos = { file: "guide/install.md", line: 1, column: 1, endLine: 1, endColumn: 1 };
const EN: LanguageConfig = { code: "en", name: "English", prefix: "" };
const FA: LanguageConfig = { code: "fa", name: "فارسی", prefix: "/fa" };

function siteWith(config: SiteConfig, pages: Page[]): Site {
  return { config, pages, nav: {}, data: {}, collections: {} };
}

function page(url: string, lang: string, dir: "ltr" | "rtl"): Page {
  return { url, source: pos, frontMatter: {}, title: "Install", lang, dir, headings: [], html: "", markdown: "", kind: "doc" };
}

const config = siteConfig({ base: "/docs", languages: [EN, FA] });

test("a page asked for in Persian but shown in English gets a notice in the reader's language", () => {
  const shown = page("/docs/fa/guide/install/", "en", "ltr");
  const out = renderToString(translationNotice(siteWith(config, [shown, page("/docs/fa/x/", "fa", "rtl")]), shown)!);
  assert.match(out, /class="translation-notice"/);
  assert.match(out, /lang="fa" dir="rtl"/);
  assert.match(out, /<bdi lang="en">English<\/bdi>/);
  assert.doesNotMatch(out, /role="alert"|<nav/);
});

test("a page served in the language its address names shows no notice", () => {
  const own = page("/docs/fa/guide/install/", "fa", "rtl");
  assert.equal(translationNotice(siteWith(config, [own]), own), null);
  const root = page("/docs/guide/install/", "en", "ltr");
  assert.equal(translationNotice(siteWith(config, [root]), root), null);
});

test("a site with one language never shows the notice", () => {
  const single = siteConfig({ base: "/docs", languages: [EN] });
  const p = page("/docs/fa/guide/install/", "en", "ltr");
  assert.equal(translationNotice(siteWith(single, [p]), p), null);
});
