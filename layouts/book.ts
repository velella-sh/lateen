import { Fragment, h } from "preact";
import type { ComponentChildren } from "preact";
import type { Layout, LayoutProps } from "@velella/mizzen/contracts";
import { t } from "../i18n/index.ts";
import { articleHtml, hasImages } from "../src/article-html.ts";
import { bookOf, bookText, type Book, type BookChapter, type BookNode, type BookProblem } from "../src/book.ts";
import { renderBase } from "./shared/base.ts";

/** Class on the book's article. */
export const BOOK_CLASS = "book";

/** Class on the cover. */
export const COVER_CLASS = "book-cover";

/** Class on the contents list. */
export const CONTENTS_CLASS = "book-contents";

/** Class on one chapter. */
export const CHAPTER_CLASS = "book-chapter";

/** Class on the visible message an author sees when the section cannot be printed. */
export const ERROR_CLASS = "book-error";

/** The id of the contents heading, which names the contents landmark. */
export const CONTENTS_ID = "book-contents-title";

/** The message key for each reason a section cannot be placed. */
const PROBLEM_KEY = {
  missing: "book_section_missing",
  unknown: "book_section_unknown",
  empty: "book_section_empty",
} as const;

/** A string as a CSS string literal: quotes and backslashes escaped, line breaks and `<` written as escapes. */
export function cssString(text: string): string {
  const escaped = text
    .replace(/[\\"]/g, (char) => `\\${char}`)
    .replace(/\r?\n/g, "\\A ")
    .replace(/</g, "\\3C ");
  return `"${escaped}"`;
}

/**
 * The running header of the printed chapters: the site title and the section title in the top margin
 * of every `book-body` page. Browsers without `@page` margin boxes ignore the rule. Chromium has no
 * running strings, so the text comes from the layout, which already knows it.
 */
export function runningHeader(site: string, section: string): string {
  return `@page book-body{@top-center{content:${cssString(`${site} · ${section}`)};font-family:var(--type-font-ui);font-size:var(--type-size-xs);color:var(--color-muted);unicode-bidi:plaintext}}`;
}

/** One contents entry: a group with its own list, or a chapter with its `h2` headings. */
function contentsNode(node: BookNode): ComponentChildren {
  if (node.kind === "part") {
    return h(
      "li",
      { class: "book-contents-part" },
      h("span", { class: "book-contents-part-title" }, node.title),
      h("ol", null, node.children.map(contentsNode)),
    );
  }
  const { chapter } = node;
  return h(
    "li",
    { class: "book-contents-chapter" },
    h("a", { class: "book-contents-link", href: `#${chapter.id}` }, chapter.title),
    chapter.headings.length === 0
      ? null
      : h(
          "ul",
          { class: "book-contents-sections" },
          chapter.headings.map((heading) =>
            h("li", null, h("a", { class: "book-contents-link", href: `#${heading.id}` }, heading.text)),
          ),
        ),
  );
}

/** The cover: site title, section title, version, and the date of the build. */
function cover(props: LayoutProps, book: Book): ComponentChildren {
  const { site, page } = props;
  const lang = page.lang;
  const version = bookText(page, "version");
  const date = site.config.asOf;
  const description = page.frontMatter.description;
  return h(
    "header",
    { class: COVER_CLASS },
    h("p", { class: "book-cover-site" }, site.config.title),
    h("h1", { class: "book-cover-title" }, book.title),
    typeof description === "string" && description.trim() !== ""
      ? h("p", { class: "book-cover-description" }, description)
      : null,
    h(
      "dl",
      { class: "book-cover-facts" },
      version === undefined
        ? null
        : h("div", null, h("dt", null, t(lang, "book_version")), h("dd", null, version)),
      date === undefined || date === ""
        ? null
        : h("div", null, h("dt", null, t(lang, "book_date")), h("dd", null, h("time", { dateTime: date }, date))),
    ),
  );
}

/** One chapter: a section with its own title and the page body. */
function chapter(props: LayoutProps, entry: BookChapter): ComponentChildren {
  const lang = props.page.lang;
  return h(
    "section",
    { class: CHAPTER_CLASS, id: entry.id, "aria-labelledby": entry.titleId, "data-chapter-url": entry.page.url },
    h(
      "header",
      { class: "book-chapter-header" },
      entry.parts.length === 0 ? null : h("p", { class: "book-chapter-part" }, entry.parts.join(" › ")),
      h("h2", { class: "book-chapter-title", id: entry.titleId }, entry.title),
    ),
    h("div", { class: "doc-body book-chapter-body", lang: entry.page.lang === lang ? undefined : entry.page.lang, dangerouslySetInnerHTML: { __html: entry.html } }),
  );
}

/** What an author sees in place of the book when `book.section` cannot be used. */
function problem(props: LayoutProps, found: BookProblem): ComponentChildren {
  const lang = props.page.lang;
  return h(
    "div",
    { class: ERROR_CLASS, role: "alert" },
    h("p", { class: "book-error-title" }, t(lang, "book_error_title")),
    h("p", null, t(lang, PROBLEM_KEY[found.reason], { section: found.section })),
  );
}

/** The article: a cover, the contents, and one section per chapter. */
function article(props: LayoutProps): ComponentChildren {
  const { site, page } = props;
  // `articleHtml` adds the focus stop on a scrolling code fence and the table wrapper, as on every page.
  let firstImage = true;
  const found = bookOf(site, page, (chapterPage) => {
    const html = articleHtml(chapterPage.html, chapterPage.lang, undefined, { eagerFirst: firstImage });
    if (hasImages(chapterPage.html)) firstImage = false;
    return html;
  });
  if (!found.ok) return h("article", { class: BOOK_CLASS, "data-pagefind-ignore": true }, problem(props, found));
  const lang = page.lang;
  return h(
    "article",
    { class: BOOK_CLASS, "data-pagefind-ignore": true },
    h("style", { "data-book-header": true, dangerouslySetInnerHTML: { __html: runningHeader(site.config.title, found.title) } }),
    cover(props, found),
    h(
      "nav",
      { class: CONTENTS_CLASS, "aria-labelledby": CONTENTS_ID },
      h("h2", { class: "book-contents-title", id: CONTENTS_ID }, t(lang, "book_contents")),
      h("ol", { class: "book-contents-list" }, found.nodes.map(contentsNode)),
    ),
    found.chapters.map((entry) => chapter(props, entry)),
  );
}

/**
 * The book: one navigation section as a single document, for printing or saving as a PDF. The
 * page's `book.section` names a branch of `site.nav` as group titles joined by `/` (`Guides/Install`,
 * optionally led by a list name such as `main`). The layout puts a cover, a contents list, and a
 * chapter for each page of the branch in navigation order, and shows an author error in place of the
 * book when the section is missing, unknown, or holds no page. It carries no site chrome, tells search
 * engines not to index it, and carries no Pagefind body, so it adds no duplicate search results.
 */
const book: Layout = (props) => {
  const { head } = props;
  const meta = [...head.meta.filter((tag) => tag.name.toLowerCase() !== "robots"), { name: "robots", content: "noindex" }];
  return renderBase({
    ...props,
    head: { ...head, meta },
    showSourceMode: false,
    footer: h(Fragment, null),
    main: article(props),
  });
};

export default book;
