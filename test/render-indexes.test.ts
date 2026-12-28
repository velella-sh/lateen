import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToString } from "preact-render-to-string";
import type { ComponentProps, LayoutProps, Page, Site } from "@velella/mizzen/contracts";
import citation from "../components/citation/index.ts";
import embedCode, { variantsOf } from "../components/embed-code/index.ts";
import relatedGuides from "../components/related-guides/index.ts";
import term, { termHref } from "../components/term/index.ts";
import { renderVersionNotice, noticeOf } from "../components/version-notice/render.ts";
import shell from "../chrome/shell/index.ts";
import sidebar from "../chrome/sidebar/index.ts";
import { guideGroupsOf } from "../layouts/guide-index.ts";
import { authorPageOf, blogArchivePageOf } from "../layouts/blog/index.ts";
import { blogFeedHref } from "../layouts/blog/feed.ts";
import { bookPageFor } from "../src/book.ts";
import { latestReportOf, reportArchiveNotice } from "../src/report-archive.ts";
import {
  hasSearchPage,
  pageOfPath,
  pageOfUrl,
  pagesInFolder,
  recordPageOf,
} from "../src/site-index.ts";
import { selectTerms } from "../src/terms.ts";
import { countingArray } from "./helpers/counting.ts";
import { pageWith } from "./helpers/page.ts";
import { pageRecord, recordProps } from "./helpers/record.ts";
import { siteConfig } from "./helpers/site.ts";
import { noComponents } from "./helpers/render-component.ts";

function props(site: Site, page: Page) {
  return { site, page, trail: [], pager: {} };
}

test("the shared page index answers URL, path, folder, record and search lookups in one pass", () => {
  const pages = [
    pageWith({ url: "/docs/", title: "Home" }),
    pageWith({ url: "/search/", title: "Search" }),
    pageWith({
      url: "/docs/guide/a/",
      title: "A",
      record: pageRecord({ collection: "books", id: "a" }),
    }),
  ];
  const tracked = countingArray(pages);
  const site = { config: siteConfig({ base: "/docs" }), pages: tracked.value, nav: {}, data: {}, collections: {} } as Site;

  assert.equal(pageOfUrl(site, "/docs/")?.title, "Home");
  assert.equal(pageOfPath(site, "/docs/guide/a")?.url, "/docs/guide/a/");
  assert.equal(pagesInFolder(site, "/docs/guide/")?.length, 1);
  assert.equal(recordPageOf(site, "books", "a")?.url, "/docs/guide/a/");
  assert.equal(hasSearchPage(site), true);
  const reads = tracked.reads();
  assert.ok(reads > 0);

  assert.equal(pageOfUrl(site, "/docs/"), pageOfUrl(site, "/docs/"));
  assert.equal(pageOfPath(site, "/docs/guide/a"), pageOfPath(site, "/docs/guide/a"));
  assert.equal(pagesInFolder(site, "/docs/guide/"), pagesInFolder(site, "/docs/guide/"));
  assert.equal(recordPageOf(site, "books", "a"), recordPageOf(site, "books", "a"));
  assert.equal(hasSearchPage(site), true);
  assert.equal(tracked.reads(), reads);
  for (const method of ["find", "filter", "some"]) assert.equal(tracked.prop(method), 0);
});

test("shell and search reuse the search-page lookup instead of scanning pages per render", () => {
  const pages = [
    pageWith({ url: "/", title: "Home" }),
    pageWith({ url: "/guide/", title: "Guide" }),
    pageWith({ url: "/search/", title: "Search" }),
  ];
  const tracked = countingArray(pages);
  const site: Site = {
    config: siteConfig({ base: "" }),
    pages: tracked.value,
    nav: { main: [{ title: "Start", children: [{ title: "Home", url: "/" }] }] },
    data: {},
    collections: {},
  };
  const first = renderToString(shell(props(site, pages[0]!)) as never);
  assert.match(first, /href="\/search\/"/);
  const reads = tracked.reads();

  const second = renderToString(shell(props(site, pages[1]!)) as never);
  assert.match(second, /href="\/search\/"/);
  assert.equal(tracked.reads(), reads);
  for (const method of ["find", "filter", "some"]) assert.equal(tracked.prop(method), 0);
});

