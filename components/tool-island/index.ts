import { h } from "preact";
import type { ComponentProps, ToolIsland } from "@velella/mizzen/contracts";
import { patternOf, t } from "../../i18n/index.ts";
import { STRING_KEYS, SUPPORTED_CONTRACT, type StringKey } from "./contract.ts";

export { directive } from "./contract.ts";

/** The key under `site.data` where the engine puts each tool page's island, by page URL. */
export const TOOL_ISLANDS_KEY = "tool-islands";

/** Props from the directive: `::tool-island{title="Check a file" fallback="Run it from the command line" href="/cli/"}`. */
export type ToolIslandProps = {
  /** The tool's heading; the page title when absent. */
  title?: string;
  /** The way to do the same thing without JavaScript, one sentence. */
  fallback?: string;
  /** Where that other way lives; a root-relative or http(s) address. */
  href?: string;
  /** Keep file and paste inputs local, out of the URL and share-link state. */
  privateInputs?: boolean | string;
  /** Label for the shared public input field (such as a repository selector). */
  urlLabel?: string;
  /** Notice from the page author shown before the explicit network approval action. */
  networkNotice?: string;
  /** Label for the explicit network approval button. */
  networkAction?: string;
};

/** Root-relative (not protocol-relative) or http(s); any other address leaves the fallback as plain text. */
const SAFE_URL = /^(?:\/(?![/\\])|https?:\/\/)[^\s"'<>\\]*$/i;

/** The island the engine built for this page, if the page declares a tool module. */
export function islandOf(data: Readonly<Record<string, unknown>>, url: string): ToolIsland | undefined {
  const all = data[TOOL_ISLANDS_KEY];
  if (typeof all !== "object" || all === null) return undefined;
  const island = (all as Readonly<Record<string, unknown>>)[url];
  if (typeof island !== "object" || island === null) return undefined;
  const { src, contractVersion } = island as Partial<ToolIsland>;
  return typeof src === "string" && typeof contractVersion === "number" ? (island as ToolIsland) : undefined;
}

/** Every message the island says, in the page language. */
export function stringsOf(lang: string): Record<StringKey, string> {
  const out = {} as Record<StringKey, string>;
  for (const key of STRING_KEYS) out[key] = patternOf(lang, `tool_island_${key}`);
  return out;
}

/**
 * The tool frame. The server writes the heading, the author's description, the way to do the same
 * thing without JavaScript, and an input frame that stays hidden until the island has loaded the
 * tool module and knows which inputs it takes. The module draws nothing: this component draws every
 * input, state and result, so a tool is the same on every site. A page without a tool module renders
 * the description only.
 */
export default function toolIsland({ props, page, site, html }: ComponentProps<ToolIslandProps>) {
  const lang = site.config.lang;
  const island = islandOf(site.data, page.url);
  const title = typeof props.title === "string" && props.title.trim() !== "" ? props.title.trim() : page.title;
  const id = "tool-island";
  const description = h("div", { class: "tool-island-about", dangerouslySetInnerHTML: { __html: html } });
  const heading = h("h2", { class: "tool-island-title", id: `${id}-title` }, title);
  if (island === undefined) return h("section", { class: "tool-island", "aria-labelledby": `${id}-title` }, heading, description);

  const fallback = typeof props.fallback === "string" && props.fallback.trim() !== "" ? props.fallback.trim() : t(lang, "tool_island_nojs");
  const href = typeof props.href === "string" && SAFE_URL.test(props.href.trim()) ? props.href.trim() : undefined;
  const privateInputs = props.privateInputs === true || props.privateInputs === "true";
  const urlLabel = typeof props.urlLabel === "string" && props.urlLabel.trim() !== "" ? props.urlLabel.trim() : t(lang, "tool_island_url_label");
  const networkNotice = typeof props.networkNotice === "string" && props.networkNotice.trim() !== "" ? props.networkNotice.trim() : t(lang, "tool_island_network_notice");
  const networkAction = typeof props.networkAction === "string" && props.networkAction.trim() !== "" ? props.networkAction.trim() : t(lang, "tool_island_network_approve");
  const label = (suffix: string) => `${id}-${suffix}`;

  return h(
    "section",
    {
      class: "tool-island",
      "data-tool-island": "",
      "data-src": island.src,
      "data-contract": String(Math.min(island.contractVersion, SUPPORTED_CONTRACT)),
      "data-network": island.network ? "true" : "false",
      "data-private-inputs": privateInputs ? "true" : "false",
      "data-data": JSON.stringify(island.data),
      "data-strings": JSON.stringify(stringsOf(lang)),
      "aria-labelledby": label("title"),
    },
    heading,
    description,
    h(
      "p",
      { class: "tool-island-nojs", "data-tool-nojs": "" },
      t(lang, "tool_island_nojs_lead"),
      " ",
      href === undefined ? fallback : h("a", { href }, fallback),
    ),
    h(
      "div",
      { class: "tool-island-frame", "data-tool-frame": "", hidden: true },
      h(
        "form",
        { class: "tool-island-form", "data-tool-form": "", noValidate: true },
        h(
          "div",
          { class: "tool-island-input tool-island-file", "data-tool-file": "", hidden: true },
          h("label", { class: "tool-island-drop", for: label("file") }, h("span", { class: "tool-island-label" }, t(lang, "tool_island_file_label")), h("span", { class: "tool-island-hint" }, t(lang, "tool_island_file_hint"))),
          h("input", { class: "tool-island-file-input", id: label("file"), type: "file", "data-tool-file-input": "" }),
        ),
        h(
          "div",
          { class: "tool-island-input tool-island-paste", "data-tool-paste": "", hidden: true },
          h("label", { class: "tool-island-label", for: label("paste") }, t(lang, "tool_island_paste_label")),
          h("textarea", { class: "tool-island-paste-input", id: label("paste"), rows: 6, spellcheck: false, "data-tool-paste-input": "" }),
        ),
        privateInputs || island.network
          ? h(
              "div",
              { class: "tool-island-input tool-island-url-field", "data-tool-url": "", hidden: true },
              h("label", { class: "tool-island-label", for: label("url") }, urlLabel),
              h("input", { class: "tool-island-url-input", id: label("url"), type: "text", spellcheck: false, "data-tool-url-input": "" }),
            )
          : h("p", { class: "tool-island-url", "data-tool-url": "", hidden: true }, t(lang, "tool_island_url_hint")),
        island.network
          ? h("p", { class: "tool-island-network-notice", id: label("network-notice"), "data-tool-network-notice": "", hidden: true }, networkNotice)
          : null,
        h(
          "div",
          { class: "tool-island-actions" },
          h("button", { class: "btn", type: "submit", "data-tool-run": "" }, t(lang, "tool_island_run")),
          island.network
            ? h("button", { class: "btn", type: "button", "data-tool-approve": "", "aria-describedby": label("network-notice"), hidden: true }, networkAction)
            : null,
          h("button", { class: "btn", type: "button", "data-variant": "outline", "data-tool-cancel": "", hidden: true }, t(lang, "tool_island_cancel")),
          h("button", { class: "btn", type: "button", "data-variant": "outline", "data-tool-copy": "", hidden: true }, t(lang, "tool_island_copy")),
        ),
      ),
      h("p", { class: "tool-island-status", role: "status", "aria-live": "polite", "data-tool-status": "" }),
      h("div", { class: "tool-island-result", "data-tool-result": "", hidden: true }),
    ),
  );
}
