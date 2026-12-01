import { h } from "preact";
import type { ComponentProps } from "@velella/mizzen/contracts";
import { icons } from "lucide";
import type { IconNode } from "lucide";
import { t } from "../../i18n/index.ts";
import { icon as svg } from "../../src/icon.ts";
import { textOf } from "../../src/guards.ts";

/** The Markdown directive this component handles: `:icon{name=arrow-right}`. */
export const directive = "icon";

/** The options the directive reads; the docs page lists exactly these. */
export const ICON_OPTIONS = ["name", "label"] as const;

/** Class on the wrapper of every icon. */
export const ICON_CLASS = "icon";

/** Class added to an icon that points the way the reader moves, so RTL mirrors it. */
export const MIRROR_CLASS = "icon-mirror";

/** Class on the visible author error shown for a name the bundled set does not have. */
export const UNKNOWN_CLASS = "icon-unknown";

/**
 * Icons whose meaning is "forward" or "back" in the reader's direction. Only these mirror in a
 * right-to-left page; every other icon (a check, a search glass, a play button) keeps its shape.
 */
export const DIRECTIONAL = new Set([
  "arrow-left",
  "arrow-right",
  "arrow-big-left",
  "arrow-big-right",
  "arrow-left-to-line",
  "arrow-right-to-line",
  "chevron-left",
  "chevron-right",
  "chevrons-left",
  "chevrons-right",
  "circle-arrow-left",
  "circle-arrow-right",
  "corner-down-left",
  "corner-down-right",
  "move-left",
  "move-right",
  "step-back",
  "step-forward",
  "undo",
  "redo",
]);

/** Props from the directive: `:icon{name=arrow-right label="Next"}`. Every value is a string. */
export type IconProps = {
  /** The icon's kebab-case name in the bundled Lucide set. */
  name?: string;
  /** What a screen reader says. Without it the icon is decorative and hidden. */
  label?: string;
};

/** `arrow-right` → `ArrowRight`, the key the bundled set uses. Only lowercase letters, digits and hyphens pass. */
function keyOf(name: string): string | undefined {
  if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)) return undefined;
  return name
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

/** The icon's drawing from the bundled set, or `undefined` when the name is not in it. */
export function nodeOf(name: string): IconNode | undefined {
  const key = keyOf(name);
  if (key === undefined || !Object.hasOwn(icons, key)) return undefined;
  return (icons as Record<string, IconNode>)[key];
}

/**
 * An icon in running text, drawn from the bundled Lucide set with no font and no request. With a
 * `label` it is an image with that name; without one it is hidden from assistive technology. An
 * unknown name stays visible as an author error, so the mistake is seen before it ships.
 */
export default function iconComponent({ props, page }: ComponentProps<IconProps>) {
  const name = textOf(props.name) ?? "";
  const label = textOf(props.label);
  const node = nodeOf(name);

  if (node === undefined) {
    return h(
      "span",
      { class: `${ICON_CLASS} ${UNKNOWN_CLASS}`, "data-icon": name },
      h("span", { "aria-hidden": "true" }, "?"),
      h("span", { class: "icon-error" }, ` ${t(page.lang, "icon_unknown")}: ${name === "" ? "—" : name}`),
    );
  }

  const mirror = DIRECTIONAL.has(name) ? ` ${MIRROR_CLASS}` : "";
  const common = { class: `${ICON_CLASS}${mirror}`, "data-icon": name };
  return label === undefined
    ? h("span", { ...common, "aria-hidden": "true" }, svg({ node }))
    : h("span", { ...common, role: "img", "aria-label": label }, svg({ node }));
}
