/* A tree over linked results. A record may carry `tree`: its label and the indexes of the records under
 * it. When one does, the island draws the tree from the first such record. It is data only, so the tool
 * contract is unchanged, and the records stay in the table as the equivalent list. */

import type { ToolDocument, ToolElement } from "./contract.ts";

/** The record key that holds a record's place in the tree. */
export const TREE_KEY = "tree";

const TONES = ["ok", "info", "warning", "danger"] as const;

export interface TreeNode {
  label: string;
  note?: string;
  tone: string;
  children: readonly number[];
}

/** A record's `tree` as a node, or `undefined` when the value is not one, so it is shown as any other value. */
export function nodeOf(value: unknown): TreeNode | undefined {
  const { label, note, tone, children = [] } = (value ?? {}) as { label?: unknown; note?: unknown; tone?: unknown; children?: unknown };
  if (typeof label !== "string" || label === "") return undefined;
  if (!Array.isArray(children) || !children.every((c) => Number.isInteger(c))) return undefined;
  return {
    label,
    ...(typeof note === "string" && note !== "" ? { note } : {}),
    tone: TONES.find((t) => t === tone) ?? "none",
    children: children as number[],
  };
}

function el(doc: ToolDocument, tag: string, className: string, text?: string): ToolElement {
  const node = doc.createElement(tag);
  if (className !== "") node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * The tree from the first record that has a node, or `undefined` when none has one. Only the root starts
 * open, and a branch is built the first time it opens, so a large tree costs what the reader looks at.
 * A record already on the path to itself is drawn as a leaf.
 */
export function treeView(doc: ToolDocument, records: readonly Readonly<Record<string, unknown>>[], label: string): ToolElement | undefined {
  const nodes = records.map((record) => nodeOf(record?.[TREE_KEY]));
  const root = nodes.findIndex((node) => node !== undefined);
  if (root === -1) return undefined;

  const item = (index: number, path: ReadonlySet<number>, open: boolean): ToolElement => {
    const node = nodes[index]!;
    const li = el(doc, "li", "");
    const name = el(doc, "span", "tool-island-state", node.label);
    name.setAttribute("data-tone", node.tone);
    const parts = node.note === undefined ? [name] : [name, el(doc, "span", "tool-island-tree-note", node.note)];
    const children = path.has(index) ? [] : node.children.filter((c) => nodes[c] !== undefined);
    if (children.length === 0) {
      const leaf = el(doc, "div", "tool-island-tree-leaf");
      leaf.append(...parts);
      li.append(leaf);
      return li;
    }
    const details = el(doc, "details", "");
    const summary = el(doc, "summary", "");
    summary.append(...parts, el(doc, "span", "tool-island-tree-count", String(children.length)));
    details.append(summary);
    let built = false;
    const build = (): void => {
      if (built) return;
      built = true;
      const list = el(doc, "ul", "");
      const below = new Set(path).add(index);
      list.append(...children.map((child) => item(child, below, false)));
      details.append(list);
    };
    if (open) {
      details.setAttribute("open", "");
      build();
    } else details.addEventListener("toggle", build);
    li.append(details);
    return li;
  };

  const tree = el(doc, "ul", "tool-island-tree");
  tree.setAttribute("aria-label", label);
  tree.append(item(root, new Set(), true));
  return tree;
}
