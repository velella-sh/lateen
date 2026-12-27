import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { test } from "node:test";
import { promisify } from "node:util";
import { requestSamplesOf } from "../src/api-samples.ts";
import type { ApiOperation, ApiSchema } from "../layouts/api-reference.ts";

const string: ApiSchema = { type: "string", required: [], properties: [], default: "SECRET_DEFAULT" };
const operation: ApiOperation = {
  id: "updateWidget", title: "Update a widget", method: "patch", path: "/widgets/{id}",
  url: "/reference/updateWidget/", server: "https://api.example.com/v1", tags: [], deprecated: false, responses: [],
  parameters: [
    { name: "id", in: "path", required: true, deprecated: false, schema: string, examples: [] },
    { name: "q & filter", in: "query", required: false, deprecated: false, schema: string, examples: [] },
    { name: "X-Mode", in: "header", required: true, deprecated: false, schema: string, examples: [] },
    { name: "session", in: "cookie", required: false, deprecated: false, schema: string, examples: [] },
    { name: "token", in: "query", required: true, deprecated: false, schema: string, examples: [{ name: "real", value: "SECRET_TOKEN" }] },
  ],
  security: [{ in: "query", field: "token" }],
  requestBody: {
    required: true,
    content: [{
      type: "application/vnd.example+json",
      schema: { type: "object", required: ["widget's name"], properties: [{ name: "widget's name", schema: string }] },
      examples: [{ name: "real", value: { "widget's name": "SECRET_BODY" } }],
    }],
  },
};

test("the same request target, scalar parameters and synthetic body appear in all three languages", () => {
  const { tabs, manual } = requestSamplesOf(operation);
  assert.deepEqual(tabs.map(({ label }) => label), ["curl", "JavaScript", "Python"]);
  assert.equal(manual, true);
  for (const { text } of tabs) {
    assert.ok(text.includes("https://api.example.com/v1/widgets/example?q+%26+filter=example"));
    assert.match(text, /X-Mode/);
    assert.match(text, /Cookie/);
    assert.match(text, /application\/vnd.example\+json/);
    assert.doesNotMatch(text, /SECRET|token=/);
  }
  assert.ok(tabs[0]?.text.includes(`widget'\\''s name`));
  assert.match(tabs[0]!.text, /--data-binary/);
  assert.match(tabs[1]!.text, /req\.end\(/);
  assert.match(tabs[2]!.text, /\.encode\("utf-8"\)/);
});

test("unsafe servers, stale parameters and unsupported content fail safely", () => {
  const { tabs, manual } = requestSamplesOf({ ...operation, server: "https://user:SECRET@example.org?token=SECRET" });
  assert.match(tabs[0]?.text ?? "", /https:\/\/api\.example\.com\/widgets\//);
  assert.doesNotMatch(JSON.stringify(tabs), /SECRET/);
  assert.equal(manual, true);
  assert.deepEqual(requestSamplesOf({ ...operation, parameters: [] }), { tabs: [], manual: true });
  assert.deepEqual(requestSamplesOf({ ...operation, path: "//evil.example/widgets" }), { tabs: [], manual: true });
  const multipart = requestSamplesOf({
    ...operation, security: [], parameters: [], path: "/widgets",
    requestBody: { required: true, content: [{ type: "multipart/form-data", examples: [] }] },
  });
  assert.equal(multipart.manual, true);
  assert.doesNotMatch(JSON.stringify(multipart.tabs), /multipart|Content-Type/);
});

test("the JavaScript snippet sends the method, target, headers and exact JSON bytes", async () => {
  const received: unknown[] = [];
  const server = createServer(async (request, response) => {
    const parts: Buffer[] = [];
    for await (const part of request) parts.push(part);
    received.push(request.method, request.url, request.headers["content-type"], Buffer.concat(parts).toString());
    response.end("ok");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const { tabs } = requestSamplesOf({ ...operation, server: `http://127.0.0.1:${address.port}/v1` });
    const script = tabs.find(({ label }) => label === "JavaScript");
    assert.ok(script);
    const { stdout } = await promisify(execFile)(process.execPath, ["--input-type=module", "-e", script.text], { timeout: 5000 });
    assert.equal(stdout, "ok");
    assert.deepEqual(received, ["PATCH", "/v1/widgets/example?q+%26+filter=example", "application/vnd.example+json", '{\n  "widget\'s name": "example"\n}']);
  } finally {
    server.close();
  }
});
