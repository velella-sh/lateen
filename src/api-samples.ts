/** Request samples for one API operation, written from its method, address and first body example. */

/** The facts a sample needs. `body` is the example JSON text; absent when the operation sends none. */
export interface SampleInput {
  readonly method: string;
  readonly url: string;
  readonly body?: string;
  readonly contentType?: string;
}

/** Wraps text in single quotes for a shell, closing and reopening around any single quote inside. */
function shellQuote(text: string): string {
  return `'${text.replaceAll("'", `'\\''`)}'`;
}

/** The `curl` command for the request. A GET with no body is the bare address. */
export function curlSample(input: SampleInput): string {
  const method = input.method.toUpperCase();
  const lines = [method === "GET" && input.body === undefined ? `curl ${shellQuote(input.url)}` : `curl -X ${method} ${shellQuote(input.url)}`];
  if (input.body !== undefined) {
    lines.push(`-H ${shellQuote(`Content-Type: ${input.contentType ?? "application/json"}`)}`);
    lines.push(`-d ${shellQuote(input.body)}`);
  }
  return lines.join(" \\\n  ");
}

/** The JavaScript `fetch` call for the request. */
export function fetchSample(input: SampleInput): string {
  const method = input.method.toUpperCase();
  const options = [`  method: ${JSON.stringify(method)},`];
  if (input.body !== undefined) {
    options.push(`  headers: { "Content-Type": ${JSON.stringify(input.contentType ?? "application/json")} },`);
    options.push(`  body: ${input.contentType === undefined || input.contentType.includes("json") ? `JSON.stringify(${input.body.split("\n").join("\n  ")})` : JSON.stringify(input.body)},`);
  }
  return `const response = await fetch(${JSON.stringify(input.url)}, {\n${options.join("\n")}\n});`;
}
