import { h } from "preact";
import type { Component } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { isRecord } from "../../src/guards.ts";
import { instanceId } from "../../src/page-ids.ts";
import { formatNumber } from "../../src/report.ts";
import { baseOf, safeHref } from "../../src/url.ts";

export const directive = "whats-changed-story";

const kinds = ["added", "removed", "moved", "changed"] as const;
const hash = (value: unknown) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value) ? value : undefined;

// Render only the fields we read from Mizzen's public site-diff schema. Extra fields are forward compatible.
function entriesOf(value: unknown, moved: boolean) {
  if (!Array.isArray(value)) return undefined;
  const entries = [];
  for (const entry of value) {
    if (!isRecord(entry)) return undefined;
    const path = moved ? entry.to : entry.url;
    const from = moved ? entry.from : undefined;
    if (typeof path !== "string" || !path.startsWith("/")) return undefined;
    if (moved && (typeof from !== "string" || !from.startsWith("/"))) return undefined;
    if (!moved && typeof entry.title !== "string") return undefined;
    entries.push({ path, from: typeof from === "string" ? from : undefined, title: typeof entry.title === "string" && !moved ? entry.title : undefined });
  }
  return entries;
}

function reportOf(value: unknown) {
  if (!isRecord(value) || value.version !== 1 || value.schemaVersion !== 1 || !isRecord(value.pages)) return undefined;
  const base = isRecord(value.base) ? hash(value.base.hash) : undefined;
  const head = isRecord(value.head) ? hash(value.head.hash) : undefined;
  if (base === undefined || head === undefined || value.identical !== (base === head)) return undefined;
  const groups = [];
  for (const kind of kinds) {
    const entries = entriesOf(value.pages[kind], kind === "moved");
    if (entries === undefined || (base === head && entries.length > 0)) return undefined;
    groups.push({ kind, entries });
  }
  return { base, head, groups };
}

const pathLabel = (path: string) => h("code", null, h("bdi", { dir: "ltr" }, path));

const story: Component = ({ props, page, site, inline }) => {
  if (inline) return null;
  const lang = page.lang ?? site.config.lang ?? "en";
  const key = typeof props.from === "string" ? props.from : "site-diff";
  const report = reportOf(Object.hasOwn(site.data, key) ? site.data[key] : undefined);
  if (report === undefined) return h("p", null, t(lang, "whats_changed_unavailable"));

  const id = instanceId(page, directive, kinds);
  const builds = t(lang, "whats_changed_builds", {
    base: `\u2066${report.base.slice(0, 7)}\u2069`,
    head: `\u2066${report.head.slice(0, 7)}\u2069`,
  });
  const labels = (kind: typeof kinds[number]) => t(lang, kind === "changed" ? "whats_changed_modified" : `version_diff_${kind}`);
  const nonempty = report.groups.filter(({ entries }) => entries.length > 0);
  const local = props.local === "true" || props.local === true;

  return h("div", {
    class: "whats-changed-story",
    "data-visit-base": local ? report.base : undefined,
    "data-visit-head": local ? report.head : undefined,
    "data-visit-site": local ? baseOf(site) : undefined,
  },
  h("p", null, builds),
  local && nonempty.length > 0 && h("p", { hidden: true, "data-visit-note": "" }, h("strong", null, t(lang, "whats_changed_since_visit"))),
  nonempty.length === 0 ? h("p", null, t(lang, "whats_changed_empty")) : h("p", null,
    report.groups.map(({ kind, entries }, index) => {
    const count = t(lang, "whats_changed_count", { count: formatNumber(lang, entries.length), kind: labels(kind) });
      return h("span", { key: kind }, index > 0 && " · ", entries.length === 0 ? count : h("a", { href: `#${id}-${kind}` }, count));
    }),
  ),
  nonempty.map(({ kind, entries }) => h("section", { key: kind, "aria-labelledby": `${id}-${kind}` },
    h("h2", { id: `${id}-${kind}` }, labels(kind)),
    h("ul", null, entries.map(({ path, from, title }, index) => {
      const href = kind === "removed" || /[\u0000-\u001f\u007f]/.test(path) ? undefined : safeHref(path);
      const link = href === undefined ? pathLabel(path) : h("a", { href }, pathLabel(path));
      return h("li", { key: index }, from === undefined
        ? [title && h("bdi", null, title), title && " — ", link]
        : [t(lang, "whats_changed_from"), " ", pathLabel(from), " ", t(lang, "whats_changed_to"), " ", link]);
    })),
  )));
};

export default story;
