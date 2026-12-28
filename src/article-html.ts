import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import { anchorHeadingsHtml } from "../components/heading-anchor/index.ts";
import { mathHtml } from "./math-html.ts";
import { REGION_ATTRIBUTE, WRAPPER_CLASS } from "../components/table/index.ts";
import { resolveImageOptions } from "./options.ts";
import { zoomable } from "./zoom.ts";
import {
  attributeOf,
  closest,
  createElement,
  elementsOf,
  hasAttribute,
  hasClass,
  isElement,
  parseFragment,
  replaceNode,
  serializeFragment,
  setAttribute,
  textContent,
} from "./html-ast.ts";

/** Images wider than this many pixels are larger than the article column and get a zoom panel. */
export const ZOOM_MIN_WIDTH = 720;

/** Turn on plain-image zoom: `prefix` keeps the panel ids unique when one page is built in several pieces. */
export type ImageZoom = { readonly prefix?: string };

/** Options for image delivery; a later page segment passes `eagerFirst: false` so only the page's first image waits eagerly. */
export interface ImageDelivery {
  readonly eagerFirst?: boolean | undefined;
}

/** A plain fence scrolls sideways, so the keyboard must be able to reach it. */
function focusablePre(html: string): string {
  return html.replace(/<pre((?:\s[^\s=>]+(?:="[^"]*")?)*)>/g, (tag, attrs: string) =>
    /\stabindex[=\s]/.test(`${attrs} `) ? tag : `<pre${attrs} tabindex="0">`,
  );
}

/** True when the HTML contains a real image element, ignoring images inside comments or code. */
export function hasImages(html: string): boolean {
  if (!/<img[\s/>]/i.test(html)) return false;
  return elementsOf(parseFragment(html), (element) => element.tagName === "img").length > 0;
}

/**
 * Marks plain content images for delivery: the first image stays eager for LCP, later images load
 * lazily, and missing decoders decode off the main thread. Authored values are never overwritten.
 */
function imageDelivery(html: string, eagerFirst = true): string {
  if (!/<img[\s/>]/i.test(html)) return html;
  const fragment = parseFragment(html);
  const images = elementsOf(fragment, (element) => element.tagName === "img");
  if (images.length === 0) return html;
  images.forEach((image, index) => {
    if (!hasAttribute(image, "loading")) setAttribute(image, "loading", eagerFirst && index === 0 ? "eager" : "lazy");
    if (!hasAttribute(image, "decoding")) setAttribute(image, "decoding", "async");
  });
  return serializeFragment(fragment);
}

/** Prepare a rendered page body while keeping its source and legacy anchors. */
export function pageHtml(source: string, lang: string, images: ImageDelivery = {}): string {
  const html = imageDelivery(mathHtml(source, lang), images.eagerFirst ?? true);
  if (!/<h[2-4]\b/i.test(html)) return html;
  return anchorHeadingsHtml(html, lang);
}

/** The zoom setting for `articleHtml` from `theme.options`: `undefined` unless `images.zoom` is `auto`. */
export function imageZoom(options: unknown, prefix?: string): ImageZoom | undefined {
  if (resolveImageOptions(options).zoom !== "auto") return undefined;
  return prefix === undefined ? {} : { prefix };
}

/**
 * Wrap each plain content image whose `width` attribute is above the article column in the shared zoom
 * panel. Images in links, figures, buttons, panels and components, and images marked `zoom="false"`,
 * stay as they are. Only the dimensions already on the page count; nothing is measured over the network.
 */
function zoomImages(html: string, lang: string, prefix: string): string {
  if (!/<img[\s/>]/i.test(html)) return html;
  const fragment = parseFragment(html);
  const images = elementsOf(fragment, (image) => {
    if (image.tagName !== "img") return false;
    if (attributeOf(image, "zoom") === "false") return false;
    if (
      closest(
        image,
        (element) =>
          element.tagName === "a" ||
          element.tagName === "figure" ||
          element.tagName === "button" ||
          hasAttribute(element, "popover") ||
          hasAttribute(element, "data-component") ||
          (attributeOf(element, "class") ?? "").includes("figure"),
      ) !== undefined
    ) return false;
    const width = Number(attributeOf(image, "width"));
    return Number.isInteger(width) && width > ZOOM_MIN_WIDTH && (attributeOf(image, "src") ?? "") !== "";
  });
  if (images.length === 0) return html;
  images.forEach((image, index) => {
    const props: Record<string, string> = {};
    for (const attribute of image.attrs) props[attribute.name] = attribute.value;
    const panel = zoomable({
      id: `${prefix}${index + 1}`,
      lang,
      alt: attributeOf(image, "alt") ?? "",
      trigger: h("img", props),
      full: attributeOf(image, "src") ?? "",
    });
    const parent = image.parentNode;
    if (parent !== null) replaceNode(parent, image, parseFragment(renderToString(panel)).childNodes);
  });
  return serializeFragment(fragment);
}

/**
 * Keep the table display and its header relationships while the outer box scrolls, and let a plain
 * code fence take focus. With `zoom`, large plain images open larger in the shared zoom panel.
 */
export function articleHtml(source: string, lang = "en", zoom?: ImageZoom, images: ImageDelivery = {}): string {
  const html =
    zoom === undefined
      ? pageHtml(focusablePre(source), lang, images)
      : zoomImages(pageHtml(focusablePre(source), lang, images), lang, zoom.prefix ?? "image-zoom-");
  if (!/<table[\s>]/i.test(html)) return html;

  const fragment = parseFragment(html);
  const tables = elementsOf(fragment, (table) =>
    table.tagName === "table" &&
    (attributeOf(table, "class") === undefined || attributeOf(table, "class") === "table") &&
    closest(table, (element) => hasClass(element, WRAPPER_CLASS)) === undefined,
  );
  if (tables.length === 0) return html;

  for (const table of tables) {
    const parent = table.parentNode;
    if (parent === null) continue;
    const captionElement = table.childNodes.find((child): child is typeof table => isElement(child) && child.tagName === "caption");
    const caption = captionElement === undefined ? "" : textContent(captionElement).trim();
    const attributes: [string, string][] = [
      ["class", `${WRAPPER_CLASS} markdown-table-scroll`],
      [REGION_ATTRIBUTE, ""],
      ["tabindex", "0"],
    ];
    if (caption !== "") {
      attributes.push(["role", "region"], ["aria-label", caption]);
    }
    const scroll = createElement("div", attributes, [table]);
    replaceNode(parent, table, [scroll]);
  }
  return serializeFragment(fragment);
}
