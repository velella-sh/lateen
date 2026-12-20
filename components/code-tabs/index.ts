import { h, type ComponentChildren } from "preact";
import { parseJson } from "../../src/guards.ts";
import type { ComponentProps } from "@velella/mizzen/contracts";

/** Class on the outer element; `style.css` styles it, and `client.ts` finds it by `data-code-tabs`. */
export const CODE_TABS_CLASS = "code-tabs";

/** Class on the tab list (`role="tablist"`). It starts `hidden` and the island reveals it. */
export const TABLIST_CLASS = "code-tabs-list";

/** Class on each tab button (`role="tab"`). */
export const TAB_CLASS = "code-tabs-tab";

/** Class on each panel: one code block with its title. */
export const PANEL_CLASS = "code-tabs-panel";

/** Class on each panel's title. Visible without JavaScript; the island hides it, since the tab shows it. */
export const TITLE_CLASS = "code-tabs-title";

/** Class on the element that holds one code block. */
export const BODY_CLASS = "code-tabs-body";

/** Attribute on each tab with the fragment that opens it (`install-pnpm`), without the `#`. */
export const TAB_FRAGMENT_ATTR = "data-tab-fragment";

/** Id prefix used when the directive gives none. */
export const DEFAULT_ID = "code-tabs";

export type CodeTabsProps = {
  /** Prefix for this group's element ids. Give each group on a page its own id. */
  id?: string;
  /** JSON array of tab labels, one per code block in order: `["npm","pnpm"]`. A missing label reads as its position. */
  labels?: string;
  /**
   * Sync key: groups on the page with the same value switch together, and only within this page.
   * `sync.ts` reads it from `data-tab-group`. Ungrouped groups keep their page-wide, remembered behavior.
   */
  group?: string;
};

/** Each `<pre>` block in the rendered body, as its own HTML string, in order. */
export function blocks(html: string): string[] {
  return [...html.matchAll(/<pre\b[\s\S]*?<\/pre>/gi)].map((match) => match[0]);
}

/** The labels from the JSON prop. Anything that is not a JSON array gives none; non-string items read as empty. */
export function parseLabels(raw: string | undefined): string[] {
  if (!raw) return [];
  const value = parseJson(raw);
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === "string" ? item : ""));
}

/** The id prefix, reduced to letters, digits, `-` and `_` so a prop cannot break the markup. */
export function idBase(raw: string | undefined): string {
  return slug(raw) || DEFAULT_ID;
}

/** A label reduced to the same characters as an id prefix, so a fragment stays a plain word. */
function slug(raw: string | undefined): string {
  return (raw ?? "").trim().replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "");
}

/** The fragment key a tab label gets: its slug, else its position, with repeats numbered. */
export function tabFragments(base: string, labels: readonly string[]): string[] {
  const used = new Set<string>();
  return labels.map((label, i) => {
    const key = slug(label) || String(i + 1);
    let fragment = `${base}-${key}`;
    for (let n = 2; used.has(fragment); n += 1) fragment = `${base}-${key}-${n}`;
    used.add(fragment);
    return fragment;
  });
}

/** The sync group name, trimmed; a missing or blank value means the group is not grouped. */
export function groupName(raw: string | undefined): string | undefined {
  const name = (raw ?? "").trim();
  return name || undefined;
}

/**
 * A group of code blocks as tabs. Without JavaScript every block shows stacked under its title. The island
 * (`client.ts`) turns the titles into a WAI-ARIA tab list and shows one block at a time. A body with no code
 * block is kept whole, with no tabs, so nothing is dropped.
 */
export default function codeTabs({ props, html }: ComponentProps<CodeTabsProps>) {
  const group = groupName(props.group);
  // A named group also prefixes ids, so a group-only directive keeps its ids apart from other groups.
  const base = idBase(props.id ?? group);
  // `data-tab-group` is the sync key `sync.ts` reads; an ungrouped root has no attribute at all.
  const root = { class: CODE_TABS_CLASS, "data-code-tabs": "", ...(group ? { "data-tab-group": group } : {}) };
  const htmlBlocks = blocks(html);
  if (htmlBlocks.length === 0) {
    return h("div", root, h("div", { class: BODY_CLASS, dangerouslySetInnerHTML: { __html: html } }));
  }

  const bodies = htmlBlocks.map((block) => h("div", { class: BODY_CLASS, dangerouslySetInnerHTML: { __html: block } }));
  return codeTabFrame(bodies, parseLabels(props.labels), base, group);
}

/** Shared frame for Markdown fences and server-rendered request samples. */
export function codeTabFrame(bodies: readonly ComponentChildren[], labels: readonly string[], base: string, group?: string) {
  const root = { class: CODE_TABS_CLASS, "data-code-tabs": "", ...(group ? { "data-tab-group": group } : {}) };
  const names = bodies.map((_, i) => labels[i]?.trim() || String(i + 1));
  const fragments = tabFragments(base, names);

  const tabs = names.map((label, i) =>
    h(
      "button",
      {
        type: "button",
        class: TAB_CLASS,
        role: "tab",
        id: `${base}-tab-${i + 1}`,
        "data-tab-fragment": fragments[i],
        "aria-controls": `${base}-panel-${i + 1}`,
        "aria-selected": i === 0 ? "true" : "false",
        tabindex: i === 0 ? 0 : -1,
      },
      label,
    ),
  );

  const panels = names.map((label, i) =>
    h(
      "div",
      { class: PANEL_CLASS, id: `${base}-panel-${i + 1}` },
      h("h3", { class: TITLE_CLASS, id: `${base}-title-${i + 1}` }, label),
      bodies[i],
    ),
  );

  return h(
    "div",
    root,
    h("div", { class: TABLIST_CLASS, role: "tablist", hidden: true }, tabs),
    panels,
  );
}
