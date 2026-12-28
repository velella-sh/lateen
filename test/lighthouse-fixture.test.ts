// The consumer-representative fixture routes (home, record table list, record layout) carry
// documented transfer budgets, and the checked-in performance budget satisfies them.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { checkLighthouseBudgets, initialJsGzip, type LighthouseBudgets } from "../scripts/lighthouse-fixture.ts";
import { budgetPath, root, type Budget, type Measurements } from "../scripts/performance-budget.ts";

const budgets = JSON.parse(
  readFileSync(join(root, "fixtures/performance/lighthouse-budgets.json"), "utf8"),
) as LighthouseBudgets;
const budget = JSON.parse(readFileSync(budgetPath, "utf8")) as Budget;

test("the consumer fixture names home, list table, and record layout routes with budgets", () => {
  assert.deepEqual(Object.keys(budgets.routes).sort(), ["/alpha/", "/alpha/books/", "/alpha/books/alpha/"]);
  assert.match(budgets.routes["/alpha/"]?.role ?? "", /home|article/i);
  assert.match(budgets.routes["/alpha/books/"]?.role ?? "", /list.*table/i);
  assert.match(budgets.routes["/alpha/books/alpha/"]?.role ?? "", /record/i);
  assert.ok(existsSync(join(root, "fixtures/performance/index.md")));
  assert.ok(existsSync(join(root, "fixtures/performance/books.md")));
  assert.ok(existsSync(join(root, "fixtures/performance/_templates/books.md")));
});

test("the checked-in fixture budget passes every consumer budget", () => {
  assert.deepEqual(checkLighthouseBudgets(budget.routes as Measurements, budgets), []);
});

test("startup JavaScript excludes lazy modules and a consumer overage names the route and class", () => {
  const route = budget.routes["/alpha/"]!;
  assert.equal(
    initialJsGzip(route),
    route["js/chrome"].gzip + route["js/components"].gzip + route["js/inline"].gzip,
  );
  assert.ok(initialJsGzip(route) <= 30720, "startup JavaScript stays under the 30 KB organization limit");

  const measured = structuredClone(budget.routes) as unknown as Measurements;
  const alpha = measured["/alpha/"]!;
  const problems = checkLighthouseBudgets(measured, {
    routes: {
      "/alpha/": { ...budgets.routes["/alpha/"]!, maxInitialJsGzip: alpha["js/chrome"].gzip },
      "/missing/": { ...budgets.routes["/alpha/"]! },
    },
  });
  assert.deepEqual(problems, [
    "route /alpha/: startup JS is " +
      initialJsGzip(alpha) +
      " B gzip, over the " +
      alpha["js/chrome"].gzip +
      " B consumer budget",
    "route /missing/ (home / short documentation article) is not in the measured fixture",
  ]);
});
