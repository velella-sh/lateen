import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { ComponentProps, Page, Site } from "@velella/mizzen/contracts";
import { renderToString } from "preact-render-to-string";
import abbr, { directive } from "../components/abbr/index.ts";

const TITLE = "Application programming interface";

function render(page: Page, props: Record<string, string>, html = "API", site: Site = { config: {}, collections: {}, pages: [] } as unknown as Site): string {
  return renderToString(abbr({ props, html, page, site } as unknown as ComponentProps) as never);
}
const pageOf = (lang = "en") => ({ lang, url: "/x/", frontMatter: {} }) as unknown as Page;

test("the directive is abbr", () => {
  assert.equal(directive, "abbr");
});

test("keyboard and touch: a button opens the explanation in a native popover", () => {
  const html = render(pageOf(), { title: TITLE });
  assert.match(html, /<button type="button" class="abbr-label" popovertarget="(lateen-inline-popover-\d+)"/);
  const id = /popovertarget="([^"]+)"/.exec(html)![1];
  assert.match(html, new RegExp(`<span class="abbr-panel" id="${id}" popover="auto">${TITLE}`));
});

test("no JavaScript: an abbr element carries the explanation in its title", () => {
  const html = render(pageOf(), { title: TITLE });
  assert.match(html, new RegExp(`<abbr class="inline-popover-fallback" title="${TITLE}">API</abbr>`));
  assert.match(html, new RegExp(`<abbr title="${TITLE}">API</abbr>`));
});

test("print: the expansion shows once, after the first use on a page", () => {
  const page = pageOf();
  assert.match(render(page, { title: TITLE }), new RegExp(`abbr-print"> \\(${TITLE}\\)`));
  assert.doesNotMatch(render(page, { title: TITLE }), /abbr-print/);
  assert.match(render(page, { title: "Another" }), /abbr-print/);
  assert.match(render(pageOf(), { title: TITLE }), /abbr-print/, "a new page starts again");
});

test("the css hides the print text on screen only, so print shows it", () => {
  const css = readFileSync(new URL("../styles/src/components.css", import.meta.url), "utf8");
  assert.match(css, /@media screen\s*\{\s*\.abbr-print\s*\{\s*display:\s*none/);
  assert.equal(css.match(/\.abbr-print\s*\{/g)?.length, 1, "one rule, inside the screen query");
});

test("a missing explanation is a visible error, translated", () => {
  assert.match(render(pageOf(), {}), /abbr-missing[\s\S]*Abbreviation without an explanation/);
  assert.match(render(pageOf("fa"), {}), /مخفف بدون توضیح/);
});

test("the title is escaped, and Persian text passes through", () => {
  assert.doesNotMatch(render(pageOf(), { title: '"><script>x</script>' }), /<script>/i);
  assert.match(render(pageOf("fa"), { title: "رابط برنامه‌نویسی" }, "API"), /رابط برنامه‌نویسی/);
});

test("a glossary term for the same word adds a link to it", () => {
  const site = {
    config: { lang: "en", theme: { options: { glossary: { collection: "glossary", page: "/glossary/" } } } },
    collections: {
      glossary: {
        name: "glossary",
        source: "glossary.yml",
        records: [{ id: "api", fields: { term: "API", definition: "x" } }],
      },
    },
    data: {},
    pages: [],
  } as unknown as Site;
  assert.match(render(pageOf(), { title: TITLE }, "API", site), /href="\/glossary\/#api"/);
});
