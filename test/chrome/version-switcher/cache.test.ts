import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToString } from "preact-render-to-string";
import type { Page, Site, SourcePos } from "@velella/mizzen/contracts";
import versionSwitcher, { versionsOf } from "../../../chrome/version-switcher/index.ts";
import { versionSelector } from "../../../chrome/mobile-selectors/index.ts";
import { countingArray } from "../../helpers/counting.ts";
import { pageWith } from "../../helpers/page.ts";
import { siteConfig } from "../../helpers/site.ts";

const source = (file: string): SourcePos => ({ file, line: 1, column: 1, endLine: 1, endColumn: 1 });

function props(site: Site, page: Page) {
  return { site, page, trail: [], pager: {} };
}

function dataFixture(count: number) {
  const pages: Page[] = [];
  const dataPages = [];
  for (let i = 0; i < count; i += 1) {
    dataPages.push({
      path: `guide/g-${i}.md`,
      versions: [
        { version: "v1", url: `/v1/guide/g-${i}/` },
        { version: "v2", url: `/v2/guide/g-${i}/` },
      ],
    });
    pages.push(pageWith({
      url: `/example/v2/guide/g-${i}/`,
      source: source(`guide/g-${i}.md`),
      title: `G${i}`,
    }));
  }
  const tracked = countingArray(pages);
  const site: Site = {
    config: siteConfig({ base: "/example" }),
    pages: tracked.value,
    nav: {},
    data: { docsVersions: { pages: dataPages } },
    collections: {},
  };
  return { site, tracked, pages };
}

function releaseFixture(count: number) {
  const pages: Page[] = [];
  for (let i = 0; i < count; i += 1) {
    for (const version of [undefined, "v1", "v2"] as const) {
      pages.push(pageWith({
        url: version === undefined ? `/example/guide/g-${i}/` : `/example/${version}/guide/g-${i}/`,
        source: source(version === undefined ? `guide/g-${i}.md` : `${version}/guide/g-${i}.md`),
        title: `G${i}`,
      }));
    }
  }
  const tracked = countingArray(pages);
  const site: Site = {
    config: siteConfig({ base: "/example" }),
    pages: tracked.value,
    nav: {},
    data: {},
    collections: {},
  };
  return { site, tracked, pages };
}

test("versions data is indexed once and serves switcher and mobile selector without touching pages", () => {
  const { site, tracked, pages } = dataFixture(80);
  const first = versionsOf(site, pages[0]!);
  assert.equal(first?.length, 2);
  assert.equal(tracked.reads(), 0, "data lookups never scan site.pages");

  const html = renderToString(versionSwitcher(props(site, pages[0]!)) as never);
  const mobile = renderToString(versionSelector(props(site, pages[0]!)) as never);
  assert.match(html, /version-switcher/);
  assert.match(mobile, /mobile-selector/);

  for (const page of pages) {
    const links = versionsOf(site, page);
    assert.equal(links?.length, 2);
  }
  assert.equal(tracked.reads(), 0);
  assert.equal(versionsOf(site, pages[0]!), first);
});

test("published release links scan pages once per site, then stay cached per page", () => {
  const { site, tracked, pages } = releaseFixture(40);
  const first = versionsOf(site, pages[0]!);
  assert.ok(first && first.length >= 2);
  const reads = tracked.reads();
  assert.ok(reads > 0, "the first release index reads the pages");

  for (const page of pages) {
    assert.ok((versionsOf(site, page)?.length ?? 0) >= 2);
    renderToString(versionSwitcher(props(site, page)) as never);
  }
  assert.equal(tracked.reads(), reads, "later pages reuse the site release index");
});

test("version routes and rendered bytes are identical across independent site caches", () => {
  const first = dataFixture(8);
  const second = dataFixture(8);
  assert.deepEqual(versionsOf(first.site, first.pages[3]!), versionsOf(second.site, second.pages[3]!));
  assert.equal(
    renderToString(versionSwitcher(props(first.site, first.pages[3]!)) as never),
    renderToString(versionSwitcher(props(second.site, second.pages[3]!)) as never),
  );
});