test("sidebar siblings index pages by folder once and keep nav leaves and keys cached", () => {
  const install = pageWith({ url: "/docs/guide/install/", title: "Install" });
  const pages = [install];
  for (let i = 0; i < 200; i += 1) pages.push(pageWith({ url: `/docs/guide/page-${String(i).padStart(3, "0")}/`, title: `Page ${i}` }));
  const tracked = countingArray(pages);
  const site: Site = {
    config: siteConfig({ base: "/docs", theme: { options: { navigation: { siblings: true } } } }),
    pages: tracked.value,
    nav: { main: [{ title: "Guide", children: [{ title: "Install", url: "/docs/guide/install/" }] }] },
    data: {},
    collections: {},
  };
  const first = renderToString(sidebar(props(site, install)) as never);
  assert.match(first, /href="\/docs\/guide\/page-000\/"/);
  const reads = tracked.reads();
  assert.ok(reads > 0);

  const second = renderToString(sidebar(props(site, install)) as never);
  assert.equal(second, first);
  for (const page of pages.slice(1, 25)) {
    const out = renderToString(sidebar(props(site, page)) as never);
    assert.match(out, /href="\/docs\/guide\/install\/"/);
  }
  assert.equal(tracked.reads(), reads);
  for (const method of ["find", "filter", "some"]) assert.equal(tracked.prop(method), 0);
});

test("guide groups and related guides cache their site indexes and render identical bytes", () => {
  const pages: Page[] = [];
  for (let i = 0; i < 120; i += 1) {
    const tag = i % 3 === 0 ? "Migration" : i % 3 === 1 ? "Database" : "Setup";
    pages.push(pageWith({
      url: `/guides/g-${String(i).padStart(3, "0")}/`,
      title: `Guide ${i}`,
      frontMatter: { layout: "guide", tags: [tag], order: i },
    }));
  }
  const tracked = countingArray(pages);
  const site: Site = {
    config: siteConfig(),
    pages: tracked.value,
    nav: { main: [] },
    data: {},
    collections: {},
  };

  const groups = guideGroupsOf(site);
  const reads = tracked.reads();
  assert.ok(reads > 0);
  assert.equal(guideGroupsOf(site), groups);
  assert.equal(tracked.reads(), reads);

  const nodeFor = (siteValue: Site, page: Page) =>
    relatedGuides({ props: {}, page, site: siteValue, html: "" } as never);
  const first = renderToString(nodeFor(site, pages[0]!) as never);
  assert.match(first, /related-guides-more/);
  const relatedReads = tracked.reads();

  for (const page of pages.slice(1, 25)) {
    const out = renderToString(nodeFor(site, page) as never);
    assert.equal(typeof out, "string");
  }
  assert.equal(tracked.reads(), relatedReads);

  const freshPages = pages.map((page) => ({ ...page, frontMatter: { ...page.frontMatter } }));
  const freshSite: Site = { ...site, pages: freshPages };
  assert.equal(renderToString(nodeFor(freshSite, freshPages[0]!) as never), first);
  for (const method of ["find", "filter", "some"]) assert.equal(tracked.prop(method), 0);
});

