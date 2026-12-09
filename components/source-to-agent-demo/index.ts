import { createHash } from "node:crypto";
import { h } from "preact";
import type { Component } from "@velella/mizzen/contracts";
import { twinUrl } from "../../chrome/copy-markdown/twin.ts";
import { t } from "../../i18n/index.ts";
import { instanceId } from "../../src/page-ids.ts";
import { safeHref } from "../../src/url.ts";

export const directive = "source-to-agent-demo";

const sections = ["source", "prompt", "preview"] as const;

const demo: Component = ({ inline, page, props, site }) => {
  if (inline) return null;

  const { lang } = page;
  const text = (key: string) => t(lang, `source_agent_${key}`);
  const unavailable = () => h("p", null, text("unavailable"));
  const twin = page.url.startsWith("/") ? safeHref(twinUrl(page.url)) : undefined;
  // Mizzen filters restricted blocks from rendered HTML; a Markdown twin can still
  // contain their source. Only accept pages with no restricted block markers.
  if (twin === undefined || page.kind !== "doc" ||
    (page.visibility !== undefined && page.visibility !== "public") || site.access?.audience.length ||
    /:{3,}(?:private|audience)\b/.test(page.markdown)) {
    return unavailable();
  }

  const range = typeof props.lines === "string" ? /^([1-9]\d{0,7})(?:-([1-9]\d{0,7}))?$/.exec(props.lines) : null;
  const first = Number(range?.[1]);
  const last = Number(range?.[2] ?? range?.[1]);
  if (range === null || last < first || last - first >= 20 || typeof props.sha256 !== "string") return unavailable();

  const lines = page.markdown.split(/\r\n|\n|\r/);
  const selected = lines.slice(first - 1, last).join("\n");
  if (last > lines.length || selected.trim() === "" || selected.length > 4000 ||
    createHash("sha256").update(selected).digest("hex") !== props.sha256) return unavailable();

  const id = instanceId(page, directive, sections);
  const block = (content: string, addition?: string) =>
    h("pre", { class: "code source-agent-code", dir: "auto" }, h("code", null,
      addition === undefined ? null : h("span", { class: "source-agent-addition" }, addition), content));
  const prompt = `${text("instruction")}\n\n${selected}`;
  const preview = selected.split("\n").map((line) => `  ${line}`).join("\n");
  const selectionLabel = first === last
    ? t(lang, "source_agent_line", { first })
    : t(lang, "source_agent_lines", { first, last });

  return h("div", { class: directive, id },
    h("section", { "aria-labelledby": `${id}-source` },
      h("h2", { id: `${id}-source` }, text("source")),
      h("p", null, h("a", { href: twin }, text("markdown")), " · ", selectionLabel),
      block(selected)),
    h("section", { "aria-labelledby": `${id}-prompt` },
      h("h2", { id: `${id}-prompt` }, text("prompt")),
      h("p", null, text("scope")),
      block(prompt)),
    h("section", { "aria-labelledby": `${id}-preview` },
      h("h2", { id: `${id}-preview` }, text("preview")),
      h("p", null, text("read_only")),
      block(preview, `+ # ${text("requirement")}\n`)),
    h("p", null, h("a", { href: `#${id}` }, text("share"))));
};

export default demo;
