/**
 * Lateen theme entry. Sailcloth design stack only:
 * Mizzen + Node + TypeScript + Preact + Tailwind + Lucide + Chart.js.
 */
export { isRecord, knownOf, knownOr, parseJson, textOf } from "./guards.ts";

export const theme = {
  name: "lateen",
  folders: ["layouts", "chrome", "components", "tokens", "styles"],
  /** The theme contract range Lateen needs; Mizzen reports `theme.contract-unsupported` outside it. */
  contract: { major: 1, minMinor: 1 },
} as const;

export { social } from "./social.ts";
