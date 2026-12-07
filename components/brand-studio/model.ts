import { contrast, parseHex, toHex } from "../../src/color.ts";
import { DENSITIES, RADII, brandTokens, type Brand, type FontFamily } from "../../src/brand-tokens.ts";
import { SYNTAX_MODES, syntaxColor } from "../../src/syntax-contrast.ts";

export const DEFAULT_PRESET = "harbor";
export const STUDIO_PRESETS = ["clay", "graphite", DEFAULT_PRESET, "orchard", "plum"] as const;

// Latin variable faces from @fontsource-variable packages at 5.3.1. The site serves each OFL beside its file.
export const FONTS = {
  sans: {
    family: "Source Sans 3",
    files: [{ src: "/fonts/source-sans-3/source-sans-3-latin-wght-normal.woff2", weight: "200 900", style: "normal" }],
  },
  mono: {
    family: "Source Code Pro",
    files: [{ src: "/fonts/source-code-pro/source-code-pro-latin-wght-normal.woff2", weight: "200 900", style: "normal" }],
  },
} as const satisfies Readonly<Record<string, FontFamily>>;

type StudioFont = keyof typeof FONTS;

export type StudioPreset = Brand & { readonly accent: string; readonly neutral: string };

export interface StudioInput {
  readonly accent: string;
  readonly neutral: string;
  readonly radius: string;
  readonly density: string;
  readonly sans: string;
  readonly mono: string;
}

export function hex(value: string): string | undefined {
  const rgb = parseHex(value);
  return rgb === undefined ? undefined : toHex(rgb);
}

function known<T extends string>(value: string, choices: readonly T[]): T | undefined {
  return choices.find((choice) => choice === value);
}

export type Overrides = Partial<Pick<StudioPreset, "accent" | "neutral" | "radius" | "density">> & {
  readonly fonts?: Readonly<Partial<Record<StudioFont, FontFamily>>>;
};

export function overridesOf(preset: StudioPreset, input: StudioInput): Overrides | undefined {
  const accent = hex(input.accent);
  const neutral = hex(input.neutral);
  const radius = known(input.radius, RADII);
  const density = known(input.density, DENSITIES);
  const sans = known(input.sans, ["", FONTS.sans.family]);
  const mono = known(input.mono, ["", FONTS.mono.family]);
  if (accent === undefined || neutral === undefined || radius === undefined || density === undefined ||
      sans === undefined || mono === undefined) return undefined;

  return {
    ...(accent === preset.accent ? {} : { accent }),
    ...(neutral === preset.neutral ? {} : { neutral }),
    ...(radius === preset.radius ? {} : { radius }),
    ...(density === preset.density ? {} : { density }),
    ...(sans || mono ? { fonts: { ...(sans ? { sans: FONTS.sans } : {}), ...(mono ? { mono: FONTS.mono } : {}) } } : {}),
  };
}

export function optionsYaml(preset: string, { fonts, ...overrides }: Overrides = {}): string {
  const yaml = ["theme:", "  options:", `    preset: ${preset}`];
  if (Object.keys(overrides).length || fonts !== undefined) {
    yaml.push("    brand:");
    for (const [key, value] of Object.entries(overrides)) yaml.push(`      ${key}: ${JSON.stringify(value)}`);
  }
  if (fonts !== undefined) {
    yaml.push("      fonts:");
    for (const role of ["sans", "mono"] as const) {
      const font = fonts[role];
      if (font === undefined) continue;
      yaml.push(`        ${role}:`, `          family: ${JSON.stringify(font.family)}`, "          files:");
      for (const file of font.files) {
        yaml.push(`            - src: ${file.src}`, `              weight: "${file.weight}"`);
        if (file.style !== "normal") yaml.push(`              style: ${file.style}`);
      }
    }
  }
  return yaml.join("\n");
}

export const STUDIO_SHARE_VERSION = "v1";
const SHARE_FIELDS = ["studio", "preset", "accent", "neutral", "radius", "density", "sans", "mono", "mode"] as const;

export interface StudioShareState extends StudioInput {
  readonly preset: string;
  readonly mode: "light" | "dark";
}

export interface ParsedStudioShare {
  readonly state?: StudioShareState;
  readonly invalid: readonly string[];
  readonly fragment: string;
}

function stateOf(presets: Readonly<Record<string, StudioPreset>>, name: string, mode: "light" | "dark"): StudioShareState {
  const preset = presets[name];
  if (preset === undefined) throw new Error(`Missing the ${name} studio preset`);
  return {
    preset: name,
    accent: preset.accent,
    neutral: preset.neutral,
    radius: preset.radius ?? "",
    density: preset.density ?? "",
    sans: "",
    mono: "",
    mode,
  };
}

