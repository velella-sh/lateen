import { h } from "preact";
import type { Direction, Page, Site } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { guidanceOf, resolvedLanguages } from "./model.ts";

/** A language tag in the form matching compares: trimmed, lower case, `_` read as `-`. */
function tagKey(tag: string): string {
  return tag.trim().toLowerCase().replace(/_/g, "-");
}

function segments(path: string): string[] {
  return path.split("/").filter((part) => part !== "");
}

/** Languages the theme knows are written right to left, for a reader whose language has no page to read it from. */
const RTL = new Set(["ar", "fa", "he", "ur"]);

/**
 * The untranslated-page notice: a bar under the header, shown when the address asks for one configured
 * language (by its URL prefix) and the page says another. It is read in the language the reader asked for,
 * so it carries its own `lang` and `dir`, and the language the page really shows is isolated in `<bdi>`.
 * It is a plain paragraph, not a landmark or an alert, and it needs no script. Nothing is shown on a page
 * served in the language its address names, and a site with one language never shows it.
 */
export function translationNotice(site: Site, page: Pick<Page, "url" | "lang">) {
  const languages = resolvedLanguages(site.config);
  if (languages.length < 2) return null;

  const base = segments(site.config.base);
  let path = segments(page.url);
  if (base.length > 0 && base.every((part, index) => path[index] === part)) path = path.slice(base.length);

  const asked = languages
    .filter((language) => segments(language.prefix).length > 0)
    .filter((language) => segments(language.prefix).every((part, index) => path[index] === part))
    .sort((a, b) => segments(b.prefix).length - segments(a.prefix).length)[0];
  if (asked === undefined || tagKey(asked.code) === tagKey(page.lang)) return null;

  const shown = languages.find((language) => tagKey(language.code) === tagKey(page.lang));
  const dir: Direction =
    site.pages.find((candidate) => tagKey(candidate.lang) === tagKey(asked.code))?.dir ??
    (RTL.has(tagKey(asked.code).split("-")[0] ?? "") ? "rtl" : "ltr");
  const guidance = guidanceOf({ lang: asked.code, dir });

  return h(
    "p",
    { class: "translation-notice", lang: guidance.lang, dir: guidance.dir, "data-translation-notice": true },
    t(guidance.lang, "translation_missing"),
    " ",
    h("bdi", { lang: page.lang }, shown?.name ?? page.lang),
  );
}
