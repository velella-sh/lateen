import { isPublicField, publicFieldsOf } from "./public-fields.ts";
import { isRecord } from "./guards.ts";
import { recordOf } from "./site-index.ts";
import type { DataRecord, Site } from "@velella/mizzen/contracts";

/** One public claim backing a record field: its stable id, the public title, and a safe URL. */
export interface EvidenceClaim {
  readonly id: string;
  readonly title: string;
  readonly url: string;
}

/** A site-relative path that is not protocol-relative, or an `https:` URL with no whitespace or quotes. */
const SAFE_URL = /^(?:\/(?![/\\])|https:\/\/)[^\s"'<>\\]*$/i;

/** The collection's configured evidence field, trimmed and non-empty; undefined when it names none. */
export function evidenceFieldOf(site: Site | undefined, collection: string): string | undefined {
  const field = site?.config?.collections?.[collection]?.evidence;
  if (typeof field !== "string") return undefined;
  const trimmed = field.trim();
  return trimmed === "" ? undefined : trimmed;
}

/** Site → collection → record → field → claims, so each record's evidence is normalized once. */
const claimCaches = new WeakMap<Site, Map<string, WeakMap<DataRecord, ReadonlyMap<string, EvidenceClaim[]>>>>();

function claimsOfField(entries: unknown): EvidenceClaim[] {
  if (!Array.isArray(entries)) return [];
  const claims: EvidenceClaim[] = [];
  for (const entry of entries) {
    if (!isRecord(entry)) continue;
    const { id, title, url } = entry;
    if (typeof id !== "string" || id === "") continue;
    if (typeof title !== "string") continue;
    const trimmed = title.trim();
    if (trimmed === "") continue;
    if (typeof url !== "string" || !SAFE_URL.test(url)) continue;
    claims.push({ id, title: trimmed, url });
  }
  return claims;
}

function claimsByFieldFor(
  site: Site,
  collection: string,
  record: DataRecord,
  evidenceField: string,
): ReadonlyMap<string, EvidenceClaim[]> {
  const byField = new Map<string, EvidenceClaim[]>();
  const fields = publicFieldsOf(site, collection, record.fields);
  const value = fields[evidenceField];
  if (!isRecord(value)) return byField;
  for (const [field, entries] of Object.entries(value)) {
    byField.set(field, claimsOfField(entries));
  }
  return byField;
}

/**
 * The valid public claims backing one field of a record, in source order. A claim with no usable
 * title, id, or safe URL is skipped, and nothing but the three public keys is returned.
 */
export function claimsOf(
  site: Site | undefined,
  collection: string,
  recordId: string,
  field: string,
): EvidenceClaim[] {
  if (site === undefined) return [];
  const record = recordOf(site, collection, recordId);
  if (record === undefined) return [];
  const evidenceField = evidenceFieldOf(site, collection);
  if (evidenceField === undefined) return [];
  if (!isPublicField(site, collection, field)) return [];

  let byCollection = claimCaches.get(site);
  if (byCollection === undefined) {
    byCollection = new Map();
    claimCaches.set(site, byCollection);
  }
  let byRecord = byCollection.get(collection);
  if (byRecord === undefined) {
    byRecord = new WeakMap();
    byCollection.set(collection, byRecord);
  }
  let byField = byRecord.get(record);
  if (byField === undefined) {
    byField = claimsByFieldFor(site, collection, record, evidenceField);
    byRecord.set(record, byField);
  }
  return byField.get(field) ?? [];
}
