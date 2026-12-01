# Contributing to Lateen

Thank you for helping. Most contributions are a bug report, a fix, a docs improvement, or a new test.

## Set up

Lateen supports Node 24 or later, which runs the TypeScript source directly. For development, use the Node version in `.node-version` and the npm version in `package.json` to match CI.

```bash
git clone https://github.com/velella-sh/lateen.git
cd lateen
npm ci
npm run ui:build
```

The tests and docs check use the published Mizzen installed by `npm ci`. To try a local engine change, clone Mizzen as `../mizzen`, run `npm ci` there, then run `node ../mizzen/bin/mizzen.ts check site --theme .` from Lateen.

## Repository guide

The theme may `import type` from `@velella/mizzen/contracts`, by package name and never by relative path, and imports nothing else from the engine. Preact is a peer dependency, with `jsx: react-jsx` and `jsxImportSource: preact` in `tsconfig.json`. The engine reads the theme only by listing the folders below; adding a unit never edits a shared index file.

### Folders

| Folder | One unit is | Guide |
| --- | --- | --- |
| `layouts/` | `<name>.ts` | [layouts/README.md](layouts/README.md) |
| `chrome/` | `<name>/` | [chrome/README.md](chrome/README.md) |
| `components/` | `<name>/` | [components/README.md](components/README.md) |
| `tokens/` | `<group>.json` | [tokens/README.md](tokens/README.md) |
| `styles/` | `<name>.css` | [styles/README.md](styles/README.md) |
| `starters/` | `<name>/` | [starters/README.md](starters/README.md) |

### Commands

- `npm test`
- `npm run typecheck`
- `npm run tokens` writes `styles/tokens.css` from `tokens/*.json`; `tokens:check` fails when it is stale.
- `npx mizzen init my-site --theme node_modules/@velella/lateen --starter docs` starts a site from one of the starters in `starters/`; `--list` names them.

### Add a component

A site cannot add a component without changing the theme or its fork: components are theme units, not content files. Adding one never edits a shared index file, because the registry discovers `components/<name>/` by listing the folder.

1. Make `components/<name>/`, using lowercase kebab-case. The folder name is the component's name and the directive an author writes.
2. Add `index.ts` with the Preact component written with `h()`, never JSX, and a default export typed by the engine's component contract. The props arrive as strings from the directive's attributes, and the directive's body arrives as rendered HTML.
3. Add `style.css` only when the component has styles. Read tokens with `var(--…)`, use logical properties, and name classes after the component: the root is `<name>`, its parts add a suffix such as `<name>-title`.
4. Add `client.ts` only when the component needs the browser. It is an island: it ships only on pages that use the component, and every control it enhances starts `hidden` so the page still reads without JavaScript.
5. Add `test/component-<name>.test.ts` beside the other component tests. Test the rendered element, each variant, escaping, and the source position.
6. Run `npm run typecheck` and `npm test`. The registry finds the new folder, and an unknown directive or a missing default export becomes a diagnostic naming the file.

The full rules for a unit are in [components/README.md](components/README.md).

### Source layout

- `src/index.ts`: exports the theme manifest (`name` and `folders`) and nothing else.
- `test/`: `*.test.ts` files for `node --test`.

## Before you open a pull request

```bash
npm run typecheck
npm test
```

While you work, `npm run test:changed` runs only the tests that mention the files you changed (against `origin/main`); it is not a gate, so run `npm test` before you push. `npm run new:component <name>` creates a component folder and its test.

A change to behavior needs a test beside the others in `test/`. A change to the docs site is checked with `npx mizzen check site --theme .` and must report 0 errors.

## Visual baselines

`npm run test:visual` takes the screenshots and compares each with `test/visual/baselines/<case>.png`. A failure writes the before, after, diff and a side-by-side image into `test/visual/out/review/` and prints their paths; a screenshot with no baseline fails and says how to create one. Baselines change only with `node scripts/test-visual.ts --update`, and only in a pull request labeled `visual-change` that says what changed. The CI `visual` job runs both checks on `ubuntu-24.04`, fails when a baseline changes without that label, and writes the page, matrix entry and changed share to the step summary. Record them on CI, not on your machine: fonts and the rasteriser differ locally, so add the `record-baselines` label to your pull request (or run the workflow on your branch) and it commits them and starts the checks for you. The published page is [Visual gates](https://velella.sh/lateen/visual-gates/). See `docs/design/visual-gates.md`.

## Ground rules

The decisions behind these rules are recorded in [`docs/adr/`](./docs/adr/README.md).

- Use only erasable TypeScript syntax (no `enum`, `namespace`, or parameter properties) and import local files with their `.ts` extension.
- Never commit compiled output.
- Keep a pull request to one change, and describe what it fixes and how you checked it.
- Security problems go through the organization's security policy, not a public issue.

## Releasing

Maintainers release from a checkout; the reports of the release commit are archived before the tag
is created. The commands and the order are in [`docs/release.md`](./docs/release.md). Pushing the
tag publishes to npm and writes the GitHub Release; publishing uses npm trusted publishing (OIDC),
so there is no npm token in the repository. The one-time setup is in the same guide.
