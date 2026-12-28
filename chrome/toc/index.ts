import { h } from "preact";
import { PanelRightClose } from "lucide";
import type { Chrome, Heading, Page } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { icon } from "../../src/icon.ts";
import { tocCollapsible } from "../../src/options.ts";

/** Id of the visible heading that names the navigation landmark. */
const TITLE_ID = "toc-title";

/** Id of the list the collapse button controls. */
const LIST_ID = "toc-list";

/** The entries and hierarchy per heading list, reused by the outline, fold, and tools toggle on one page. */
const entryCache = new WeakMap<readonly Heading[], Map<string, Heading[]>>();
type Node = { heading: Heading; children: Node[] };
const hierarchyCache = new WeakMap<readonly Heading[], Node[]>();

/**
 * Headings the TOC shows, in document order: the levels the page's `toc` range lists (2 to 3 when the
 * engine gives none), without a heading flagged `{.no-toc}`. A page whose `toc` is `false` lists none.
 */
function entries(page: Pick<Page, "headings" | "toc">): Heading[] {
  if (page.toc === false) return [];
  const min = page.toc?.min ?? 2;
  const max = page.toc?.max ?? 3;
  let byRange = entryCache.get(page.headings);
  if (byRange === undefined) {
    byRange = new Map();
    entryCache.set(page.headings, byRange);
  }
  const key = `${min}:${max}`;
  const cached = byRange.get(key);
  if (cached !== undefined) return cached;
  const filtered = page.headings.filter((heading) => heading.toc !== false && heading.depth >= min && heading.depth <= max);
  byRange.set(key, filtered);
  return filtered;
}

function link(heading: Heading) {
  return h("a", { href: `#${heading.id}` }, heading.text);
}

/** Keep the same heading hierarchy in the column and the narrow-screen disclosure, at any listed depth. */
function nestedList(items: readonly Heading[], id?: string) {
  let roots = hierarchyCache.get(items);
  if (roots === undefined) {
    roots = [];
    const stack: Node[] = [];
    for (const heading of items) {
      const node: Node = { heading, children: [] };
      while (stack.length > 0 && stack[stack.length - 1]!.heading.depth >= heading.depth) stack.pop();
      (stack.length > 0 ? stack[stack.length - 1]!.children : roots).push(node);
      stack.push(node);
    }
    hierarchyCache.set(items, roots);
  }
  const render = (nodes: readonly Node[]): ReturnType<typeof h> =>
    h(
      "ul",
      id !== undefined && nodes === roots ? { id } : {},
      nodes.map((node) => h("li", null, link(node.heading), node.children.length > 0 ? render(node.children) : null)),
    );
  return render(roots);
}

/**
 * The collapse button. It starts `hidden`: the scroll-spy island reveals it, so a visitor without
 * JavaScript sees an open outline and no control that would do nothing. Both labels are in the markup
 * and the stylesheet shows the one that matches `aria-expanded`.
 */
function collapseButton(lang: string) {
  return h(
    "button",
    { type: "button", class: "toc-toggle", hidden: true, "aria-expanded": "true", "aria-controls": LIST_ID, "data-toc-toggle": "" },
    icon({ node: PanelRightClose, class: "toc-toggle-icon" }),
    h("span", { class: "toc-toggle-hide" }, t(lang, "toc_hide")),
    h("span", { class: "toc-toggle-show" }, t(lang, "toc_show")),
  );
}

/**
 * The same control as a row of the Page tools menu, for the doc layout: it hides the outline while the
 * outline is open, so the outline column keeps only its list. Like the outline's own button it starts
 * `hidden` and the island reveals it; it is `null` when the page lists no outline or the site turns
 * the button off.
 */
export const outlineToggle: Chrome = ({ site, page }) => {
  if (entries(page).length < 2 || !tocCollapsible(site.config.theme.options)) return null;
  return h(
    "button",
    {
      type: "button",
      class: "page-tools-outline",
      hidden: true,
      "aria-expanded": "true",
      "aria-controls": LIST_ID,
      "data-toc-toggle": "tools",
    },
    icon({ node: PanelRightClose, class: "row-icon toc-toggle-icon" }),
    h("span", { class: "toc-toggle-hide" }, t(page.lang, "toc_hide")),
    h("span", { class: "toc-toggle-show" }, t(page.lang, "toc_show")),
  );
};

/**
 * On this page: the sticky navigation landmark shown beside the article on wide screens. When the
 * outline lists level 4, `data-toc-deep` lets the scroll-spy keep only the branch being read open.
 */
const toc: Chrome = ({ site, page }) => {
  const items = entries(page);
  if (items.length < 2) return null;
  const label = t(page.lang, "on_this_page");
  const collapsible = tocCollapsible(site.config.theme.options);
  const deep = items.some((heading) => heading.depth >= 4);

  return h(
    "nav",
    { class: "toc", "aria-labelledby": TITLE_ID, ...(deep ? { "data-toc-deep": "" } : {}) },
    h("div", { class: "toc-head" }, h("h2", { id: TITLE_ID }, label), collapsible ? collapseButton(page.lang) : null),
    nestedList(items, LIST_ID),
  );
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
