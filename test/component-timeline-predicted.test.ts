import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToString } from "preact-render-to-string";
import type { ComponentProps, Page, Site } from "@velella/mizzen/contracts";
import timeline, { OPTIONS, PREDICTED_CLASS } from "../components/timeline/index.ts";
import { confidenceOf } from "../components/timeline/confidence.ts";
import { predictedSegmentOf } from "../components/timeline/ranges.ts";

const site = { config: { base: "" }, nav: {}, data: {}, pages: [], collections: {} } as unknown as Site;
const page = { lang: "en", url: "/x/", frontMatter: {} } as unknown as Page;

function render(rows: readonly Record<string, unknown>[], props: Record<string, unknown> = {}, lang = "en"): string {
  const input = { props: { items: JSON.stringify(rows), ...props }, page: { ...page, lang }, site, html: "" };
  return renderToString(timeline(input as unknown as ComponentProps) as never);
}

const rows = [
  { label: "Declared", start: "2026-01-01", end: "2026-01-10", status: "done" },
  { label: "Guessed", start: "2026-01-01", end: "2026-01-10", predicted: "2026-01-20", confidence: "low" },
];

test("the options list the predicted and confidence fields", () => {
  assert.ok(OPTIONS.includes("predicted"));
  assert.ok(OPTIONS.includes("confidence"));
});

test("a row with a prediction gets a dashed bar, a Predicted column and the confidence in words", () => {
  const out = render(rows);
  assert.match(out, new RegExp(`class="timeline-bar timeline-bar-neutral ${PREDICTED_CLASS} timeline-confidence-low"`));
  assert.match(out, /<th scope="col">Predicted<\/th>/);
  assert.match(out, /data-field="predicted"[^>]*><time datetime="2026-01-20">/);
  assert.match(out, /Confidence: low/);
  assert.match(out, /Predicted range, dashed/);
});

test("rows without the field show a dash, and a timeline without any has no column", () => {
  assert.match(render(rows), /class="timeline-none">—/);
  const plain = render([rows[0]!]);
  assert.doesNotMatch(plain, /Predicted/);
  assert.doesNotMatch(plain, new RegExp(PREDICTED_CLASS));
});

test("the field names can be set, and the axis widens to the predicted date", () => {
  const out = render([{ label: "A", start: "2026-01-01", end: "2026-01-10", eta: "2027-06-01", sure: 0.9 }], {
    predicted: "eta",
    confidence: "sure",
  });
  assert.match(out, /timeline-confidence-high/);
  assert.match(out, /Confidence: 90%/);
  assert.match(out, /2027/);
});

test("an invalid predicted date is a visible message and a row with an empty one shows a dash", () => {
  assert.match(render([{ label: "A", start: "2026-01-01", end: "2026-01-10", predicted: "soon" }]), /not an ISO 8601 date/);
  assert.match(render([{ label: "A", start: "2026-01-01", end: "2026-01-10", predicted: "" }, rows[1]!]), /timeline-none/);
});

test("the predicted range starts after the declared end, or covers the gap when predicted early", () => {
  const axis = { from: Date.parse("2026-01-01"), span: 10 * 86_400_000 };
  const fields = { start: "start", end: "end", predicted: "predicted" };
  const late = predictedSegmentOf({ fields: { start: "2026-01-01", end: "2026-01-04", predicted: "2026-01-08" } }, fields, axis);
  assert.deepEqual([late?.start, late?.length], [40, 40]);
  const early = predictedSegmentOf({ fields: { start: "2026-01-01", end: "2026-01-08", predicted: "2026-01-05" } }, fields, axis);
  assert.deepEqual([early?.start, early?.length], [40, 40]);
  const whole = predictedSegmentOf({ fields: { start: "2026-01-02", end: "", predicted: "2026-01-04" } }, fields, axis);
  assert.deepEqual([whole?.start, whole?.length], [10, 30]);
  assert.equal(predictedSegmentOf({ fields: { start: "2026-01-02" } }, fields, axis), undefined);
});

test("a row predicted whole draws no open-ended solid bar", () => {
  const out = render([{ label: "A", start: "2026-01-01", end: "", predicted: "2026-03-01", confidence: "medium" }]);
  assert.doesNotMatch(out, /timeline-bar-open-end/);
  assert.match(out, /timeline-confidence-medium/);
});

test("confidence reads words, fractions, percents and free text", () => {
  assert.deepEqual(confidenceOf("High", "en"), { text: "Confidence: high", level: "high" });
  assert.deepEqual(confidenceOf(0.5, "en"), { text: "Confidence: 50%", level: "medium" });
  assert.deepEqual(confidenceOf("20%", "en"), { text: "Confidence: 20%", level: "low" });
  assert.deepEqual(confidenceOf(80, "en"), { text: "Confidence: 80%", level: "high" });
  assert.deepEqual(confidenceOf("rough", "en"), { text: "Confidence: rough", level: undefined });
  assert.equal(confidenceOf("", "en"), undefined);
  assert.equal(confidenceOf(undefined, "en"), undefined);
});
