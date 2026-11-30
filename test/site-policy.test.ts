import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkSitePolicy, readOverridePaths } from "../visual/index.ts";

const fixtures = join(dirname(fileURLToPath(import.meta.url)), "../fixtures");

function site(files: Record<string, string>): { dir: string; done(): void } {
  const dir = mkdtempSync(join(tmpdir(), "site-policy-"));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), body);
  }
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test("the overrides fixture has four sidecars and nothing else", () => {
  const report = checkSitePolicy(join(fixtures, "theme-overrides"));
  assert.equal(report.ok, false);
  assert.deepEqual(report.findings.map((f) => f.rule), ["override-sidecar", "override-sidecar", "override-sidecar", "override-sidecar"]);
  assert.deepEqual(
    report.findings.map((f) => f.file).sort(),
    ["overrides/callout.css", "overrides/doc.css", "overrides/kbd.css", "overrides/status.css"],
  );
});

test("a clean site reports nothing", () => {
  const clean = site({
    "mizzen.yml": "title: Clean\ntheme:\n  name: \"@velella/lateen\"\n  options:\n    status:\n      values: {}\n",
    "index.md": "---\ntitle: Home\n---\n\nPlain text.\n",
  });
  try {
    const report = checkSitePolicy(clean.dir);
    assert.equal(report.ok, true);
    assert.deepEqual(report.findings, []);
    assert.deepEqual(report.lines, ["site policy: ok"]);
  } finally {
    clean.done();
  }
});

test("stylesheets and inline styles are reported, code samples are not", () => {
  const s = site({
    "mizzen.yml": "title: T\ntheme:\n  name: x\n",
    "assets/site.css": "a{color:red}",
    "node_modules/pkg/skip.css": "a{}",
    "index.md": "# Home\n\n<style>p{color:red}</style>\n\n<p style=\"color:red\">x</p>\n\n```html\n<style>ok{}</style>\n<p style=\"a:b\">\n```\n\nInline `<style>` code.\n",
    "page.html": "<div\n style=\"x:y\"></div>",
  });
  try {
    const report = checkSitePolicy(s.dir);
    assert.deepEqual(
      report.findings.map((f) => [f.rule, f.file, f.line]),
      [
        ["stylesheet", "assets/site.css", undefined],
        ["inline-style-element", "index.md", 3],
        ["inline-style-attribute", "index.md", 5],
        ["inline-style-attribute", "page.html", 1],
      ],
    );
  } finally {
    s.done();
  }
});

test("an override without a sidecar is fine, and a missing folder throws", () => {
  const s = site({ "mizzen.yml": "theme:\n  overrides:\n    components:\n      callout: overrides/callout.ts\n", "overrides/callout.ts": "export default 1;" });
  try {
    assert.equal(checkSitePolicy(s.dir).ok, true);
    assert.throws(() => checkSitePolicy(join(s.dir, "missing")), /no site folder/);
  } finally {
    s.done();
  }
});

test("readOverridePaths reads only theme.overrides", () => {
  const yaml = [
    "overrides:", "  other: nope.ts", "theme:", "  name: x", "  overrides:", "    components:", "      a: overrides/a.ts # note",
    "    layouts:", "      doc: \"overrides/doc.ts\"", "  options:", "    b: not-this.ts", "collections:", "  c: c.ts",
  ].join("\n");
  assert.deepEqual(readOverridePaths(yaml), ["overrides/a.ts", "overrides/doc.ts"]);
});
