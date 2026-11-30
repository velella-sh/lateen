import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(new URL("../styles/src/document.css", import.meta.url), "utf8");

/** The declarations of the first rule in `document.css` whose selector list contains `selector`. */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`${escaped}\\s*[,{][^{}]*\\{([^}]*)\\}|${escaped}\\s*\\{([^}]*)\\}`).exec(source)?.slice(1).find(Boolean) ?? "";
}

test("the title, description and facts take their gaps from the heading space tokens", () => {
  for (const name of ["--doc-title-space", "--doc-description-space", "--doc-meta-space"]) {
    assert.match(source, new RegExp(`${name}:\\s*var\\(--space-\\d+\\)`), name);
  }
  assert.match(rule(".doc-description"), /margin-block:\s*var\(--doc-description-space/);
  assert.match(rule(".doc-meta"), /margin-block-start:\s*var\(--doc-meta-space/);
});

test("the description is muted, regular weight and smaller than the title", () => {
  const body = rule(".doc-description");
  assert.match(body, /color:\s*var\(--color-muted\)/);
  assert.match(body, /font-weight:\s*400/);
  assert.match(body, /font-size:\s*var\(--type-size-xl\)/);
  assert.match(source, /\.doc > h1,[\s\S]*?font-size:\s*var\(--type-size-3xl\)[\s\S]*?font-weight:\s*var\(--type-weight-bold\)/);
});
