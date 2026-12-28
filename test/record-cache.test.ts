import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToString } from "preact-render-to-string";
import type { DataRecord, LayoutProps, Page, Site, SiteConfig } from "@velella/mizzen/contracts";
import { claimsOf } from "../src/evidence.ts";
import { isPublicField, publicFieldsOf } from "../src/public-fields.ts";
import { factsOf, factsPanel } from "../src/record-parts.ts";
import { selectRecords } from "../src/records.ts";
import { countingArray } from "./helpers/counting.ts";
import { dataRecord, pageRecord, recordProps } from "./helpers/record.ts";
import { pageWith } from "./helpers/page.ts";
import { siteConfig } from "./helpers/site.ts";

test("public field policy paths are parsed and projected once per site and record", () => {
  let policyReads = 0;
  const policy = new Proxy(["name", "nested.allowed"], {
    get(target, prop, receiver) {
      policyReads += 1;
      return Reflect.get(target, prop, receiver);
    },
  });
  const collection = {
    source: "items.yml",
    get public() {
      policyReads += 1;
      return policy;
    },
  };
  const site = {
    config: siteConfig({ collections: { items: collection as never } }),
    pages: [],
    nav: {},
    data: {},
    collections: {},
  } as unknown as Site;
  const fields = { name: "A", hidden: "B", nested: { allowed: 1, denied: 2 } };

  assert.deepEqual(publicFieldsOf(site, "items", fields), { name: "A", nested: { allowed: 1 } });
  assert.equal(isPublicField(site, "items", "nested.allowed"), true);
  assert.equal(isPublicField(site, "items", "nested.denied"), false);
  const reads = policyReads;

  assert.equal(publicFieldsOf(site, "items", fields), publicFieldsOf(site, "items", fields));
  assert.equal(isPublicField(site, "items", "name"), true);
  assert.equal(isPublicField(site, "items", "hidden"), false);
  assert.equal(policyReads, reads, "later calls reuse the parsed policy and projected fields");
});

test("a record's evidence claims are derived once and looked up by record index", () => {
  const records: DataRecord[] = [];
  for (let i = 0; i < 200; i += 1) records.push(dataRecord({ id: `r${i}`, fields: { name: `R${i}`, group: "a" } }));
  const target = dataRecord({
    id: "target",
    fields: {
      name: "Target",
      a: "A",
      b: "B",
      evidence: {
        a: [{ id: "ca", title: "Claim A", url: "/claims/a/" }],
        b: [{ id: "cb", title: "Claim B", url: "/claims/b/" }],
      },
    },
  });
  records.push(target);
  const tracked = countingArray(records);
  const config = siteConfig({
    collections: { items: { source: "items.yml", evidence: "evidence", public: ["name", "a", "b", "evidence"] } },
  });
  const site = {
    config,
    pages: [],
    nav: {},
    data: {},
    collections: { items: { name: "items", source: "items.yml", records: tracked.value } },
  } as unknown as Site;

  assert.deepEqual(claimsOf(site, "items", "target", "a"), [{ id: "ca", title: "Claim A", url: "/claims/a/" }]);
  assert.equal(tracked.prop("find"), 0);
  const reads = tracked.reads();
  const bFirst = claimsOf(site, "items", "target", "b");
  const bAgain = claimsOf(site, "items", "target", "b");
  assert.deepEqual(bFirst, [{ id: "cb", title: "Claim B", url: "/claims/b/" }]);
  assert.equal(bFirst, bAgain);
  assert.equal(tracked.reads(), reads, "later claims use the record index and cached projections");
});

test("selectRecords projects a collection once and memoizes identical selections", () => {
  const records: DataRecord[] = [];
  for (let i = 0; i < 250; i += 1) {
    records.push(dataRecord({ id: `r${i}`, fields: { name: `R${i}`, group: i % 2 === 0 ? "a" : "b", n: i } }));
  }
  const tracked = countingArray(records);
  const pages: Page[] = records.map((record) => pageWith({
    url: `/items/${record.id}/`,
    record: { collection: "items", id: record.id, position: record.position, template: "record.md", templateLine: 1, fallbacks: [] },
  }));
  const site = {
    config: siteConfig({ collections: { items: { source: "items.yml" } } }),
    pages,
    nav: {},
    data: {},
    collections: { items: { name: "items", source: "items.yml", records: tracked.value } },
  } as unknown as Site;
  const page = pageWith({ url: "/items/" });

  const query = { collection: "items", filter: { field: "group", equals: "a" }, sort: { field: "n", order: "desc" as const }, limit: 3 };
  const first = selectRecords(site, page, query);
  const second = selectRecords(site, page, query);
  assert.equal(second, first, "identical inputs return the same selection");
  assert.ok(first.ok);
  if (first.ok) assert.deepEqual(first.records.map((record) => record.id), ["r248", "r246", "r244"]);
  assert.equal(tracked.prop("find"), 0);

  const reads = tracked.reads();
  const other = selectRecords(site, page, { collection: "items", filter: { field: "group", equals: "b" } });
  assert.ok(other.ok);
  if (other.ok) assert.equal(other.records.length, 125);
  assert.equal(tracked.reads(), reads, "a different query reuses the projected collection");
});

test("a large collection's record facts and claims scale with fields, not fields times records", () => {
  const facts = Array.from({ length: 30 }, (_, i) => ({ field: `f${i}`, label: `Field ${i}`, kind: "text" }));
  const evidence: Record<string, unknown> = {};
  const fields: Record<string, unknown> = { name: "Target", evidence };
  for (let i = 0; i < 30; i += 1) {
    fields[`f${i}`] = `Value ${i}`;
    evidence[`f${i}`] = [{ id: `c${i}`, title: `Claim ${i}`, url: `/claims/${i}/` }];
  }
  const target = dataRecord({ id: "target", fields });
  const records: DataRecord[] = [];
  for (let i = 0; i < 1500; i += 1) {
    if (i === 750) records.push(target);
    records.push(dataRecord({ id: `r${i}`, fields: { name: `R${i}` } }));
  }
  const tracked = countingArray(records);
  const site = {
    config: siteConfig({ collections: { items: { source: "items.yml", evidence: "evidence" } } }),
    pages: [],
    nav: {},
    data: {},
    collections: { items: { name: "items", source: "items.yml", records: tracked.value } },
  } as unknown as Site;
  const page = pageWith({
    url: "/items/target/",
    frontMatter: { record: { facts } },
    record: pageRecord({ collection: "items", id: "target" }),
  });
  const props = {
    site,
    page,
    trail: [],
    pager: {},
    head: { title: "Target", meta: [], links: [], jsonLd: [] },
    islands: [],
    record: recordProps({ collection: "items", id: "target", url: page.url, fields }),
  } as unknown as LayoutProps;

  const out = renderToString(factsPanel(props, factsOf(props)) as never);
  assert.match(out, /Field 29/);
  assert.match(out, /Claim 0/);
  assert.equal(tracked.prop("find"), 0, "no fact scans the record list with find");
  assert.ok(tracked.reads() < records.length * 5, "one index pass serves every fact");

  const reads = tracked.reads();
  renderToString(factsPanel(props, factsOf(props)) as never);
  assert.equal(tracked.reads(), reads, "a second render reuses the record index and claims");
});
