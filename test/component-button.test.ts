import assert from "node:assert/strict";
import { test } from "node:test";
import type { ComponentProps, Page, Site } from "@velella/mizzen/contracts";
import { renderToString } from "preact-render-to-string";
import button, { directive, hrefOf } from "../components/button/index.ts";

function render(props: Record<string, string>, html = "Go", options: { lang?: string; base?: string } = {}): string {
  const page = { lang: options.lang ?? "en", url: "/x/", frontMatter: {} } as unknown as Page;
  const site = { config: { base: options.base ?? "" } } as unknown as Site;
  return renderToString(button({ props, html, page, site } as unknown as ComponentProps) as never);
}

test("the directive is button", () => {
  assert.equal(directive, "button");
});

test("both variants render an anchor, never a button", () => {
  const primary = render({ href: "/install/", variant: "primary" });
  const secondary = render({ href: "/install/", variant: "secondary" });
  assert.match(primary, /^<a class="button button-primary" href="\/install\/">Go<\/a>$/);
  assert.match(secondary, /^<a class="button button-secondary" href="\/install\/">Go<\/a>$/);
  assert.doesNotMatch(primary + secondary, /<button/);
});

test("an unknown or missing variant is primary", () => {
  assert.match(render({ href: "/a/", variant: "huge" }), /button-primary/);
  assert.match(render({ href: "/a/" }), /button-primary/);
});

test("allowed addresses: https, same-site, relative, fragment", () => {
  assert.equal(hrefOf("https://example.com/x"), "https://example.com/x");
  assert.equal(hrefOf("/guide/"), "/guide/");
  assert.equal(hrefOf("/guide/", "/lateen"), "/lateen/guide/");
  assert.equal(hrefOf("./next/"), "./next/");
  assert.equal(hrefOf("#install"), "#install");
});

test("unsafe addresses are refused and shown as an error, not a link", () => {
  for (const href of ["javascript:alert(1)", "data:text/html,x", "http://example.com", "//evil.example", "/\\evil", 'https://a.test/"onclick="x', "", "#"]) {
    assert.equal(hrefOf(href), undefined, href);
  }
  const html = render({ href: "javascript:alert(1)" });
  assert.doesNotMatch(html, /<a |href=/);
  assert.match(html, /button-invalid/);
  assert.match(html, /Link not allowed/);
});

test("the error is translated and the button is right-to-left safe", () => {
  assert.match(render({ href: "x:y" }, "Go", { lang: "fa" }), /پیوند مجاز نیست/);
  assert.match(render({ href: "x:y" }, "Go", { lang: "ar" }), /الرابط غير مسموح/);
  assert.match(render({ href: "/a/" }, "برو", { lang: "fa" }), /برو/);
});

test("an external link gets rel noopener and carries no handler", () => {
  const html = render({ href: "https://example.com/" });
  assert.match(html, /rel="noopener"/);
  assert.doesNotMatch(html, /onclick|<script/i);
});
