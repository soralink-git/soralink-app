import { z } from 'zod';

export const REFERENCE_FORMAT = 'soralink_references';
export const REFERENCE_VERSION = '1.0';
export const MAX_ENTRIES = 2000;
export const MAX_LIST = 60;
export const MAX_FIELDS = 30;
export const MAX_DATA_KEYS = 30;
export const REFERENCE_IMPORT_BYTES = 3000000;

const name = z
  .string()
  .max(120)
  .transform((v) => v.trim());
const text = (max: number) =>
  z
    .string()
    .max(max)
    .transform((v) => v.trim());
const fieldKey = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'Clé de champ invalide');
const value = z.union([z.string().max(1000), z.number().finite(), z.boolean(), z.null()]);
const data = z
  .record(fieldKey, value)
  .refine((v) => Object.keys(v).length <= MAX_DATA_KEYS, 'Trop de champs dans une référence.');

const uniqueNames = (label: string) =>
  z
    .array(name)
    .max(MAX_LIST)
    .transform((list) => {
      const seen = new Set<string>();
      return list.filter((v) => {
        const k = v.toLowerCase();
        if (!v || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    })
    .refine((list) => list.length <= MAX_LIST, `${label} : ${MAX_LIST} maximum.`);

export const referenceFieldSchema = z.object({
  key: fieldKey,
  label: name.refine((v) => !!v, 'Renseignez le nom du champ.'),
});

export const referenceSettingsSchema = z.object({
  categories: uniqueNames('Catégories'),
  suppliers: uniqueNames('Fournisseurs'),
  fields: z
    .array(referenceFieldSchema)
    .max(MAX_FIELDS)
    .refine((list) => new Set(list.map((f) => f.key)).size === list.length, 'Champs en double.'),
});

export const referenceEntrySchema = z
  .object({
    category: name,
    supplier: name,
    reference: text(120),
    label: text(200),
    data,
  })
  .refine((v) => !!v.reference || !!v.label, 'Renseignez une référence ou un libellé.');

const importDocument = z.object({
  format: z.literal(REFERENCE_FORMAT),
  version: z.literal(REFERENCE_VERSION),
  settings: referenceSettingsSchema,
  entries: z
    .array(referenceEntrySchema)
    .max(MAX_ENTRIES, `Import : ${MAX_ENTRIES} références maximum.`),
});

export const referenceActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('saveSettings'), settings: referenceSettingsSchema }),
  z.object({ action: z.literal('createEntry'), entry: referenceEntrySchema }),
  z.object({
    action: z.literal('updateEntry'),
    id: z.string().min(1).max(128),
    entry: referenceEntrySchema,
  }),
  z.object({ action: z.literal('deleteEntry'), id: z.string().min(1).max(128) }),
  z.object({ action: z.literal('import'), document: importDocument }),
]);

export type ReferenceSettings = z.infer<typeof referenceSettingsSchema>;
export type ReferenceEntry = z.infer<typeof referenceEntrySchema>;
export type ReferenceAction = z.infer<typeof referenceActionSchema>;
export type StoredEntry = ReferenceEntry & { id: string; created: string; updated: string };

export const emptySettings = (): ReferenceSettings => ({
  categories: [],
  suppliers: [],
  fields: [],
});

// Adds names found in entries (or imports) to the managed lists, keeping existing order.
export function mergeSettings(
  current: ReferenceSettings,
  extra: Partial<ReferenceSettings>,
): ReferenceSettings {
  const merge = (a: string[], b: string[] = []) => {
    const seen = new Set(a.map((v) => v.toLowerCase()));
    const out = [...a];
    for (const v of b) {
      if (!v.trim() || seen.has(v.trim().toLowerCase())) continue;
      seen.add(v.trim().toLowerCase());
      out.push(v.trim());
    }
    return out;
  };
  const fields = [...current.fields];
  for (const f of extra.fields ?? []) if (!fields.some((c) => c.key === f.key)) fields.push(f);
  const categories = merge(current.categories, extra.categories);
  const suppliers = merge(current.suppliers, extra.suppliers);
  return { categories, suppliers, fields };
}

// Clé stable d'un champ, dérivée du libellé et unique parmi les clés existantes.
export function fieldKeyFor(label: string, taken: string[]) {
  const base = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const root = (/^[a-z]/.test(base) ? base : 'champ_' + base).replace(/_+$/, '').slice(0, 30);
  let key = root;
  for (let n = 2; taken.includes(key); n++) key = `${root}_${n}`;
  return key;
}

// Vue du lien privé : seuls les champs utiles au lecteur, sans identifiants ni horodatages.
export function privateReferenceView(document: {
  settings: ReferenceSettings;
  entries: Array<Pick<StoredEntry, 'category' | 'supplier' | 'reference' | 'label' | 'data'>>;
}) {
  return {
    fields: document.settings.fields,
    entries: document.entries.map(({ category, supplier, reference, label, data }) => ({
      category,
      supplier,
      reference,
      label,
      data,
    })),
  };
}

export function entryNames(entries: ReferenceEntry[]) {
  return {
    categories: entries.map((e) => e.category).filter(Boolean),
    suppliers: entries.map((e) => e.supplier).filter(Boolean),
  };
}

export function buildExport(settings: ReferenceSettings, entries: StoredEntry[], now = new Date()) {
  return {
    format: REFERENCE_FORMAT,
    version: REFERENCE_VERSION,
    exportedAt: now.toISOString(),
    settings,
    entries: entries.map((e) => ({
      id: e.id,
      category: e.category,
      supplier: e.supplier,
      reference: e.reference,
      label: e.label,
      data: e.data,
      created: e.created,
      updated: e.updated,
    })),
  };
}
