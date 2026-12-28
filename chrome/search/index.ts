import { h } from "preact";
import type { ComponentChildren } from "preact";
import type { Chrome } from "@velella/mizzen/contracts";
import { ArrowDown, ArrowUp, CornerDownLeft, Search, X } from "lucide";
import { patternOf, t } from "../../i18n/index.ts";
import { icon } from "../../src/icon.ts";
import { resolveNetworkOptions } from "../../src/options.ts";
import { hasSearchPage } from "../../src/site-index.ts";
import { withBase } from "../../src/url.ts";
import askAgent from "../ask-agent/index.ts";
import commandPalette from "../command-palette/index.ts";
import type { SourceModeVisibility } from "../source-mode/state.ts";

/** Id the search field's label points to, and the one the listbox is named by; the page has one dialog. */
export const SEARCH_INPUT_ID = "search-input";

/** Id of the result list, which the field controls through `aria-controls`. */
export const SEARCH_RESULTS_ID = "search-results-list";

/**
 * The search dialog, extended into a command palette: a combobox field, a status region, and the
 * listbox it controls, which `client.ts` fills with options — the page results and the page's actions,
 * as rows of one model (this module). The actions are published by
 * `chrome/command-palette/` as inert JSON inside the same dialog, so there is still one dialog.
 * The dialog starts `hidden` and the header's search button stays `hidden`, so a visitor without
 * JavaScript never sees a control that would do nothing. `client.ts` removes both when it runs, and
 * keeps `aria-expanded` on the field in step with the dialog.
 *
 * The static markup carries only what is true before a script has drawn a row: the field's relationship
 * to the list, not an active option. `client.ts` adds and removes `aria-activedescendant` itself, so a
 * row the reader has not been given cannot be named, and a row that is gone stops being named.
 *
 * The `data-base` attribute tells `client.ts` where the Pagefind index sits on a site published under
 * a subfolder (`base: /example`), because the island cannot tell from its own URL.
 *
 * Every message the island shows travels as a `data-search-*` attribute in the page language: the
 * island has no access to the catalogs at run time, and the text is already escaped by the renderer.
 * Count and empty messages keep their `{n}` and `{query}` placeholders for the island to fill.
 */
