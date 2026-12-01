// The card templates in `social/` take every colour from a design-system-v2 token and every font from a font
// token, so a preset changes each card without a new template and nothing is drawn in a raw colour.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { SOCIAL_COLOR_ROLES, SOCIAL_FONT_TOKENS } from "../src/social.ts";
import { withoutComments } from "./helpers/svg-comments.ts";

const FOLDER = new URL("../social/", import.meta.url);
const TEMPLATES = readdirSync(FOLDER).filter((file) => file.endsWith(".svg")).sort();
const NAMES = JSON.parse(readFileSync(new URL("../tokens/names.json", import.meta.url), "utf8")) as { color: Record<string, unknown> };

test("the theme ships the default, doc, record and home cards", () => {
  assert.deepEqual(TEMPLATES, ["default.svg", "doc.svg", "home.svg", "record.svg"]);
});

for (const file of TEMPLATES) {
  const svg = readFileSync(new URL(file, FOLDER), "utf8");
  const markup = withoutComments(svg);

  test(`${file} is a 1200 by 630 card`, () => {
    assert.match(markup, /<svg[^>]* width="1200" height="630" viewBox="0 0 1200 630"/);
  });

  test(`${file} has no raw colour`, () => {
    assert.doesNotMatch(markup, /#[0-9a-fA-F]{3,8}\b/);
    assert.doesNotMatch(markup, /\b(?:rgb|rgba|hsl|hsla|oklch)\(/);
    for (const [, value] of markup.matchAll(/\b(?:fill|stroke)="([^"]*)"/g)) {
      assert.ok(value === "none" || /^token\(color-[a-z-]+\)$/.test(value ?? ""), `${file}: ${value} is not a colour token`);
    }
  });

  test(`${file} names only known tokens`, () => {
    const colours = new Set<string>(SOCIAL_COLOR_ROLES.map((role) => `color-${role}`));
    const fonts = new Set<string>(Object.keys(SOCIAL_FONT_TOKENS));
    for (const [, name] of markup.matchAll(/token\(([^)]+)\)/g)) {
      assert.ok(name !== undefined && (colours.has(name) || fonts.has(name)), `${file}: token(${name}) is not provided`);
    }
  });

  test(`${file} fills a title and a description slot, with a font for every script`, () => {
    assert.match(markup, /data-slot="title"/);
    assert.match(markup, /data-slot="description"/);
    for (const [, family] of markup.matchAll(/font-family="([^"]*)"/g)) {
      assert.equal(family, "token(font-latin), token(font-arabic), token(font-hebrew)");
    }
  });
}

test("every colour role the templates may name is a token the theme defines", () => {
  for (const role of SOCIAL_COLOR_ROLES) assert.ok(role in NAMES.color, `color-${role} is not in tokens/names.json`);
  assert.ok(existsSync(new URL("../tokens/color.json", import.meta.url)));
});
