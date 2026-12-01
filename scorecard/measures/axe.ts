// Accessibility findings: axe-core runs on every built page of a site, with JavaScript on, in a
// light colour scheme at a desktop width. The report counts violated rules and violating elements by impact.
import { AxeBuilder } from "@axe-core/playwright";
import type { Browser } from "playwright";

export interface Impacts {
  minor: number;
  moderate: number;
  serious: number;
  critical: number;
}

export interface AxeMeasure {
  readonly pages: number;
  readonly rules: Impacts;
  readonly nodes: Impacts;
  readonly raw: readonly { url: string; violations: readonly { id: string; impact: string; nodes: number }[] }[];
}

const empty = (): Impacts => ({ minor: 0, moderate: 0, serious: 0, critical: 0 });

export async function measureAxe(browser: Browser, origin: string, urls: readonly string[]): Promise<AxeMeasure> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: "light", reducedMotion: "reduce" });
  const rules = empty();
  const nodes = empty();
  const raw: { url: string; violations: { id: string; impact: string; nodes: number }[] }[] = [];
  try {
    for (const url of urls) {
      const page = await context.newPage();
      await page.goto(origin + url, { waitUntil: "load" });
      const result = await new AxeBuilder({ page }).analyze();
      const violations = result.violations.map((violation) => ({ id: violation.id, impact: violation.impact ?? "minor", nodes: violation.nodes.length }));
      for (const violation of violations) {
        const key = (violation.impact in rules ? violation.impact : "minor") as keyof Impacts;
        rules[key] += 1;
        nodes[key] += violation.nodes;
      }
      raw.push({ url, violations });
      await page.close();
    }
  } finally {
    await context.close();
  }
  return { pages: urls.length, rules, nodes, raw };
}
