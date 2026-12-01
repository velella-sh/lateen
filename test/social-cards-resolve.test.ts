// The theme's `social` export: what the engine reads for templates, tokens and fonts, and which template wins.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { presetNames } from "../src/brand.ts";
import { social, resolveSocial, SOCIAL_COLOR_ROLES, SOCIAL_FONT_TOKENS, SOCIAL_FONTS } from "../src/social.ts";
import { build, root } from "./integration-helpers.ts";

const HEX = /^#[0-9a-f]{6}$/;

test("the manifest exports the templates folder and a resolver", () => {
  assert.equal(social.templates, "social");
  assert.ok(existsSync(join(root, "social/default.svg")));
  assert.equal(typeof social.resolve, "function");
});

test("without options the tokens are the theme's own colours and fonts", () => {
  const { tokens, fonts } = resolveSocial({});
  for (const role of SOCIAL_COLOR_ROLES) assert.match(tokens[`color-${role}`] ?? "", HEX, role);
  for (const [name, family] of Object.entries(SOCIAL_FONT_TOKENS)) assert.equal(tokens[name], family);
  assert.deepEqual(fonts, [...SOCIAL_FONTS]);
  for (const font of fonts) assert.ok(existsSync(join(root, font)), font);
});

test("a preset changes the brand colour, and a site's own brand wins over the preset", () => {
  const plain = resolveSocial({}).tokens["color-brand"];
  const names = presetNames();
  assert.ok(names.some((name) => resolveSocial({ preset: name }).tokens["color-brand"] !== plain));
  const own = resolveSocial({ preset: names[0], brand: { accent: "#7a1f5c" } }).tokens["color-brand"];
  assert.notEqual(own, resolveSocial({ preset: names[0] }).tokens["color-brand"]);
});

test("an unknown preset or a malformed option keeps the theme's colours and does not throw", () => {
  assert.deepEqual(resolveSocial({ preset: "no-such-preset" }).tokens, resolveSocial({}).tokens);
  assert.deepEqual(resolveSocial({ preset: 7, brand: "red" }).tokens, resolveSocial({}).tokens);
});

test("a site's own _templates/social template wins over the theme's", () => {
  const own = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#ff00ff"/><text data-slot="title" x="80" y="200" data-width="1040" font-size="60" font-family="token(font-latin)" fill="#ffffff">Title</text></svg>`;
  const plain = build("social-cards");
  const owned = build("social-cards", process.env, { "_templates/social/default.svg": own });
  const png = (site: { out: string }): Buffer => readFileSync(join(site.out, "assets/social/doc.png"));
  assert.ok(png(plain).length > 0);
  assert.notDeepEqual(png(owned), png(plain), "the site's own default template draws a different card");
  // A template the site does not override still comes from the theme.
  const record = (site: { out: string }): Buffer => readFileSync(join(site.out, "assets/social/record/tide-gauge.png"));
  assert.deepEqual(record(owned), record(plain));
});
