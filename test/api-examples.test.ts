import assert from "node:assert/strict";
import { test } from "node:test";
import { curlSample, fetchSample } from "../src/api-samples.ts";

test("a GET with no body is the bare curl address and a plain fetch", () => {
  const input = { method: "get", url: "https://api.example.com/ping" };
  assert.equal(curlSample(input), "curl 'https://api.example.com/ping'");
  assert.equal(fetchSample(input), 'const response = await fetch("https://api.example.com/ping", {\n  method: "GET",\n});');
});

test("a request with a body sends its content type and the example text", () => {
  const input = { method: "post", url: "https://api.example.com/widgets", body: '{\n  "name": "Gizmo"\n}', contentType: "application/json" };
  assert.equal(
    curlSample(input),
    `curl -X POST 'https://api.example.com/widgets' \\\n  -H 'Content-Type: application/json' \\\n  -d '{\n  "name": "Gizmo"\n}'`,
  );
  const script = fetchSample(input);
  assert.match(script, /method: "POST"/);
  assert.match(script, /headers: \{ "Content-Type": "application\/json" \}/);
  assert.match(script, /body: JSON\.stringify\(\{/);
});

test("a single quote in the body is escaped for the shell", () => {
  const out = curlSample({ method: "post", url: "https://x.test/a", body: "it's", contentType: "text/plain" });
  assert.ok(out.endsWith(`-d 'it'\\''s'`));
});

test("a body that is not JSON is sent as a string", () => {
  assert.match(fetchSample({ method: "put", url: "https://x.test/a", body: "hello", contentType: "text/plain" }), /body: "hello"/);
});
