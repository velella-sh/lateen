/*
 * A small wrapper over parse5 for the page transforms that used to build a DOM fragment.
 * parse5 is loaded on first use so workers without headings, tables, math, or images never load it.
 */
import { createRequire } from "node:module";
import type { DefaultTreeAdapterMap } from "parse5";

export type HtmlNode = DefaultTreeAdapterMap["node"];
export type HtmlParent = DefaultTreeAdapterMap["parentNode"];
export type HtmlChild = DefaultTreeAdapterMap["childNode"];
export type HtmlElement = DefaultTreeAdapterMap["element"];
export type HtmlFragment = DefaultTreeAdapterMap["documentFragment"];
export type HtmlAttribute = HtmlElement["attrs"][number];

type Parse5 = typeof import("parse5");
const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml" as HtmlElement["namespaceURI"];

let parse5: Parse5 | undefined;

function lib(): Parse5 {
  if (parse5 === undefined) {
    const require = createRequire(import.meta.url);
    parse5 = require("parse5") as Parse5;
  }
  return parse5;
}

export function parseFragment(html: string): HtmlFragment {
  return lib().parseFragment(html);
}

export function serializeFragment(fragment: HtmlFragment): string {
  return lib().serialize(fragment);
}

export function isElement(node: HtmlNode): node is HtmlElement {
  return "tagName" in node;
}

export function isText(node: HtmlNode): node is DefaultTreeAdapterMap["textNode"] {
  return node.nodeName === "#text";
}

export function parentOf(node: HtmlNode): HtmlParent | null {
  return "parentNode" in node ? node.parentNode : null;
}

/** True for an attribute with no prefix, as DOM `getAttribute(name)` matches. */
function unprefixed(attribute: HtmlAttribute, name: string): boolean {
  return (attribute.prefix ?? "") === "" && attribute.name === name;
}

export function attributeOf(element: HtmlElement, name: string): string | undefined {
  return element.attrs.find((attribute) => unprefixed(attribute, name))?.value;
}

export function hasAttribute(element: HtmlElement, name: string): boolean {
  return element.attrs.some((attribute) => unprefixed(attribute, name));
}

/** Sets an attribute in place when it exists, else appends it, as DOM `setAttribute` does. */
export function setAttribute(element: HtmlElement, name: string, value: string): void {
  const existing = element.attrs.find((attribute) => unprefixed(attribute, name));
  if (existing === undefined) element.attrs.push({ name, value });
  else existing.value = value;
}

export function hasClass(element: HtmlElement, name: string): boolean {
  const value = attributeOf(element, "class");
  return value !== undefined && value.split(/\s+/).includes(name);
}

/** Pre-order descendant elements, like `querySelectorAll` but without CSS parsing. */
export function elementsOf(root: HtmlParent, match: (element: HtmlElement) => boolean = () => true): HtmlElement[] {
  const out: HtmlElement[] = [];
  const walk = (node: HtmlNode): void => {
    if (isElement(node)) {
      if (match(node)) out.push(node);
      for (const child of node.childNodes) walk(child);
    }
  };
  for (const child of root.childNodes) walk(child);
  return out;
}

/** First matching element at or above `node`, as DOM `closest` does. */
export function closest(node: HtmlNode, match: (element: HtmlElement) => boolean): HtmlElement | undefined {
  let current: HtmlNode | null = node;
  while (current !== null) {
    if (isElement(current) && match(current)) return current;
    current = parentOf(current);
  }
  return undefined;
}

/** Text of text nodes, as DOM `textContent` returns for element content (comments are not text). */
export function textContent(node: HtmlNode): string {
  if (isText(node)) return node.value;
  return "childNodes" in node ? node.childNodes.map((child) => textContent(child)).join("") : "";
}

export function createElement(
  tagName: string,
  attributes: readonly (readonly [string, string])[],
  children: readonly HtmlChild[] = [],
): HtmlElement {
  const element: HtmlElement = {
    nodeName: tagName,
    tagName,
    attrs: attributes.map(([name, value]) => ({ name, value })),
    namespaceURI: HTML_NAMESPACE,
    sourceCodeLocation: null,
    parentNode: null,
    childNodes: [...children],
  };
  for (const child of element.childNodes) if ("parentNode" in child) child.parentNode = element;
  return element;
}

/** Replaces a child node with zero or more nodes at its current position. */
export function replaceNode(parent: HtmlParent, child: HtmlChild, replacements: readonly HtmlChild[]): void {
  const index = parent.childNodes.indexOf(child);
  if (index === -1) return;
  parent.childNodes.splice(index, 1, ...replacements);
  for (const replacement of replacements) if ("parentNode" in replacement) replacement.parentNode = parent;
  if ("parentNode" in child && child.parentNode === parent) child.parentNode = null;
}

export function removeNode(parent: HtmlParent, child: HtmlChild): void {
  replaceNode(parent, child, []);
}

export function appendNodes(parent: HtmlParent, nodes: readonly HtmlChild[]): void {
  for (const node of nodes) {
    parent.childNodes.push(node);
    if ("parentNode" in node) node.parentNode = parent;
  }
}

export function setChildren(parent: HtmlParent, children: readonly HtmlChild[]): void {
  parent.childNodes = [...children];
  for (const child of parent.childNodes) if ("parentNode" in child) child.parentNode = parent;
}
