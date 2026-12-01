import { h } from "preact";
import type { ComponentProps, Page } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { textOf } from "../../src/guards.ts";
import { inlinePopoverId, labelText } from "../../src/inline-popover.ts";
import { findTerm, glossaryPage, selectTerms } from "../../src/terms.ts";
import { baseOf, withBase } from "../../src/url.ts";

/** The Markdown directive this component handles: `:abbr[API]{title="Application programming interface"}`. */
export const directive = "abbr";

/** The options the directive reads; the docs page lists exactly these. */
export const ABBR_OPTIONS = ["title"] as const;

/** Class on the wrapper. */
export const ABBR_CLASS = "abbr";

/** Class on the trigger: the abbreviation as the author wrote it. */
export const LABEL_CLASS = "abbr-label";

/** Class on the panel that holds the expansion. */
export const PANEL_CLASS = "abbr-panel";

/** Class on the expansion printed in brackets after the first use on a page. */
export const PRINT_CLASS = "abbr-print";

/** Class on the visible author error shown when the explanation is missing. */
export const MISSING_CLASS = "abbr-missing";

/** Props from the directive. Every value is a string. */
export type AbbrProps = { title?: string };

/** Abbreviations already expanded on a page, so print shows each expansion once, after its first use. */
const seen = new WeakMap<Page, Set<string>>();

/** True the first time `key` is asked for on `page`, and false after that. */
export function firstUse(page: Page, key: string): boolean {
  let keys = seen.get(page);
  if (keys === undefined) seen.set(page, (keys = new Set()));
  if (keys.has(key)) return false;
  keys.add(key);
  return true;
}

/**
 * An abbreviation with its explanation. It is an `<abbr>` with a `title`, so it reads without
 * JavaScript; a button opens the same text in a native popover for keyboard and touch; and print
 * shows the expansion in brackets once, after the first use. When the site's glossary has the same
 * word, the panel links to it instead of repeating the definition.
 */
export default function abbr({ props, html, page, site }: ComponentProps<AbbrProps>) {
  const label = labelText(html);
  const title = textOf(props.title);

  if (title === undefined) {
    return h(
      "span",
      { class: `${ABBR_CLASS} ${MISSING_CLASS}` },
      h("span", { dangerouslySetInnerHTML: { __html: html } }),
      h("span", { class: "abbr-error" }, ` (${t(page.lang, "abbr_missing_title")})`),
    );
  }

  const glossary = glossaryPage(site, page.lang);
  const term = findTerm(selectTerms(site, page.lang), label);
  const href =
    glossary !== undefined && term !== undefined ? `${withBase(baseOf(site), glossary)}#${term.id}` : undefined;
  const panelId = inlinePopoverId(page);
  const first = firstUse(page, `${label}\u0000${title}`);

  return h(
    "span",
    { class: ABBR_CLASS },
    h(
      "button",
      { type: "button", class: LABEL_CLASS, popovertarget: panelId },
      // The label is the engine's rendered children HTML; the title is text, never markup.
      h("abbr", { title, dangerouslySetInnerHTML: { __html: html } }),
    ),
    h("abbr", { class: "inline-popover-fallback", title, dangerouslySetInnerHTML: { __html: html } }),
    h(
      "span",
      { class: PANEL_CLASS, id: panelId, popover: "auto" },
      title,
      href === undefined ? null : [" ", h("a", { class: "abbr-link", href }, t(page.lang, "term_link"))],
    ),
    first ? h("span", { class: PRINT_CLASS }, ` (${title})`) : null,
  );
}
