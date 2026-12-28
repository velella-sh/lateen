import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToString } from "preact-render-to-string";
import type { LanguageConfig, Page, Site } from "@velella/mizzen/contracts";
import languageSwitcher, { alternateLinks, languageEntries } from "../../../chrome/language-switcher/index.ts";
import { translationNotice } from "../../../chrome/language-switcher/notice.ts";
import { languageSelector } from "../../../chrome/mobile-selectors/index.ts";
import { countingArray } from "../../helpers/counting.ts";
import { pageWith } from "../../helpers/page.ts";
import { siteConfig } from "../../helpers/site.ts";

const EN: LanguageConfig = { code: "en", name: "English", prefix: "" };
const FA: LanguageConfig = { code: "fa", name: "فارسی", prefix: "/fa" };
const DE: LanguageConfig = { code: "de", name: "Deutsch", prefix: "/de" };
const LANGS = [EN, FA, DE];

function props(site: Site, page: Page) {
  return { site, page, trail: [], pager: {} };
}

function multiSite(identities: number) {
  const pages: Page[] = [];
  for (let i = 0; i < identities; i += 1) {
    const rest = `/guide/g-${String(i).padStart(3, "0")}/`;
    const frontMatter = { translation_key: `k-${i}` };
    pages.push(pageWith({ url: `/docs${rest}`, lang: "en", dir: "ltr", frontMatter, title: `G${i}` }));
    pages.push(pageWith({ url: `/docs/fa${rest}`, lang: "fa", dir: "rtl", frontMatter, title: `G${i}` }));
    if (i % 3 !== 0) {
      pages.push(pageWith({ url: `/docs/de${rest}`, lang: "de", dir: "ltr", frontMatter, title: `G${i}` }));
    }
  }
  const tracked = countingArray(pages);
  const site: Site = {
    config: siteConfig({ base: "/docs", languages: LANGS }),
    pages: tracked.value,
    nav: {},
    data: { languages: { fallback: ["en"] } },
    collections: {},
  };
  return { site, tracked, pages };
}

test("a single-language site does no translations work and renders no switcher or notice", () => {
  const page = pageWith({ url: "/guide/install/", lang: "en", dir: "ltr" });
  const tracked = countingArray([page]);
  const site: Site = {
    config: siteConfig({ base: "", languages: [EN] }),
    pages: tracked.value,
    nav: {},
    data: {},
    collections: {},
  };

  assert.equal(languageSwitcher(props(site, page)), null);
  assert.equal(languageSelector(props(site, page)), null);
  assert.equal(translationNotice(site, page), null);
  assert.deepEqual(alternateLinks(site, page), []);
  assert.equal(languageEntries(site, page).length, 1);
  assert.equal(tracked.reads(), 0, "nothing walks site.pages for a single language");
});

test("a multi-language site builds the translation index once and reuses it for every page", () => {
  const { site, tracked, pages } = multiSite(120);
  const firstHtml = renderToString(languageSwitcher(props(site, pages[0]!)) as never);
  const firstReads = tracked.reads();
  assert.ok(firstReads > 0, "the first page builds the site index");

  for (const page of pages) {
    const entries = languageEntries(site, page);
    assert.equal(entries.length, 3);
  }
  for (const page of pages.slice(0, 12)) {
    assert.equal(renderToString(languageSwitcher(props(site, page)) as never).length > 0, true);
    alternateLinks(site, page);
  }
  assert.equal(tracked.reads(), firstReads, "later pages and calls never scan site.pages again");
  assert.equal(renderToString(languageSwitcher(props(site, pages[0]!)) as never), firstHtml);
});

test("translation_key, fallback chains and alternate links stay byte-identical across site caches", () => {
  const first = multiSite(6);
  const second = multiSite(6);
  const firstPage = first.pages[0]!;
  const secondPage = second.pages[0]!;

  const firstHtml = renderToString(languageSwitcher(props(first.site, firstPage)) as never);
  const secondHtml = renderToString(languageSwitcher(props(second.site, secondPage)) as never);
  assert.equal(firstHtml, secondHtml);
  assert.deepEqual(alternateLinks(first.site, firstPage), alternateLinks(second.site, secondPage));

  // The German variant does not exist for identity 0: it falls back to the English page.
  assert.match(firstHtml, /data-language-state="fallback"/);
  assert.match(firstHtml, /href="\/docs\/guide\/g-000\/" hreflang="en" lang="de"/);
});

test("multi-language work grows linearly with the number of pages", () => {
  const measure = (identities: number): number => {
    const { site, tracked, pages } = multiSite(identities);
    for (const page of pages) languageEntries(site, page);
    return tracked.reads();
  };
  const small = measure(20);
  const large = measure(80);
  assert.ok(small > 0);
  assert.ok(large <= small * 6, `expected ~4x reads for 4x pages, got ${small} -> ${large}`);
});
