import { h } from "preact";
import type { Chrome, Heading, Page } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";

/** Id of the visible heading that names the navigation landmark. */
const TITLE_ID = "toc-title";

/**
 * Headings the TOC shows, in document order: the levels the page's `toc` range lists (2 to 3 when the
 * engine gives none), without a heading flagged `{.no-toc}`. A page whose `toc` is `false` lists none.
 */
function entries(page: Pick<Page, "headings" | "toc">): Heading[] {
  if (page.toc === false) return [];
  const min = page.toc?.min ?? 2;
  const max = page.toc?.max ?? 3;
  return page.headings.filter((heading) => heading.toc !== false && heading.depth >= min && heading.depth <= max);
}

function link(heading: Heading) {
  return h("a", { href: `#${heading.id}` }, heading.text);
}

/** Keep the same heading hierarchy in the column and the narrow-screen disclosure, at any listed depth. */
function nestedList(items: readonly Heading[]) {
  type Node = { heading: Heading; children: Node[] };
  const roots: Node[] = [];
  const stack: Node[] = [];
  for (const heading of items) {
    const node: Node = { heading, children: [] };
    while (stack.length > 0 && stack[stack.length - 1]!.heading.depth >= heading.depth) stack.pop();
    (stack.length > 0 ? stack[stack.length - 1]!.children : roots).push(node);
    stack.push(node);
  }
  const render = (nodes: readonly Node[]): ReturnType<typeof h> =>
    h(
      "ul",
      null,
      nodes.map((node) => h("li", null, link(node.heading), node.children.length > 0 ? render(node.children) : null)),
    );
  return render(roots);
}

/** On this page: the sticky navigation landmark shown beside the article on wide screens. */
const toc: Chrome = ({ page }) => {
  const items = entries(page);
  if (items.length < 2) return null;
  const label = t(page.lang, "on_this_page");

  return h("nav", { class: "toc", "aria-labelledby": TITLE_ID }, h("h2", { id: TITLE_ID }, label), nestedList(items));
};

/**
 * The same entries in a native `<details>` at the start of the article. Closed by default and fully
 * usable without JavaScript; `ui.css` shows it below the aside breakpoint and hides it above it. The
 * summary carries an empty label the existing scrollspy island fills with the heading being read.
 */
export const tocFold: Chrome = ({ page }) => {
  const items = entries(page);
  if (items.length < 2) return null;

  return h(
    "details",
    { class: "toc-fold" },
    h(
      "summary",
      null,
      h("span", { class: "toc-fold-title" }, t(page.lang, "on_this_page")),
      // Empty until the scrollspy island names the section being read; without it the summary stays static.
      h("span", { class: "toc-fold-current", "data-toc-current": "" }),
    ),
    nestedList(items),
  );
};

export default toc;