test("blog author and archive lookups are indexed once per site", () => {
  const author = pageWith({
    url: "/blog/authors/ada/",
    title: "Ada",
    frontMatter: { blog: { kind: "author", author: { id: "ada", name: "Ada" } } },
  });
  const archive = pageWith({
    url: "/blog/archive/",
    title: "Archive",
    frontMatter: { blog: { kind: "archive", posts: [{ title: "Post 0", date: "2026-01-01", author: "ada", url: "/blog/post-0/" }] } },
  });
  const posts = Array.from({ length: 80 }, (_, i) => pageWith({
    url: `/blog/post-${i}/`,
    title: `Post ${i}`,
    frontMatter: { blog: { kind: "post", author: "ada" } },
  }));
  const tracked = countingArray([author, archive, ...posts]);
  const site: Site = {
    config: siteConfig({ blog: { posts: "blog" }, url: "https://example.com" }),
    pages: tracked.value,
    nav: {},
    data: {},
    collections: {},
  };

  assert.equal(authorPageOf(site, "ada"), author);
  const reads = tracked.reads();
  assert.ok(reads > 0);
  for (let i = 0; i < 30; i += 1) assert.equal(authorPageOf(site, "ada"), author);
  assert.equal(blogArchivePageOf(site), archive);
  assert.equal(blogArchivePageOf(site), archive);
  assert.equal(blogFeedHref({ site, page: posts[0]! } as unknown as LayoutProps), "/blog/feed.xml");
  assert.equal(tracked.reads(), reads);
  for (const method of ["find", "filter", "some"]) assert.equal(tracked.prop(method), 0);
});

test("report archive galleries and latest runs are indexed once and render the same notice", () => {
  const gallery = pageWith({
    url: "/reports/",
    lang: "en",
    title: "Reports",
    frontMatter: { layout: "gallery", reportArchive: { latest: "/reports/latest/" } },
    list: {
      collection: "reports",
      pagination: { page: 1 },
      records: [recordProps({ collection: "reports", id: "latest", fields: { date: "2026-02-02", commit: "abcdef1234", title: "Latest" } })],
    } as never,
  });
  const latest = pageWith({
    url: "/reports/latest/",
    lang: "en",
    title: "Latest",
    list: {
      collection: "reports",
      pagination: { page: 1 },
      records: [recordProps({ collection: "reports", id: "latest", fields: { date: "2026-02-02", commit: "abcdef1234", title: "Latest" } })],
    } as never,
  });
  const run = pageWith({
    url: "/reports/run-1/",
    lang: "en",
    title: "Run 1",
    record: pageRecord({ collection: "reports", id: "run-1" }),
  });
  const others = Array.from({ length: 60 }, (_, i) => pageWith({ url: `/other/${i}/`, lang: "en", title: `Other ${i}` }));
  const tracked = countingArray([gallery, latest, run, ...others]);
  const site: Site = {
    config: siteConfig({ base: "" }),
    pages: tracked.value,
    nav: {},
    data: {},
    collections: { reports: { name: "reports", source: "reports.yml", records: [] } },
  };
  const layout = (page: Page, record?: ReturnType<typeof recordProps>) => ({
    site,
    page,
    trail: [],
    pager: {},
    record,
  } as unknown as LayoutProps);

  assert.equal(latestReportOf(layout(gallery), "reports"), latest);
  const reads = tracked.reads();
  assert.ok(reads > 0);
  for (let i = 0; i < 20; i += 1) assert.equal(latestReportOf(layout(gallery), "reports"), latest);
  assert.equal(tracked.reads(), reads);

  const record = recordProps({ collection: "reports", id: "run-1", fields: { date: "2026-01-01", commit: "1234567", title: "Run 1" } });
  const notice = renderToString(reportArchiveNotice(layout(run, record)) as never);
  assert.match(notice, /report-archive-notice/);
  assert.match(notice, /href="\/reports\/latest\/"/);
  const noticeReads = tracked.reads();
  for (let i = 0; i < 10; i += 1) {
    assert.equal(renderToString(reportArchiveNotice(layout(run, record)) as never), notice);
  }
  assert.equal(tracked.reads(), noticeReads);
  for (const method of ["find", "filter", "some"]) assert.equal(tracked.prop(method), 0);
});

