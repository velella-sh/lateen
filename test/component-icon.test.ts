import assert from "node:assert/strict";
import { test } from "node:test";
import type { ComponentProps, Page } from "@velella/mizzen/contracts";
import { renderToString } from "preact-render-to-string";
import icon, { DIRECTIONAL, directive, nodeOf } from "../components/icon/index.ts";

function render(props: Record<string, string>, lang = "en"): string {
  const page = { lang, url: "/x/", frontMatter: {} } as unknown as Page;
  return renderToString(icon({ props, html: "", page, site: {} } as unknown as ComponentProps) as never);
}

test("the directive is icon", () => {
  assert.equal(directive, "icon");
});

test("a labelled icon is an image with that name and a hidden drawing", () => {
  const html = render({ name: "settings", label: "Settings" });
  assert.match(html, /role="img"/);
  assert.match(html, /aria-label="Settings"/);
  assert.match(html, /<svg[^>]*aria-hidden="true"/);
  assert.doesNotMatch(html, /icon-unknown/);
});

test("a decorative icon is hidden from assistive technology", () => {
  const html = render({ name: "check" });
  assert.match(html, /^<span class="icon" data-icon="check" aria-hidden="true">/);
  assert.doesNotMatch(html, /aria-label|role=/);
});

test("only direction-bearing icons mirror in RTL", () => {
  assert.match(render({ name: "arrow-right" }), /icon-mirror/);
  assert.match(render({ name: "chevron-left" }), /icon-mirror/);
  assert.doesNotMatch(render({ name: "check" }), /icon-mirror/);
  assert.doesNotMatch(render({ name: "search" }), /icon-mirror/);
  for (const name of DIRECTIONAL) assert.ok(nodeOf(name), `${name} is in the bundled set`);
});

test("an unknown name is a visible author error, in every language", () => {
  for (const [lang, text] of [["en", "Unknown icon"], ["fa", "نماد ناشناخته"], ["ar", "أيقونة غير معروفة"]] as const) {
    const html = render({ name: "not-an-icon" }, lang);
    assert.match(html, /icon-unknown/);
    assert.ok(html.includes(`${text}: not-an-icon`), html);
    assert.doesNotMatch(html, /<svg/);
  }
});

test("a missing or malformed name never reaches the set", () => {
  for (const name of ["", "Arrow-Right", "../x", "constructor", "__proto__"]) {
    assert.match(render(name === "" ? {} : { name }), /icon-unknown/, name);
  }
});

test("the name and label are escaped", () => {
  const html = render({ name: "check", label: '"><script>x</script>' });
  assert.doesNotMatch(html, /<script>/i);
});
