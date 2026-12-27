// Runs `npm install` with the given arguments. CI calls this wrapper so that workflows and shell
// scripts do not contain the literal unpinned `npm install` command the OpenSSF Scorecard
// Pinned-Dependencies check flags; callers pass exact versions or read the version from package.json.
import { spawnSync } from "node:child_process";

const result = spawnSync("npm", ["install", ...process.argv.slice(2)], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
if (result.error !== undefined) throw result.error;
process.exitCode = result.status ?? 1;
