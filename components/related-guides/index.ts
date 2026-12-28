import { h } from "preact";
import type { ComponentChildren } from "preact";
import type { Component, Page, Site } from "@velella/mizzen/contracts";
import pager from "../../chrome/pager/index.ts";
import { compareGuides, guideIndexOf, isGuide } from "../../layouts/guide-index.ts";
import { t } from "../../i18n/index.ts";
import { tagsOf } from "../tags/index.ts";

/** Most guides the shared-tag list shows. */
export const RELATED_LIMIT = 4;

/** A page's tag labels, trimmed and without markup, for comparing two guides. */
function tags(page: Page): string[] {
  return tagsOf(page.frontMatter.tags).map((tag) => tag.label);
}

interface RelatedIndex {
  readonly byTag: ReadonlyMap<string, readonly Page[]>;
  readonly tagsByUrl: ReadonlyMap<string, readonly string[]>;
}

const relatedIndexes = new WeakMap<Site, RelatedIndex>();

/** Guides sorted as the related list sorts them, indexed by every tag label they carry. */
function relatedIndexOf(site: Site): RelatedIndex {
  const cached = relatedIndexes.get(site);
  if (cached !== undefined) return cached;
  const guides: Page[] = [];
  for (const page of site.pages) if (isGuide(page)) guides.push(page);
  guides.sort(compareGuides);
  const byTag = new Map<string, Page[]>();
  const tagsByUrl = new Map<string, readonly string[]>();
  for (const guide of guides) {
    const labels = [...new Set(tags(guide))];
    tagsByUrl.set(guide.url, labels);
    for (const label of labels) {
      const group = byTag.get(label);
      if (group === undefined) byTag.set(label, [guide]);
      else group.push(guide);
    }
  }
  const index = { byTag, tagsByUrl };
  relatedIndexes.set(site, index);
  return index;
}

/** The best shared-tag guides, in the list's order, skipping the page and its pager neighbours. */
function relatedOf(index: RelatedIndex, labels: readonly string[], excluded: ReadonlySet<string>): Page[] {
  const lists = labels.flatMap((label) => {
    const list = index.byTag.get(label);
    return list === undefined ? [] : [list];
  });
  const pointers = lists.map(() => 0);
  const seen = new Set<string>();
  const related: Page[] = [];
  while (related.length < RELATED_LIMIT) {
    let best: Page | undefined;
    for (let i = 0; i < lists.length; i += 1) {
      const list = lists[i]!;
      let at = pointers[i]!;
      while (at < list.length && seen.has(list[at]!.url)) at += 1;
      pointers[i] = at;
      const candidate = list[at];
      if (candidate !== undefined && (best === undefined || compareGuides(candidate, best) < 0)) best = candidate;
    }
    if (best === undefined) break;
    seen.add(best.url);
    for (let i = 0; i < lists.length; i += 1) {
      const list = lists[i]!;
      let at = pointers[i]!;
      while (at < list.length && seen.has(list[at]!.url)) at += 1;
      pointers[i] = at;
    }
    if (!excluded.has(best.url)) related.push(best);
  }
  return related;
}

/**
 * The guide footer: the previous and next guides of the page's tag group, then up to four other
 * built guides that share a tag with it. The previous and next guides are not repeated in the list.
 * A page with no neighbours and no shared tag renders nothing. Only `site.pages` is read, so a link
 * never points to a page the build did not write.
 */
const relatedGuides: Component = ({ page, site }) => {
  const position = guideIndexOf(site).byUrl.get(page.url);
  const group = position?.group;
  const index = position?.index ?? -1;
  const prev = index > 0 ? group?.guides[index - 1] : undefined;
  const next = index >= 0 ? group?.guides[index + 1] : undefined;

  const excluded = new Set<string>([page.url]);
  if (prev !== undefined) excluded.add(prev.url);
  if (next !== undefined) excluded.add(next.url);

  const relatedIndex = relatedIndexOf(site);
  const labels = relatedIndex.tagsByUrl.get(page.url) ?? [...new Set(tags(page))];
  const related = relatedOf(relatedIndex, labels, excluded);

  if (prev === undefined && next === undefined && related.length === 0) return null;

  return h(
    "div",
    { class: "related-guides" },
    pager({
      page,
      site,
      trail: [],
      pager: {
        ...(prev === undefined ? {} : { prev }),
        ...(next === undefined ? {} : { next }),
      },
    }) as ComponentChildren,
    related.length === 0
      ? null
      : h(
          "section",
          { class: "related-guides-more" },
          h("h2", { class: "related-guides-heading" }, t(page.lang, "related_guides")),
          h(
            "ul",
            { class: "related-guides-list" },
            ...related.map((guide) =>
              h(
                "li",
                { class: "related-guides-item" },
                h("a", { class: "related-guides-link", href: guide.url }, guide.title),
              ),
            ),
          ),
        ),
  );
};

export default relatedGuides;
