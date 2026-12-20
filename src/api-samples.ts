import type { ApiOperation, ApiSchema } from "../layouts/api-reference.ts";

interface SampleInput {
  readonly method: string;
  readonly url: string;
  readonly headers: readonly (readonly [string, string])[];
  readonly body: string | undefined;
}

export interface RequestSamples {
  readonly tabs: readonly { label: string; text: string }[];
  readonly manual: boolean;
}

type SampleValue = string | number | boolean | null | SampleValue[] | { [name: string]: SampleValue };

/** Use schema shape only: examples, defaults, and enums can contain credentials or personal data. */
function sampleValue(schema: ApiSchema | undefined, depth = 0): SampleValue | undefined {
  if (!schema || depth > 8 || schema.enum || schema.pattern || schema.format) return undefined;
  switch (schema.type) {
    case "string": {
      const length = Math.min(schema.maxLength ?? 7, Math.max(schema.minLength ?? 0, 7));
      return length >= (schema.minLength ?? 0) && length >= 0 && length <= 128
        ? "example".repeat(Math.ceil(length / 7)).slice(0, length) : undefined;
    }
    case "integer":
    case "number": {
      const minimum = schema.type === "integer" ? Math.ceil(schema.minimum ?? -Infinity) : schema.minimum ?? -Infinity;
      const value = Math.max(minimum, Math.min(1, schema.maximum ?? Infinity));
      const numeric = schema.type === "integer" ? Math.floor(value) : value;
      return Number.isFinite(numeric) && numeric >= minimum && numeric <= (schema.maximum ?? Infinity) ? numeric : undefined;
    }
    case "boolean": return true;
    case "null": return null;
    case "array": {
      const item = sampleValue(schema.items, depth + 1);
      return item === undefined ? undefined : [item];
    }
    case "object": {
      const entries: [string, SampleValue][] = [];
      for (const name of schema.required ?? []) {
        const property = schema.properties?.find((entry) => entry.name === name);
        const value = sampleValue(property?.schema, depth + 1);
        if (value === undefined) return undefined;
        entries.push([name, value]);
      }
      return Object.fromEntries(entries);
    }
    default: return undefined;
  }
}

const mediaType = /^[\w!#$&^.+-]+\/[\w!#$&^.+-]+$/;
const headerName = /^[!#$%&'*+.^_`|~\w-]+$/;
const methodName = /^(GET|PUT|POST|DELETE|OPTIONS|HEAD|PATCH|TRACE)$/;
const reservedHeader = /^(?:authorization|proxy-authorization|content-type|content-length|transfer-encoding|connection|host|cookie)$/i;

function publicServer(server: string | undefined): URL | undefined {
  if (!server || !/^https?:\/\//i.test(server) || /[{}?#\\\s\p{Cc}\p{Cf}]/u.test(server)) return undefined;
  const url = URL.parse(server);
  if (!url || !["https:", "http:"].includes(url.protocol) || url.username || url.password) return undefined;
  return url;
}

function shellQuote(text: string): string {
  return `'${text.replaceAll("'", `'\\''`)}'`;
}

function curlSample({ method, url, headers, body }: SampleInput): string {
  return [
    `curl --disable --globoff --request ${shellQuote(method)}`,
    `--url ${shellQuote(url)}`,
    ...headers.map(([name, value]) => `--header ${shellQuote(value === "" ? `${name};` : `${name}: ${value}`)}`),
    ...(body === undefined ? [] : [`--data-binary ${shellQuote(body)}`]),
  ].join(" \\\n  ");
}

function javascriptSample({ method, url, headers, body }: SampleInput): string {
  // Node's HTTP client supports Cookie, TRACE, and bodies on GET, unlike browser fetch.
  const fields = body === undefined ? headers : [...headers, ["Content-Length", String(Buffer.byteLength(body))]];
  return [
    `import { request } from ${JSON.stringify(url.startsWith("https:") ? "node:https" : "node:http")};`,
    "",
    `const url = ${JSON.stringify(url)};`,
    "const req = request(url, {",
    `  method: ${JSON.stringify(method)},`,
    "  headers: {",
    ...fields.map(([name, value]) => `    [${JSON.stringify(name)}]: ${JSON.stringify(value)},`),
    "  },",
    "}, (response) => response.pipe(process.stdout));",
    `req.end(${body === undefined ? "" : JSON.stringify(body)});`,
  ].join("\n");
}

function pythonSample({ method, url, headers, body }: SampleInput): string {
  return [
    "import requests", "", "response = requests.request(",
    `    ${JSON.stringify(method)},`, `    ${JSON.stringify(url)},`,
    `    headers=${JSON.stringify(Object.fromEntries(headers))},`,
    ...(body === undefined ? [] : [`    data=${JSON.stringify(body)}.encode("utf-8"),`]),
    ")",
  ].join("\n");
}

/** Select one representative request from the normalized operation shared by the reference layout. */
export function requestSamplesOf(operation: ApiOperation): RequestSamples {
  const method = operation.method.toUpperCase();
  if (!methodName.test(method) || !/^\/(?!\/)[^?#\\\s\p{Cc}\p{Cf}]*$/u.test(operation.path)) return { tabs: [], manual: true };

  const server = publicServer(operation.server);
  const url = server ?? new URL("https://api.example.com");
  let manual = !server || Boolean(operation.security?.length);
  let path = operation.path;
  const headers: [string, string][] = [];
  const cookies: string[] = [];
  for (const parameter of operation.parameters ?? []) {
    const credential = operation.security?.some((scheme) => scheme.in === parameter.in && scheme.field === parameter.name);
    const value = credential ? undefined : sampleValue(parameter.schema);
    if (value === undefined || (value !== null && typeof value === "object")) {
      manual = true;
      continue;
    }
    const text = String(value);
    if (parameter.in === "path" && text && path.includes(`{${parameter.name}}`)) {
      path = path.replaceAll(`{${parameter.name}}`, encodeURIComponent(text));
    } else if (parameter.in === "query") {
      url.searchParams.append(parameter.name, text);
    } else if (parameter.in === "header" && headerName.test(parameter.name) && !reservedHeader.test(parameter.name)) {
      headers.push([parameter.name, text]);
    } else if (parameter.in === "cookie" && headerName.test(parameter.name)) {
      cookies.push(`${parameter.name}=${encodeURIComponent(text)}`);
    } else {
      manual = true;
    }
  }
  if (/[{}]/u.test(path)) return { tabs: [], manual: true };
  url.pathname = `${url.pathname.replace(/\/$/, "")}${path}`;
  if (cookies.length) headers.push(["Cookie", cookies.join("; ")]);

  let body: string | undefined;
  const content = operation.requestBody?.content ?? [];
  for (const media of content) {
    if (!mediaType.test(media.type)) continue;
    const value = sampleValue(media.schema);
    if (value === undefined) continue;
    if (/^[^/]+\/(?:json|[^/]+\+json)$/i.test(media.type)) {
      body = JSON.stringify(value, null, 2).replace(/[\u2028\u2029\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
        (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`);
    }
    else if (media.type.toLowerCase() === "text/plain" && typeof value === "string") body = value;
    if (body === undefined) continue;
    headers.push(["Content-Type", media.type]);
    break;
  }
  if (content.length > (body === undefined ? 0 : 1) || (operation.requestBody?.required && body === undefined)) manual = true;
  const input = { method, url: url.href, headers, body };
  return {
    tabs: [
      { label: "curl", text: curlSample(input) },
      { label: "JavaScript", text: javascriptSample(input) },
      { label: "Python", text: pythonSample(input) },
    ],
    manual,
  };
}