test("embedded variants and page paths are indexed once per site", () => {
  const target = pageWith({
    url: "/embed/guide/",
    title: "Guide",
    frontMatter: { embedded: { of: "/guide/", scheme: "light", height: 400 } },
  });
  const dark = pageWith({
    url: "/embed/guide-dark/",
    title: "Guide dark",
    frontMatter: { embedded: { of: "/guide/", scheme: "dark", height: 300 } },
  });
  const pages = [target, dark, ...Array.from({ length: 80 }, (_, i) => pageWith({ url: `/page/${i}/`, title: `Page ${i}` }))];
  const tracked = countingArray(pages);
  const site: Site = {
    config: siteConfig({ url: "https://example.com" }),
    pages: tracked.value,
    nav: {},
    data: {},
    collections: {},
  };

  const variants = variantsOf(site, target, target.url, "Guide");
  assert.equal(variants.length, 2);
  assert.deepEqual(variants.map((variant) => variant.src), ["https://example.com/embed/guide-dark/", "https://example.com/embed/guide/"]);
  assert.equal(pageOfPath(site, "/embed/guide"), target);
  const reads = tracked.reads();
  assert.ok(reads > 0);
  assert.deepEqual(variantsOf(site, target, target.url, "Guide"), variants);
  assert.equal(pageOfPath(site, "/embed/guide"), target);
  assert.equal(tracked.reads(), reads);
  assert.equal(tracked.prop("find"), 0);
  assert.equal(tracked.prop("filter"), 0);
});

test("terms and citations reuse the record indexes and return identical markup", () => {
  const glossaryRecord = {
    id: "network",
    fields: {
      term: { en: "Network" },
      definition: { en: "Two or more computers that talk." },
      aliases: { en: ["Net"] },
    },
    position: pageRecord().position,
    fieldPositions: {},
  };
  const page = pageWith({
    url: "/glossary/network/",
    title: "Network",
    record: pageRecord({ collection: "glossary", id: "network" }),
  });
  const trackedPages = countingArray([page, pageWith({ url: "/docs/" })]);
  const trackedRecords = countingArray([glossaryRecord, ...Array.from({ length: 60 }, (_, i) => ({
    ...glossaryRecord,
    id: `term-${i}`,
    fields: { term: `Term ${i}`, definition: `Definition ${i}`, aliases: [] },
  }))]);
  const site: Site = {
    config: siteConfig({
      collections: { glossary: { source: "glossary.yml" } },
      theme: { options: { glossary: { collection: "glossary" } } },
    }),
    pages: trackedPages.value,
    nav: {},
    data: {},
    collections: { glossary: { name: "glossary", source: "glossary.yml", records: trackedRecords.value } },
  };

  const terms = selectTerms(site, "en");
  assert.equal(terms.length, 61);
  const componentProps = {
    props: { id: "network" },
    html: "Network",
    page,
    site,
    inline: false,
    renderComponent: noComponents,
  } as unknown as ComponentProps<{ id?: string }>;
  const termHtml = renderToString(term(componentProps) as never);
  assert.match(termHtml, /href="\/glossary\/network\/"/);
  const termReads = trackedRecords.reads();
  const termPageReads = trackedPages.reads();
  assert.match(renderToString(term(componentProps) as never), /href="\/glossary\/network\/"/);
  assert.equal(selectTerms(site, "en"), terms);
  assert.equal(trackedRecords.reads(), termReads, "later selects and term links reuse the index");
  assert.equal(trackedPages.reads(), termPageReads);
  assert.equal(trackedRecords.prop("find"), 0);
  assert.equal(trackedPages.prop("find"), 0);
  assert.equal(termHref(site, page, terms[0]!), "/glossary/network/");

  const citationProps = { props: {}, page, site, html: "" } as unknown as ComponentProps<Readonly<Record<string, unknown>>>;
  const citationHtml = renderToString(citation(citationProps) as never);
  assert.match(citationHtml, /Network/);
  const citationReads = trackedRecords.reads();
  assert.equal(renderToString(citation(citationProps) as never), citationHtml);
  assert.equal(trackedRecords.reads(), citationReads);
  assert.equal(trackedRecords.prop("find"), 0);
});

