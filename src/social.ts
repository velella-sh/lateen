/*
 * The theme's social image hook. Mizzen draws the share card; the theme supplies the SVG templates in `social/`,
 * the fonts in `fonts/social/`, and, here, the token values the templates name. The engine calls `resolve` once per
 * build with the site's `theme.options`, so a preset changes every card without a new template.
 *
 * A card is always drawn in the light scheme: it is read as a small picture in a feed, on a page the site does not
 * control, so it does not follow the reader's colour scheme. Every colour is a design-system-v2 token, resolved the
 * way the page's own CSS resolves it: the preset and `theme.options.brand` first, `tokens/color.json` otherwise.
 */

import { readFileSync } from "node:fs";
import type { ThemeSocial, ThemeSocialResolved } from "@velella/mizzen/contracts";
import { brandTokens, resolveBrand } from "./brand.ts";
import { isRecord } from "./guards.ts";

/** The folder of card templates, relative to the theme root. */
export const SOCIAL_TEMPLATES = "social";

/** The colour roles a template may name as `token(color-<role>)`, each a token in `tokens/names.json`. */
export const SOCIAL_COLOR_ROLES = ["canvas", "surface-raised", "heading", "muted", "border", "brand", "on-brand", "brand-subtle"] as const;

/** The font families a template may name, by token, and the family each one draws. */
export const SOCIAL_FONT_TOKENS = {
  "font-latin": "Manrope",
  "font-arabic": "Vazirmatn",
  "font-hebrew": "Noto Sans Hebrew",
} as const;

/** The card fonts, relative to the theme root: one bold face for each script, subset to what a title needs. */
export const SOCIAL_FONTS = [
  "fonts/social/manrope/manrope-latin-700.woff",
  "fonts/social/vazirmatn/vazirmatn-arabic-700.woff",
  "fonts/social/noto-sans-hebrew/noto-sans-hebrew-hebrew-700.woff",
] as const;

const HEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

/** The light value of every colour token in `tokens/color.json`, the theme's own default. */
const DEFAULT_LIGHT: Readonly<Record<string, string>> = (() => {
  const file: unknown = JSON.parse(readFileSync(new URL("../tokens/color.json", import.meta.url), "utf8"));
  const values: Record<string, string> = {};
  if (isRecord(file)) {
    for (const [name, token] of Object.entries(file)) {
      if (isRecord(token) && typeof token.$value === "string") values[name] = token.$value;
    }
  }
  return values;
})();

/**
 * The tokens and fonts of one site's cards. A preset or brand that cannot be read, or a colour that is not a hex
 * value, keeps the theme's own value, so a bad option never stops a build here; the page head already reports it.
 */
export function resolveSocial(options: Readonly<Record<string, unknown>>): ThemeSocialResolved {
  const brand = resolveBrand(options).brand;
  const brandColours = brand === undefined ? {} : brandTokens(brand);
  const tokens: Record<string, string> = { ...SOCIAL_FONT_TOKENS };
  for (const role of SOCIAL_COLOR_ROLES) {
    const chosen = brandColours[`color-${role}`]?.light;
    const value = chosen !== undefined && HEX.test(chosen) ? chosen : DEFAULT_LIGHT[role];
    if (value === undefined || !HEX.test(value)) throw new Error(`tokens/color.json has no hex value for color-${role}.`);
    tokens[`color-${role}`] = value.toLowerCase();
  }
  return { tokens, fonts: SOCIAL_FONTS };
}

/** What the manifest exports as `social`. */
export const social: ThemeSocial = {
  templates: SOCIAL_TEMPLATES,
  resolve: (options) => resolveSocial(isRecord(options) ? options : {}),
};
