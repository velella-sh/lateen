import { t } from "../i18n/index.ts";
import {
  attributeOf,
  closest,
  createElement,
  elementsOf,
  hasClass,
  parseFragment,
  replaceNode,
  serializeFragment,
} from "./html-ast.ts";

/** Give each block equation a keyboard-reachable scroll box while keeping the MathML intact. */
export function mathHtml(html: string, lang: string): string {
  if (!/<math\b[^>]*\bdisplay\s*=\s*["']block["']/i.test(html)) return html;

  const fragment = parseFragment(html);
  const blocks = elementsOf(fragment, (element) =>
    element.tagName === "math" &&
    attributeOf(element, "display") === "block" &&
    closest(element, (ancestor) => hasClass(ancestor, "math-scroll")) === undefined,
  );
  if (blocks.length === 0) return html;

  const label = t(lang, "math_equation");
  for (const math of blocks) {
    const parent = math.parentNode;
    if (parent === null) continue;
    const scroll = createElement(
      "div",
      [["class", "math-scroll"], ["dir", "ltr"], ["tabindex", "0"], ["role", "region"], ["aria-label", label]],
      [math],
    );
    replaceNode(parent, math, [scroll]);
  }
  return serializeFragment(fragment);
}
