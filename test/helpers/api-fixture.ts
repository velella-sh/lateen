import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/** Writes `files` (path to text) under a new temporary folder and returns its path. Callers remove it with `rmSync`. */
export function tempTree(files: Readonly<Record<string, string>>, prefix = "lateen-api-"): string {
  const root = mkdtempSync(join(tmpdir(), prefix));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

/** A small theme tree with one option, one component with props, one layout, one chrome unit and one token. */
export function themeFixture(extra: Readonly<Record<string, string>> = {}): Record<string, string> {
  return {
    "schema/options.schema.json": JSON.stringify({ properties: { known: { properties: { child: {} } } } }),
    "components/alpha/index.ts": 'export type AlphaProps = {\n  /** Shown. */\n  label?: string;\n  readonly size: "s" | "l";\n  nested?: { inner: string };\n  run: (x: number) => void;\n};\n',
    "layouts/main.ts": "export default function main() {}\n",
    "chrome/bar/index.ts": "export {};\n",
    "styles/tokens.css": ":root {\n  --color-x: red;\n}\n",
    "package.json": JSON.stringify({ exports: { ".": "./src/index.ts" } }),
    ...extra,
  };
}

export { rmSync };
