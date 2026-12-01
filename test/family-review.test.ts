import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { familyData, familySites, findSiteFolder, presetOf, galleryMarkdown, keyPages, reportMarkdown, shotFile, themeIssues, type SiteResult } from "../scripts/family-review.ts";

const lock = {
  projects: [
    { id: "mizzen", path: "mizzen", title: "Mizzen", public: true, manifest: { pages: [{ path: "/" }, { path: "/404.html" }, { path: "/cli/" }, { path: "/guide/a/" }] } },
    { id: "secret", path: "secret", title: "Secret", public: false },
    { id: "lateen", path: "lateen", title: "Lateen", public: true },
  ],
};

test("familySites lists the public sites and marks this repository's own", () => {
  const sites = familySites(lock);
  assert.deepEqual(sites.map((s) => s.id), ["mizzen", "lateen"]);
  assert.equal(sites[0]?.repository, "velella-sh/mizzen");
  assert.equal(sites[0]?.base, "/mizzen");
  assert.equal(sites[1]?.own, true);
  assert.deepEqual(familySites(lock, ["lateen"]).map((s) => s.id), ["lateen"]);
});

test("keyPages starts at home, skips the error page and spreads over sections", () => {
  const pages = keyPages(["/", "/404.html", "/cli/", "/guide/", "/guide/a/", "/guide/b/", "/api/"], 4);
  assert.deepEqual(pages, ["/", "/cli/", "/guide/", "/api/"]);
  assert.deepEqual(keyPages([]), ["/"]);
});

test("shotFile makes a safe slug", () => {
  assert.equal(shotFile("/", "light", "desktop"), "home-light-desktop.png");
  assert.equal(shotFile("/guide/Install/", "dark", "mobile"), "guide-install-dark-mobile.png");
});

test("findSiteFolder finds mizzen.yml at the root, in site or in docs", () => {
  const repo = mkdtempSync(join(tmpdir(), "family-"));
  try {
    assert.equal(findSiteFolder(repo), undefined);
    mkdirSync(join(repo, "docs"));
    writeFileSync(join(repo, "docs/mizzen.yml"), "title: x\n");
    assert.equal(findSiteFolder(repo), join(repo, "docs"));
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

const result: SiteResult = {
  site: { id: "ebb", title: "Ebb", base: "/ebb", repository: "velella-sh/ebb", pages: ["/"], own: false },
  shots: [{ page: "/", theme: "light", width: "desktop", file: "home-light-desktop.png" }],
  layout: [{ check: "overflow", selector: "html", detail: "page is 500px wide in a 390px viewport", page: "/ebb/", entry: "mobile" }],
  unstyled: [],
  policy: [{ rule: "stylesheet", file: "extra.css", message: "ships a stylesheet" }],
};

test("the report lists each site with its findings, the policy ones too", () => {
  const md = reportMarkdown([result], "abcdef1234", "2026-12-01");
  assert.match(md, /\| Ebb \| 1 \| 1 \| 0 \| 1 \|/);
  assert.match(md, /overflow html/);
  assert.match(md, /policy stylesheet extra\.css/);
});

test("the gallery page links each shot and states a failed site", () => {
  const md = galleryMarkdown([result, { ...result, site: { ...result.site, id: "x", title: "X" }, shots: [], failure: "no mizzen.yml" }], "abcdef1234", "2026-12-01");
  assert.match(md, /permalink: \/redesign\/family\//);
  assert.match(md, /img\/ebb\/home-light-desktop\.webp/);
  assert.match(md, /Could not be reviewed: `no mizzen\.yml`/);
});

test("only layout findings become theme issues; policy findings stay in the report", () => {
  const issues = themeIssues(result);
  assert.equal(issues.length, 1);
  assert.equal(issues[0]?.title, "[family-review] Ebb: overflow");
  assert.match(issues[0]?.body ?? "", /Part of #1269/);
});

test("presetOf reads the preset a site names and falls back to default", () => {
  assert.equal(presetOf("theme:\n  options:\n    preset: clay\n"), "clay");
  assert.equal(presetOf("title: x\n"), "default");
  assert.equal(presetOf(": : ["), "default");
});

test("familyData lists each fetched site with its preset, address and home shot", () => {
  const [mizzen] = familySites(lock);
  const shot = { page: "/", theme: "light", width: "desktop", file: "home-light-desktop.png" } as const;
  const data = familyData([
    { site: mizzen as never, preset: "lateen", shots: [shot], layout: [], unstyled: [], policy: [] },
    { site: familySites(lock)[1] as never, preset: "clay", failure: "no build", shots: [], layout: [], unstyled: [], policy: [] },
    { site: mizzen as never, failure: "no clone", shots: [], layout: [], unstyled: [], policy: [] },
  ]);
  assert.equal(data.tool, "lateen/family-review");
  assert.deepEqual(data.sites[0], {
    id: "mizzen",
    title: "Mizzen",
    preset: "lateen",
    url: "https://velella.sh/mizzen/",
    cover: "/redesign/family/img/mizzen/home-light-desktop.webp",
  });
  assert.equal(data.sites.length, 2);
  assert.equal(data.sites[1]?.cover, undefined);
});
