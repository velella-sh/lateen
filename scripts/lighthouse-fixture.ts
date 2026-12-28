// Consumer-representative budgets on the performance fixture: the home/overview article, the
// record table list, and a record layout page. These are the routes a consumer site such as Ebb or
// Offing serves, measured with the same transfer inventory as scripts/performance-budget.ts.
// Usage: node scripts/lighthouse-fixture.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { root } from "./report.ts";
import { measure, type Measurements } from "./performance-budget.ts";

export const budgetsPath = join(root, "fixtures/performance/lighthouse-budgets.json");

export interface ConsumerRouteBudget {
  readonly role: string;
  readonly maxCssGzip: number;
  /** Startup JavaScript: chrome, component islands, and inline scripts; lazy modules excluded. */
  readonly maxInitialJsGzip: number;
  readonly maxFontGzip: number;
}

export interface LighthouseBudgets {
  readonly note?: string;
  readonly routes: Readonly<Record<string, ConsumerRouteBudget>>;
}

/** The startup JavaScript a route transfers, excluding modules deferred behind dynamic import(). */
export function initialJsGzip(route: Measurements[string]): number {
  return route["js/chrome"].gzip + route["js/components"].gzip + route["js/inline"].gzip;
}

/** Every representative route that is missing or over one of its consumer budgets. */
export function checkLighthouseBudgets(measured: Measurements, budgets: LighthouseBudgets): string[] {
  const problems: string[] = [];
  for (const [path, limits] of Object.entries(budgets.routes)) {
    const route = measured[path];
    if (route === undefined) {
      problems.push(`route ${path} (${limits.role}) is not in the measured fixture`);
      continue;
    }
    const css = route["css/base"].gzip + route["css/page"].gzip;
    const js = initialJsGzip(route);
    const font = route["font/self-hosted"].gzip;
    if (css > limits.maxCssGzip) problems.push(`route ${path}: CSS is ${css} B gzip, over the ${limits.maxCssGzip} B consumer budget`);
    if (js > limits.maxInitialJsGzip) problems.push(`route ${path}: startup JS is ${js} B gzip, over the ${limits.maxInitialJsGzip} B consumer budget`);
    if (font > limits.maxFontGzip) problems.push(`route ${path}: fonts are ${font} B gzip, over the ${limits.maxFontGzip} B consumer budget`);
  }
  return problems;
}

export function main(): void {
  const budgets = JSON.parse(readFileSync(budgetsPath, "utf8")) as LighthouseBudgets;
  const measured = measure();
  console.log("route                         css gzip  startup js gzip  font gzip");
  for (const path of Object.keys(budgets.routes)) {
    const route = measured[path];
    if (route === undefined) continue;
    const css = route["css/base"].gzip + route["css/page"].gzip;
    console.log(
      path.padEnd(28) +
        String(css).padStart(10) +
        String(initialJsGzip(route)).padStart(16) +
        String(route["font/self-hosted"].gzip).padStart(12),
    );
  }
  const problems = checkLighthouseBudgets(measured, budgets);
  if (problems.length > 0) {
    console.error(`FAIL: ${problems.length} consumer budget problem(s):`);
    for (const problem of problems) console.error(`- ${problem}`);
    process.exitCode = 1;
    return;
  }
  console.log(`OK: ${Object.keys(budgets.routes).length} consumer-representative routes are within their budgets`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`FAIL: ${(error as Error).message}`);
    process.exitCode = 1;
  }
}
