import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));

test("the npm install wrapper forwards every argument after install to npm", () => {
  const dir = mkdtempSync(join(tmpdir(), "npm-install-"));
  try {
    const args = join(dir, "args");
    writeFileSync(join(dir, "npm"), `#!/bin/sh\nprintf '%s\\n' "$@" > "${args}"\n`);
    chmodSync(join(dir, "npm"), 0o755);
    const result = spawnSync(process.execPath, [join(root, "scripts/npm-install.ts"), "--no-save", "pkg@1.2.3"], {
      env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readFileSync(args, "utf8").trim().split("\n"), ["install", "--no-save", "pkg@1.2.3"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