test("version notice page lookups are indexed once per site", () => {
  const pages: Page[] = [];
  for (let i = 0; i < 80; i += 1) {
    pages.push(pageWith({
      url: `/docs/guide/g-${i}/`,
      source: { file: `v2/guide/g-${i}.md`, line: 1, column: 1, endLine: 1, endColumn: 1 },
      title: `G${i}`,
    }));
    pages.push(pageWith({
      url: `/docs/v1/guide/g-${i}/`,
      source: { file: `v1/guide/g-${i}.md`, line: 1, column: 1, endLine: 1, endColumn: 1 },
      title: `G${i} v1`,
    }));
  }
  const tracked = countingArray(pages);
  const site: Site = {
    config: siteConfig({ base: "/docs" }),
    pages: tracked.value,
    nav: {},
    data: { versions: { default: "v2", old: ["v1"] } },
    collections: {},
  };

  const first = noticeOf(site, pages[0]!);
  assert.equal(first?.href, "/docs/v1/guide/g-0/");
  const reads = tracked.reads();
  assert.ok(reads > 0);
  for (const page of pages.slice(1, 20)) {
    const notice = noticeOf(site, page);
    assert.ok(notice !== undefined);
  }
  assert.equal(tracked.reads(), reads);
  const rendered = renderToString(renderVersionNotice({ props: {}, page: pages[0]!, site } as never) as never);
  assert.match(rendered, /href="\/docs\/v1\/guide\/g-0\/"/);
  assert.equal(renderToString(renderVersionNotice({ props: {}, page: pages[0]!, site } as never) as never), rendered);
  for (const method of ["find", "filter", "some"]) assert.equal(tracked.prop(method), 0);
});

test("book page lookup indexes the nav and pages once per site", () => {
  const book = pageWith({
    url: "/book/",
    title: "Book",
    frontMatter: { layout: "book", book: { section: "Guide" } },
  });
  const chapterA = pageWith({ url: "/guide/a/", title: "A" });
  const chapterB = pageWith({ url: "/guide/b/", title: "B" });
  const other = pageWith({ url: "/elsewhere/", title: "Elsewhere" });
  const pages = [book, chapterA, chapterB, other, ...Array.from({ length: 100 }, (_, i) => pageWith({ url: `/extra/${i}/`, title: `Extra ${i}` }))];
  const tracked = countingArray(pages);
  const site: Site = {
    config: siteConfig(),
    pages: tracked.value,
    nav: { main: [{ title: "Guide", children: [{ title: "A", url: "/guide/a/" }, { title: "B", url: "/guide/b/" }] }] },
    data: {},
    collections: {},
  };

  assert.equal(bookPageFor(site, chapterA), book);
  const reads = tracked.reads();
  assert.ok(reads > 0);
  assert.equal(bookPageFor(site, chapterB), book);
  assert.equal(bookPageFor(site, other), undefined);
  assert.equal(bookPageFor(site, book), undefined);
  for (let i = 0; i < 20; i += 1) assert.equal(bookPageFor(site, chapterA), book);
  assert.equal(tracked.reads(), reads);
  for (const method of ["find", "filter", "some"]) assert.equal(tracked.prop(method), 0);
});

test("embedded code component renders through the cached page lookup", () => {
  const target = pageWith({
    url: "/embed/guide/",
    title: "Guide",
    frontMatter: { description: "Short.", embedded: { of: "/guide/", height: 400 } },
  });
  const pages = [target, ...Array.from({ length: 40 }, (_, i) => pageWith({ url: `/p/${i}/`, title: `P${i}` }))];
  const tracked = countingArray(pages);
  const site: Site = {
    config: siteConfig({ url: "https://example.com" }),
    pages: tracked.value,
    nav: {},
    data: {},
    collections: {},
  };
  const page = pageWith({ url: "/docs/" });
  const component = { props: { src: "/embed/guide/", title: "Guide" }, page, site, html: "" } as unknown as ComponentProps<{ src?: string; title?: string }>;
  const first = renderToString(embedCode(component) as never);
  assert.match(first, /embed-code/);
  const reads = tracked.reads();
  assert.ok(reads > 0);
  assert.equal(renderToString(embedCode(component) as never), first);
  assert.equal(tracked.reads(), reads);
  for (const method of ["find", "filter", "some"]) assert.equal(tracked.prop(method), 0);
});
