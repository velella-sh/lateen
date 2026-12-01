import { h } from "preact";
import type { ComponentProps } from "@velella/mizzen/contracts";
import { t } from "../../i18n/index.ts";
import { knownOr, textOf } from "../../src/guards.ts";
import { baseOf, safeHref, withBase } from "../../src/url.ts";

/** The Markdown directive this component handles: `:button[Get started]{href=/install/ variant=primary}`. */
export const directive = "button";

/** The options the directive reads; the docs page lists exactly these. */
export const BUTTON_OPTIONS = ["href", "variant"] as const;

/** The two looks a button has. */
export const VARIANTS = ["primary", "secondary"] as const;
export type ButtonVariant = (typeof VARIANTS)[number];

/** Used when the variant is missing or unknown. */
export const DEFAULT_VARIANT: ButtonVariant = "primary";

/** Class on every button; the variant adds `button-<variant>`. */
export const BUTTON_CLASS = "button";

/** Class on the visible author error shown instead of a link when the address is not allowed. */
export const INVALID_CLASS = "button-invalid";

/** Props from the directive. Every value is a string. */
export type ButtonProps = {
  href?: string;
  variant?: string;
};

/**
 * The address a button may point to: an `https` URL, a same-site path (with the site's base added),
 * a relative path, or a fragment. Everything else, including `http:`, `javascript:` and `data:`, is refused.
 */
export function hrefOf(value: unknown, base = ""): string | undefined {
  const text = textOf(value);
  if (text === undefined) return undefined;
  if (/^#[^\s"'<>\\]+$/.test(text)) return text;
  const safe = safeHref(text, ["https:"], true);
  if (safe === undefined) return undefined;
  return safe.startsWith("/") ? withBase(base, safe) : safe;
}

/**
 * A link drawn as a button. It is always an anchor, never a `<button>`, so it works without
 * JavaScript, opens in a new tab with the keyboard like any link, and carries no handler.
 */
export default function button({ props, html, page, site }: ComponentProps<ButtonProps>) {
  const variant = knownOr(VARIANTS, props.variant, DEFAULT_VARIANT);
  const href = hrefOf(props.href, baseOf(site));
  const classes = `${BUTTON_CLASS} ${BUTTON_CLASS}-${variant}`;

  if (href === undefined) {
    return h(
      "span",
      { class: `${classes} ${INVALID_CLASS}` },
      // The label is the engine's rendered children HTML; props are text, never markup.
      h("span", { dangerouslySetInnerHTML: { __html: html } }),
      h("span", { class: "button-error" }, ` (${t(page.lang, "button_unsafe_url")})`),
    );
  }
  const external = /^https:/.test(href);
  return h("a", {
    class: classes,
    href,
    ...(external ? { rel: "noopener" } : {}),
    dangerouslySetInnerHTML: { __html: html },
  });
}
