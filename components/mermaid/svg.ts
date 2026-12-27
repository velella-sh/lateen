/* Output hardening for the rendered diagram: HTML escaping, JSON safe inside a `<script>`, and the
 * accessible name and role added to the SVG after anything that would run in the browser is removed. */

import type { MermaidRecord } from "./model.ts";

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replace(/"/g, "&quot;");
}

/** JSON safe inside a `<script>` element: a `<` can never close the tag early. */
export function recordJson(record: MermaidRecord): string {
  return JSON.stringify(record).replace(/</g, "\\u003c");
}

/**
 * Adds the accessible name and role to a rendered SVG, and removes anything that would run in the
 * browser. Mermaid's own script and event hooks stay out of the page: rendering happened at build time.
 */
export function accessibleSvg(svg: string, alt: string): string {
  let out = svg;
  for (;;) {
    const next = out.replace(/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi, "");
    if (next === out) break;
    out = next;
  }
  for (;;) {
    const next = out.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
    if (next === out) break;
    out = next;
  }
  out = out.replace(/\srole\s*=\s*(?:"[^"]*"|'[^']*')/i, "");
  out = out.replace(/<svg\b/i, '<svg role="img"');
  if (alt !== "") {
    out = out.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
      const clean = attrs.replace(/\saria-label\s*=\s*(?:"[^"]*"|'[^']*')/i, "");
      return `<svg${clean} aria-label="${escapeAttr(alt)}"><title>${escapeHtml(alt)}</title>`;
    });
  }
  return out;
}

/**
 * The diagram's drawn width in CSS pixels, read from its `viewBox`. The shared Mermaid stylesheet uses
 * it so a diagram keeps the size it was drawn at: a small one stays its natural size, and one wider than
 * the column scrolls inside its own frame instead of shrinking until its labels are unreadable.
 * Returns `undefined` when the SVG carries no usable `viewBox`.
 */
export function naturalWidth(svg: string): number | undefined {
  const match = /\bviewBox\s*=\s*"([^"]+)"/i.exec(svg);
  if (match === null) return undefined;
  const parts = match[1]!.trim().split(/[\s,]+/).map(Number);
  const width = parts[2];
  return width !== undefined && Number.isFinite(width) && width > 0 ? Math.ceil(width) : undefined;
}

/**
 * A copy of a rendered SVG whose ids all carry `prefix`, with the references to them (`url(#id)`, `#id`
 * in links and styles, `aria-labelledby`) rewritten to match. A diagram shown twice on a page, inline and
 * in its zoom panel, then never repeats an id.
 */
export function prefixIds(svg: string, prefix: string): string {
  const ids = new Set<string>();
  for (const match of svg.matchAll(/\sid\s*=\s*"([^"]+)"/g)) ids.add(match[1]!);
  let out = svg;
  for (const id of [...ids].sort((a, b) => b.length - a.length)) {
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out
      .replace(new RegExp(`(\\sid\\s*=\\s*")${escaped}(")`, "g"), `$1${prefix}${id}$2`)
      .replace(new RegExp(`#${escaped}(?![\\w-])`, "g"), `#${prefix}${id}`)
      .replace(new RegExp(`(aria-labelledby\\s*=\\s*"[^"]*?)\\b${escaped}\\b`, "g"), `$1${prefix}${id}`);
  }
  return out;
}
