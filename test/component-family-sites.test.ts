import assert from "node:assert/strict";
import { test } from "node:test";
import type { ComponentProps } from "@velella/mizzen/contracts";
import familySites, { familySitesOf } from "../components/family-sites/index.ts";
import { pageIn, render, siteWith, text } from "./report-test-helpers.ts";

const DATA = {
  tool: "lateen/family-review",
  version: 1,
  sites: [
    { id: "mizzen", title: "Mizzen", preset: "lateen", url: "https://velella.sh/mizzen/", cover: "/redesign/family/img/mizzen/home-light-desktop.webp" },
    { id: "ebb", title: "Ebb", preset: "clay", url: "https://velella.sh/ebb/" },
    { id: "bad", title: "No preset", url: "https://velella.sh/bad/" },
  ],
};

function renderSites(props: Record<string, string>, data: Readonly<Record<string, unknown>>, lang = "en") {
  const site = { ...siteWith(data), config: { base: "/lateen" } };
  return render(familySites({ props, site, page: pageIn(lang), html: "" } as unknown as ComponentProps<Record<string, string>>));
}

test("each site is a card with its name, preset and link", () => {
  const doc = renderSites({}, { "family-review": DATA });
  const cards = [...doc.querySelectorAll("a.card")];
  assert.equal(cards.length, 2);
  assert.equal(cards[0]?.getAttribute("href"), "https://velella.sh/mizzen/");
  assert.match(text(cards[0] as Element), /Mizzen.*Preset: lateen/);
  assert.match(text(cards[1] as Element), /Ebb.*Preset: clay/);
});

test("a shot becomes the cover under the site's base, and a site without one gets no image", () => {
  const doc = renderSites({}, { "family-review": DATA });
  assert.equal(doc.querySelector("img")?.getAttribute("src"), "/lateen/redesign/family/img/mizzen/home-light-desktop.webp");
  assert.equal(doc.querySelectorAll("img").length, 1);
});

test("missing or foreign data is a visible note", () => {
  assert.match(text(renderSites({}, {}), "p[role=note]"), /no family-review report/);
  assert.match(text(renderSites({ from: "other" }, { other: { tool: "x", version: 1, sites: [] } }), "p[role=note]"), /no other report/);
  assert.equal(familySitesOf({ tool: "lateen/family-review", version: 2, sites: [] }), undefined);
});

test("from names another key of the data", () => {
  const doc = renderSites({ from: "review/family" }, { review: { family: DATA } });
  assert.equal(doc.querySelectorAll("a.card").length, 2);
});
