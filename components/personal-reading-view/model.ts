export const readingOptions = {
  size: ["default", "large", "extra-large"],
  width: ["default", "narrow", "wide"],
  density: ["default", "compact", "relaxed"],
  motion: ["system", "reduced"],
} as const;

export type ReadingField = keyof typeof readingOptions;
export const readingFields = Object.keys(readingOptions) as ReadingField[];
export type ReadingSettings = { [K in ReadingField]: (typeof readingOptions)[K][number] };

export const defaultReadingSettings: Readonly<ReadingSettings> = {
  size: "default", width: "default", density: "default", motion: "system",
};

const prefix = "#reading=";

export function readingFragment(settings: ReadingSettings): string {
  const fields = readingFields.map((key) => `${key}=${settings[key]}`);
  return ["#reading=1", ...fields].join("&");
}

/** Unrelated anchors are absent; broken or unsupported reading links are invalid. */
export function parseReadingFragment(fragment: string): ReadingSettings | null | undefined {
  if (!fragment.startsWith(prefix)) return undefined;
  const params = new URLSearchParams(fragment.slice(1));
  if (params.get("reading") !== "1" || params.size !== readingFields.length + 1) return null;

  const settings = { ...defaultReadingSettings };
  for (const key of readingFields) {
    const value = readingOptions[key].find((option) => option === params.get(key));
    if (value === undefined) return null;
    Object.assign(settings, { [key]: value });
  }
  return settings;
}
