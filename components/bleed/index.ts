import { h } from "preact";
import type { ComponentProps } from "@velella/mizzen/contracts";
import { knownOr } from "../../src/guards.ts";

/** The Markdown directive this component handles: `:::bleed` … `:::`. */
export const directive = "bleed";

/** The options the directive reads; the docs page lists exactly these. */
export const BLEED_OPTIONS = ["side"] as const;

/** Which sides may grow past the article column. `start` and `end` follow the reading direction. */
export const SIDES = ["both", "start", "end"] as const;
export type BleedSide = (typeof SIDES)[number];

/** Used when the side is missing or unknown. */
export const DEFAULT_SIDE: BleedSide = "both";

/** Class on the block; the side adds `bleed-<side>`. */
export const BLEED_CLASS = "bleed";

/** Props from the directive: `:::bleed{side=end}`. */
export type BleedProps = { side?: string };

/**
 * A block that uses the space beside the article column on wide screens, for a table, an image or a
 * diagram that needs room. On narrow screens it stays in the column. The growth is drawn with logical
 * properties, so it reaches the correct side in a right-to-left page, and it stops at the gutter so it
 * never covers the sidebar or the table of contents.
 */
export default function bleed({ props, html }: ComponentProps<BleedProps>) {
  const side = knownOr(SIDES, props.side, DEFAULT_SIDE);
  return h("div", {
    class: `${BLEED_CLASS} ${BLEED_CLASS}-${side}`,
    dangerouslySetInnerHTML: { __html: html },
  });
}
