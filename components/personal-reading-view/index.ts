import { h } from "preact";
import { ChevronDown } from "lucide";
import type { ComponentProps } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { icon } from "../../src/icon.ts";
import { defaultReadingSettings, readingFields, readingOptions } from "./model.ts";

export const directive = "personal-reading-view";

export default function personalReadingView({ html, page, site, inline }: ComponentProps) {
  if (inline) return h("span", { dangerouslySetInnerHTML: { __html: html } });
  const message = (key: string) => t(page.lang ?? site.config.lang, `reading_view_${key}`);

  return h("div", {
    "data-reading-view": true,
    "data-reading-base": site.config.base,
    "data-reading-copied": message("copied"),
    "data-reading-invalid": message("invalid"),
    "data-reading-reset": message("reset_done"),
  },
  h("details", { class: "reading-view-settings", open: true, hidden: true },
    h("summary", null, message("settings"), icon({ node: ChevronDown })),
    h("div", { class: "reading-view-options" }, readingFields.map((key) =>
      h("label", { key }, message(key), h("select", { name: key }, readingOptions[key].map((value) =>
        h("option", { value, selected: value === defaultReadingSettings[key] }, message(value.replaceAll("-", "_"))),
      ))),
    )),
    h("div", { class: "reading-view-actions" },
      h("button", { type: "button", "data-reading-copy": true }, message("copy")),
      h("button", { type: "button", "data-reading-clear": true }, message("reset")),
      h("span", { role: "status" }),
    ),
    h("label", { class: "reading-view-link", hidden: true }, message("manual"),
      h("input", { type: "text", readOnly: true, dir: "ltr" }),
    ),
  ),
  h("div", { class: "reading-view-sample", dangerouslySetInnerHTML: { __html: html } }));
}