const search = (props: Parameters<Chrome>[0] & SourceModeVisibility) => {
  const { network } = props.site;
  const networkSearch = resolveNetworkOptions(props.site.config.theme.options).search;
  const indexFolder = network?.projects.find((project) => project.current)?.search;
  return h(
    "dialog",
    {
      class: "search",
      "data-search": "",
      "data-base": props.site.config.base,
      ...(!networkSearch && indexFolder !== undefined ? { "data-search-index-folder": indexFolder } : {}),
      ...(!networkSearch || network === undefined ? {} : {
        "data-search-network": JSON.stringify(network),
        "data-search-project-failed": patternOf(props.page.lang, "search_project_failed"),
      }),
      "data-search-lang": props.page.lang,
      "data-search-loading": t(props.page.lang, "search_loading"),
      "data-search-searching": t(props.page.lang, "search_results_loading"),
      "data-search-failed": t(props.page.lang, "search_results_failed"),
      "data-search-empty": patternOf(props.page.lang, "search_results_empty"),
      "data-search-ready": t(props.page.lang, "search_ready"),
      "data-search-retry-failed": t(props.page.lang, "search_retry_failed"),
      "data-search-count-zero": patternOf(props.page.lang, "search_count_zero"),
      "data-search-count-one": patternOf(props.page.lang, "search_count_one"),
      "data-search-count-two": patternOf(props.page.lang, "search_count_two"),
      "data-search-count-few": patternOf(props.page.lang, "search_count_few"),
      "data-search-count-many": patternOf(props.page.lang, "search_count_many"),
      "data-search-count-other": patternOf(props.page.lang, "search_count_other"),
      "data-search-other-section": t(props.page.lang, "search_other_section"),
      "data-search-copied": t(props.page.lang, "copied"),
      "data-search-copy-failed": t(props.page.lang, "search_copy_failed"),
      "data-search-actions": t(props.page.lang, "command_actions"),
      "data-search-ask-heading": t(props.page.lang, "ask_agent_heading"),
      "data-search-ask-label": patternOf(props.page.lang, "ask_agent_label"),
      "data-search-ask-hint": t(props.page.lang, "ask_agent_hint"),
      "data-search-recent": t(props.page.lang, "search_recent"),
      "aria-label": t(props.page.lang, "search"),
      hidden: true,
    },
    h(
      "div",
      { class: "search-panel" },
      h(
        "div",
        { class: "search-field", role: "search" },
        h("label", { class: "search-label sr-only", for: SEARCH_INPUT_ID }, t(props.page.lang, "search")),
        icon({ node: Search }),
        h("input", {
          class: "search-input",
          id: SEARCH_INPUT_ID,
          type: "search",
          name: "q",
          // The query follows its own script, so a Persian phrase and a Latin identifier both read correctly.
          dir: "auto",
          placeholder: t(props.page.lang, "search_placeholder"),
          autocomplete: "off",
          // The field is the combobox the list belongs to, closed until `client.ts` opens the dialog.
          role: "combobox",
          "aria-haspopup": "listbox",
          "aria-expanded": "false",
          "aria-controls": SEARCH_RESULTS_ID,
          "aria-autocomplete": "list",
          "data-search-input": "",
        }),
        // Hidden and disabled until `client.ts` finds text to clear, so no-JS sees no dead control.
        h(
          "button",
          {
            type: "button",
            class: "search-clear iconbtn",
            "aria-label": t(props.page.lang, "search_clear"),
            "data-search-clear": "",
            hidden: true,
            disabled: true,
          },
          icon({ node: X }),
        ),
        h(
          "button",
          {
            type: "button",
            class: "search-close iconbtn",
            // The visible Esc chip is part of the name, so speech input can say what it sees.
            "aria-label": `${t(props.page.lang, "search_close")}, Esc`,
            "data-search-close": "",
          },
          icon({ node: X }),
          // A pointer with a keyboard sees the key that also closes the dialog; touch keeps the ×.
          h("kbd", { class: "search-close-key", "aria-hidden": "true" }, "Esc"),
        ),
      ),
      !networkSearch || (network?.projects.length ?? 0) < 2 ? null : h(
        "label",
        { class: "search-scope" },
        t(props.page.lang, "search_scope"),
        h(
          "select",
          { "data-search-scope": "" },
          h("option", { value: "project" }, t(props.page.lang, "search_scope_project")),
          h("option", { value: "all" }, t(props.page.lang, "search_scope_all")),
        ),
      ),
      h("p", { class: "search-status", role: "status", "data-search-status": "" }, ""),
      // Hidden and disabled until `client.ts` records a failed index load, so no-JS sees no dead control.
      h(
        "button",
        {
          type: "button",
          class: "search-retry",
          "data-search-retry": "",
          hidden: true,
          disabled: true,
        },
        t(props.page.lang, "search_retry"),
      ),
      h("div", { class: "ask-agent", "data-ask-agent": "", hidden: true }),
      h(
        "div",
        {
          class: "search-results",
          id: SEARCH_RESULTS_ID,
          role: "listbox",
          "aria-label": t(props.page.lang, "search"),
          "data-search-results": "",
        },
      ),
      // Hidden until `client.ts` has a query to carry to the results page; the href keeps the
      // control a real link before the island runs, but only when the site builds that page.
      h(
        "div",
        { class: "search-foot" },
        // The keys a keyboard reader can use; a touch screen has no keys, so the row hides there.
        h(
          "div",
          { class: "search-keys", "aria-hidden": "true" },
          h("span", null, h("kbd", null, icon({ node: ArrowUp })), h("kbd", null, icon({ node: ArrowDown })), t(props.page.lang, "search_hint_navigate")),
          h("span", null, h("kbd", null, icon({ node: CornerDownLeft })), t(props.page.lang, "search_hint_open")),
          h("span", null, h("kbd", null, "Esc"), t(props.page.lang, "search_hint_close")),
        ),
        h(
          "a",
          {
            class: "search-all",
            "data-search-all": "",
            ...(hasSearchPage(props.site)
              ? { href: withBase(props.site.config.base, "/search/") }
              : {}),
            hidden: true,
          },
          t(props.page.lang, "search_all_results"),
        ),
      ),
      commandPalette(props) as ComponentChildren,
      askAgent(props) as ComponentChildren,
    ),
  );
};

export default search;