export function studioShareFragment(state: StudioShareState, presets: Readonly<Record<string, StudioPreset>>): string {
  const selected = presets[state.preset];
  if (selected === undefined) throw new Error(`Missing the ${state.preset} studio preset`);
  const params = new URLSearchParams();
  params.set("studio", STUDIO_SHARE_VERSION);
  params.set("preset", state.preset);
  const accent = hex(state.accent);
  const neutral = hex(state.neutral);
  if (accent !== selected.accent) params.set("accent", accent ?? state.accent);
  if (neutral !== selected.neutral) params.set("neutral", neutral ?? state.neutral);
  if (state.radius !== selected.radius) params.set("radius", state.radius);
  if (state.density !== selected.density) params.set("density", state.density);
  if (state.sans) params.set("sans", state.sans);
  if (state.mono) params.set("mono", state.mono);
  if (state.mode === "dark") params.set("mode", "dark");
  return `#${params.toString()}`;
}

export function parseStudioShare(
  hash: string,
  presets: Readonly<Record<string, StudioPreset>>,
  currentMode: "light" | "dark" = "light",
): ParsedStudioShare {
  const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  if (!params.has("studio")) return { invalid: [], fragment: hash };
  if (params.get("studio") !== STUDIO_SHARE_VERSION || params.getAll("studio").length !== 1) {
    return { state: stateOf(presets, DEFAULT_PRESET, currentMode), invalid: ["studio"], fragment: "" };
  }

  const invalid: string[] = [];
  let state = stateOf(presets, DEFAULT_PRESET, currentMode);
  for (const field of SHARE_FIELDS.slice(1)) {
    const values = params.getAll(field);
    if (values.length === 0) continue;
    if (values.length !== 1) {
      invalid.push(field);
      continue;
    }
    const value = values[0] ?? "";
    if (field === "preset") {
      if (Object.hasOwn(presets, value)) state = stateOf(presets, value, state.mode);
      else invalid.push(field);
    } else if (field === "accent" || field === "neutral") {
      const normalized = hex(value);
      if (normalized === undefined) invalid.push(field);
      else state = { ...state, [field]: normalized };
    } else if (field === "radius" || field === "density") {
      const choices = field === "radius" ? RADII : DENSITIES;
      const normalized = known(value, choices);
      if (normalized === undefined) invalid.push(field);
      else state = { ...state, [field]: normalized };
    } else if (field === "sans" || field === "mono") {
      const normalized = known(value, ["", FONTS[field].family]);
      if (normalized === undefined) invalid.push(field);
      else state = { ...state, [field]: normalized };
    } else {
      const normalized = known(value, ["light", "dark"]);
      if (normalized === undefined) invalid.push(field);
      else state = { ...state, mode: normalized };
    }
  }
  const unknown = [...params.keys()].some((key) => !SHARE_FIELDS.includes(key as typeof SHARE_FIELDS[number]));
  if (unknown) invalid.push("unknown");
  return { state, invalid, fragment: studioShareFragment(state, presets) };
}

export function studioShareUrl(
  href: string,
  state: StudioShareState,
  presets: Readonly<Record<string, StudioPreset>>,
): string {
  const url = new URL(href);
  url.searchParams.delete("preset");
  url.hash = studioShareFragment(state, presets);
  return url.href;
}

/** Checks the resulting colors at full precision, on the surfaces the preview uses. */
export function passesContrast(brand: Brand, syntax: readonly (readonly [string, string])[]): boolean {
  const tokens = brandTokens(brand);
  return SYNTAX_MODES.every((mode, index) => {
    const value = (name: string) => tokens[name]?.[mode] ?? "";
    const surfaceNames = ["color-canvas", "color-surface", "color-surface-raised"];
    const textNames = ["color-text", "color-heading", "color-muted", "color-link", "color-link-hover", "color-accent"];
    const passes = (color: string, background: string, minimum: number) => {
      const ink = parseHex(color);
      const paper = parseHex(background);
      return ink !== undefined && paper !== undefined && contrast(ink, paper) >= minimum;
    };
    return surfaceNames.every((surface) =>
      textNames.every((text) => passes(value(text), value(surface), 4.5)) &&
      passes(value("color-focus"), value(surface), 3)) &&
      ["color-accent", "color-accent-hover"].every((accent) => passes(value("color-on-accent"), value(accent), 4.5)) &&
      passes(value("color-text"), value("color-selection"), 4.5) &&
      passes(value("state-selected-fg"), value("state-selected-bg"), 4.5) &&
      passes(value("code-fg"), value("code-bg"), 4.5) &&
      syntax.every((pair) => {
        const original = pair[index] ?? "";
        return passes(syntaxColor(original, value("code-bg")), value("code-bg"), 4.5);
      });
  });
}
