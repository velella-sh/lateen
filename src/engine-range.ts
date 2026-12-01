/*
 * The engine contract range (spec/theme-api/v1.md, rule TA-040). The theme declares the theme contract
 * it needs in `theme.contract`; Mizzen reports `theme.contract-unsupported` when its own contract is
 * outside that range. This check says the same thing in plain words before any build step runs.
 *
 * The engine's version is a parameter, never an import: the theme takes only types from the engine
 * (AGENTS.md, "Boundaries"). A caller reads `THEME_CONTRACT_MAJOR` and `THEME_CONTRACT_MINOR` from
 * `@velella/mizzen/contracts` and passes them in.
 */

import { theme } from "./index.ts";

/** The theme contract version an engine implements. */
export interface EngineContract {
  readonly major: number;
  readonly minor: number;
}

/** The contract range a theme can use: one major, and at least `minMinor` within it. */
export interface ContractRange {
  readonly major: number;
  readonly minMinor: number;
}

/** Why the engine is outside the range, or `undefined` when it is inside. */
export function engineContractProblem(engine: EngineContract, range: ContractRange = theme.contract): string | undefined {
  const needs = `Lateen needs theme contract ${range.major}.${range.minMinor} or a later ${range.major}.x`;
  const has = `this Mizzen implements ${engine.major}.${engine.minor}`;
  if (engine.major !== range.major) {
    return `${needs}; ${has}. Install a Mizzen release that implements contract major ${range.major}, in the range package.json declares for @velella/mizzen.`;
  }
  if (engine.minor < range.minMinor) {
    return `${needs}; ${has}. Upgrade @velella/mizzen to the range package.json declares.`;
  }
  return undefined;
}

/** Throws the plain-words message when the engine is outside the range. */
export function assertEngineContract(engine: EngineContract, range: ContractRange = theme.contract): void {
  const problem = engineContractProblem(engine, range);
  if (problem !== undefined) throw new Error(problem);
}
