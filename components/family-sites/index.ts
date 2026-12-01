import { h } from "preact";
import type { Component } from "@velella/mizzen/contracts";
import { isRecord, textOf } from "../../src/guards.ts";
import { dataAt } from "../../src/report.ts";
import { t } from "../../i18n/index.ts";
import { baseOf, withBase } from "../../src/url.ts";
import cards, { card } from "../cards/index.ts";

/** The Markdown directive this component handles: `::family-sites{from=…}`. */
export const directive = "family-sites";

/** Default path in `site.data` of the family review data. */
export const DEFAULT_FROM = "family-review";

/** The tool name the review script writes into its data. */
export const FAMILY_REVIEW = "lateen/family-review";

export const OPTIONS = ["from"] as const;

export type FamilySitesProps = {
  /** `/`-separated path in `site.data` that holds the review data; defaults to `family-review`. */
  readonly from?: string;
};

/** One family site as the review recorded it. */
export interface FamilySite {
  readonly id: string;
  readonly title: string;
  readonly preset: string;
  readonly url: string;
  /** A root-relative path of the review shot, when the site was shot. */
  readonly cover?: string;
}

/** The sites of a review file, or undefined when the data is not one the review script wrote. */
export function familySitesOf(
  data: unknown,
): readonly FamilySite[] | undefined {
  if (
    !isRecord(data) ||
    data.tool !== FAMILY_REVIEW ||
    data.version !== 1 ||
    !Array.isArray(data.sites)
  )
    return undefined;
  return data.sites.flatMap((row): FamilySite[] => {
    if (!isRecord(row)) return [];
    const id = textOf(row.id);
    const title = textOf(row.title);
    const preset = textOf(row.preset);
    const url = textOf(row.url);
    if (
      id === undefined ||
      title === undefined ||
      preset === undefined ||
      url === undefined
    )
      return [];
    const cover = textOf(row.cover);
    return [
      { id, title, preset, url, ...(cover === undefined ? {} : { cover }) },
    ];
  });
}

/**
 * The family sites as cards: each shows the site's review shot, its name, its preset and a link to it.
 * It reads `site.data` and shows a visible note when the review data is absent, so the page never reads
 * as a finished list because the review did not run.
 */
const familySites: Component<FamilySitesProps> = ({ props, site, page }) => {
  const from =
    typeof props.from === "string" && props.from.trim() !== ""
      ? props.from.trim()
      : DEFAULT_FROM;
  const sites = familySitesOf(dataAt(site, from));
  if (sites === undefined) {
    return h(
      "p",
      { class: "report-missing", role: "note", "data-report": from },
      t(page.lang, "report_missing", { name: from }),
    );
  }
  const base = baseOf(site);
  return h(
    "div",
    { class: "family-sites", "data-report": from },
    cards({
      children: sites.map((entry, index) =>
        card({
          href: entry.url,
          title: entry.title,
          description: t(page.lang, "family_sites_preset", {
            preset: entry.preset,
          }),
          ...(entry.cover === undefined
            ? {}
            : {
                icon: h("img", {
                  src: withBase(base, entry.cover),
                  alt: "",
                  width: 1280,
                  height: 900,
                  loading: index < 4 ? "eager" : "lazy",
                }),
              }),
        }),
      ),
    }),
  );
};

export default familySites;
