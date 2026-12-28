import assert from "node:assert/strict";
import { test } from "node:test";
import type { SiteConfig } from "@velella/mizzen/contracts";
import { Link } from "lucide";
import { statusLabel } from "../src/fields.ts";
import { resolveStatus } from "../components/status/values.ts";
import { brandTokens, readPresets, resolveBrand } from "../src/brand.ts";
import { icon, iconHtml } from "../src/icon.ts";
import {
  resolveImageOptions,
  resolveNavigationOptions,
  resolveNetworkOptions,
  tocCollapsible,
} from "../src/options.ts";

test("resolved theme options are reused per options object and stay separate across objects", () => {
  const first = { navigation: { siblings: true }, images: { zoom: "auto" }, network: { footer: false }, toc: { collapsible: false } };
  const second = { navigation: { siblings: true }, images: { zoom: "auto" }, network: { footer: false }, toc: { collapsible: false } };
  assert.equal(resolveNavigationOptions(first), resolveNavigationOptions(first));
  assert.notEqual(resolveNavigationOptions(first), resolveNavigationOptions(second));
  assert.deepEqual(resolveNavigationOptions(second), { siblings: true });
  assert.equal(resolveImageOptions(first), resolveImageOptions(first));
  assert.notEqual(resolveImageOptions(first), resolveImageOptions(second));
  assert.deepEqual(resolveImageOptions(second), { zoom: "auto" });
  assert.equal(resolveNetworkOptions(first), resolveNetworkOptions(first));
  assert.notEqual(resolveNetworkOptions(first), resolveNetworkOptions(second));
  assert.deepEqual(resolveNetworkOptions(second), { switcher: true, footer: false, search: true, position: "header" });
  assert.equal(tocCollapsible(first), false);
  assert.equal(tocCollapsible(second), false);
  assert.throws(() => resolveNavigationOptions({ navigation: { siblings: "yes" } }), /theme\.options\.navigation\.siblings/);
  assert.equal(resolveNavigationOptions(undefined), resolveNavigationOptions(undefined));
});

test("presets, resolved brands, and brand tokens reuse caches without leaking between objects", () => {
  assert.equal(readPresets(), readPresets());
  const options = { preset: "harbor" };
  const resolved = resolveBrand(options);
  assert.equal(resolved, resolveBrand(options));
  const other = resolveBrand({ preset: "harbor" });
  assert.notEqual(other, resolved);
  assert.deepEqual(other, resolved);
  assert.ok(resolved.brand);
  assert.equal(brandTokens(resolved.brand), brandTokens(resolved.brand));
  assert.notEqual(brandTokens({ accent: "#ff0000" }), brandTokens({ accent: "#ff0000" }));
  assert.deepEqual(brandTokens({ accent: "#ff0000" }), brandTokens({ accent: "#ff0000" }));
});

test("icon markup reuses cached strings while every vnode stays fresh", () => {
  assert.notEqual(icon({ node: Link }), icon({ node: Link }), "a shared vnode would carry one parent pointer into two places");
  assert.equal(iconHtml({ node: Link, class: "a" }), iconHtml({ node: Link, class: "a" }));
  assert.equal(iconHtml({ node: Link }), iconHtml({ node: Link }));
  assert.match(iconHtml({ node: Link, class: "a" }), /<svg[^>]*class="a"[^>]*>.*<path /);
  assert.notEqual(iconHtml({ node: Link, class: "a" }), iconHtml({ node: Link }));
});

test("status maps resolve once per site options object and do not leak across sites", () => {
  const existing = { theme: { options: { status: { values: { done: { tone: "positive", label: { en: "Done" } } } } } } } as unknown as SiteConfig;
  const other = { theme: { options: { status: { values: { done: { tone: "negative", label: { en: "Blocked" } } } } } } } as unknown as SiteConfig;
  const first = resolveStatus("done", "en", existing);
  assert.equal(resolveStatus("done", "en", existing), first);
  assert.deepEqual(first, { tone: "positive", label: "Done" });
  const second = resolveStatus("done", "en", other);
  assert.notEqual(second, first);
  assert.deepEqual(second, { tone: "negative", label: "Blocked" });
  assert.equal(statusLabel("done", "en", other), "Blocked");
  assert.deepEqual(resolveStatus("unknown", "en", existing), { tone: "neutral", label: "unknown" });
  assert.notEqual(
    resolveStatus("unique-raw-value", "en", existing),
    resolveStatus("unique-raw-value", "en", existing),
    "raw values outside the status map must not grow the cache",
  );
  assert.deepEqual(resolveStatus("done", "fa", existing), { tone: "positive", label: "Done" });
});
