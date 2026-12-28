import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

const root = new URL("../", import.meta.url);

function runModule(source: string): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", source], {
    cwd: root,
    encoding: "utf8",
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

test("theme startup loads neither JSDOM nor Shiki, and highlighting loads Shiki on first use", () => {
  const result = runModule(`
    import { registerHooks } from "node:module";
    import { pathToFileURL } from "node:url";
    let blockHeavy = true;
    const blocked = /^(?:jsdom|parse5|shiki(?:\\/|$)|@shikijs\\/)/;
    registerHooks({
      resolve(specifier, context, nextResolve) {
        if (blockHeavy && blocked.test(specifier)) throw new Error("blocked heavy module " + specifier);
        return nextResolve(specifier, context);
      },
    });
    const { loadRegistry } = await import("./node_modules/@velella/mizzen/dist/render/registry.js");
    const registry = await loadRegistry(process.cwd());
    if (Object.keys(registry.layouts).length === 0 || Object.keys(registry.components).length === 0) {
      throw new Error("theme registry loaded empty");
    }
    const { highlightFences } = await import("./components/code/index.ts");
    const plainBody = highlightFences("<p>no code here</p>");
    if (plainBody !== "<p>no code here</p>") throw new Error("plain body changed");
    const { articleHtml } = await import("./src/article-html.ts");
    const plainPage = articleHtml("<p>no transforms here</p>");
    if (plainPage !== "<p>no transforms here</p>") throw new Error("plain page changed");
    let wasBlocked = false;
    try {
      highlightFences("<pre><code>const a = 1;\\n</code></pre>");
    } catch (error) {
      wasBlocked = String(error).includes("blocked heavy module");
    }
    if (!wasBlocked) throw new Error("the first code block did not load Shiki on demand");
    blockHeavy = false;
    const code = highlightFences('<pre><code class="language-ts">const a = 1;\\n</code></pre>');
    if (!code.includes("--shiki-light:")) throw new Error("the first code block was not highlighted");
    const heading = articleHtml('<h2 id="x" data-src="a.md:1:1-1:5">Title</h2>');
    if (!heading.includes("heading-anchor")) throw new Error("heading anchor missing");
    process.stdout.write("ok");
  `);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "ok");
});

test("component code module can be imported without loading its dependencies", () => {
  const result = runModule(`
    import { registerHooks } from "node:module";
    const blocked = /^(?:jsdom|shiki(?:\\/|$)|@shikijs\\/)/;
    registerHooks({
      resolve(specifier, context, nextResolve) {
        if (blocked.test(specifier)) throw new Error("blocked heavy module " + specifier);
        return nextResolve(specifier, context);
      },
    });
    const mod = await import("./components/code/index.ts");
    if (typeof mod.highlightFences !== "function" || typeof mod.loadGrammars !== "function") {
      throw new Error("code exports missing");
    }
    process.stdout.write("ok");
  `);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "ok");
});
