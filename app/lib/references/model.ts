import { z } from 'zod';
import catalog from './catalog.json';

export const REFERENCE_FORMAT = 'soralink_references';
export const REFERENCE_VERSION = '1.0';
export const MAX_ENTRIES = 2000;
export const MAX_LIST = 60;
export const MAX_FIELDS = 60;
export const MAX_TEMPLATES = 60;
export const MAX_TEMPLATE_FIELDS = 30;
export const MAX_DATA_KEYS = 30;
export const REFERENCE_IMPORT_BYTES = 3000000;
export const FIELD_TYPES = ['text', 'number', 'date', 'long'] as const;
export const VALIDATION_STATUSES = ['verified', 'to_review'] as const;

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

function dedupe<T>(list: T[], keyOf: (item: T) => string): T[] {
  const seen = new Set<string>();
  return list.filter((item) => {
    const k = keyOf(item);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const uniqueNames = (label: string) =>
  z
    .array(name)
    .max(MAX_LIST)
    .transform((list) => dedupe(list, (v) => v.toLowerCase()))
    .refine((list) => list.length <= MAX_LIST, `${label} : ${MAX_LIST} maximum.`);

export type ReferenceSupplier = { name: string; zone: string; active: boolean };
// Les anciennes listes stockaient seulement le nom du fournisseur : elles restent lisibles.
const supplierSchema = z.union([
  z
    .string()
    .max(120)
    .transform((v): ReferenceSupplier => ({ name: v.trim(), zone: '', active: true })),
  z.object({
    name: name,
    zone: text(120).default(''),
    active: z.boolean().default(true),
  }),
]);

const suppliersSchema = z
  .array(supplierSchema)
  .max(MAX_LIST)
  .transform((list) => dedupe(list, (s) => s.name.toLowerCase()).filter((s) => s.name));

export const referenceFieldSchema = z.object({
  key: fieldKey,
  label: name.refine((v) => !!v, 'Renseignez le nom du champ.'),
  type: z.enum(FIELD_TYPES).default('text'),
});

const fieldsSchema = z
  .array(referenceFieldSchema)
  .max(MAX_FIELDS)
  .refine((list) => new Set(list.map((f) => f.key)).size === list.length, 'Champs en double.');

export const referenceTemplateSchema = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,64}$/, 'Identifiant de modèle invalide.'),
  name: name.refine((v) => !!v, 'Renseignez le nom du modèle.'),
  category: text(120),
  supplier: text(120),
  fields: z
    .array(z.object({ key: fieldKey, required: z.boolean().default(false) }))
    .max(MAX_TEMPLATE_FIELDS, `Modèle : ${MAX_TEMPLATE_FIELDS} champs maximum.`)
    .refine((list) => new Set(list.map((f) => f.key)).size === list.length, 'Champs en double.'),
});

const templatesSchema = z
  .array(referenceTemplateSchema)
  .max(MAX_TEMPLATES, `Modèles : ${MAX_TEMPLATES} maximum.`)
  .default([])
  .refine((list) => new Set(list.map((t) => t.id)).size === list.length, 'Modèles en double.');

export const referenceSettingsSchema = z
  .object({
    categories: uniqueNames('Catégories'),
    suppliers: suppliersSchema,
    fields: fieldsSchema,
    templates: templatesSchema,
  })
  .superRefine((settings, ctx) => {
    const known = new Set(settings.fields.map((f) => f.key));
    for (const t of settings.templates)
      for (const f of t.fields)
        if (!known.has(f.key))
          ctx.addIssue({
            code: 'custom',
            message: `Le modèle « ${t.name} » utilise un champ absent du dictionnaire : ${f.key}.`,
          });
  });

const entryFields = {
  category: name,
  supplier: name,
  reference: text(120),
  label: text(200),
  data,
};
const entryRule = (v: { reference: string; label: string }) => !!v.reference || !!v.label;
const entryMessage = 'Renseignez une référence ou un libellé.';

export const referenceEntrySchema = z.object(entryFields).refine(entryRule, entryMessage);

// Import : une ligne « à vérifier » est écartée sauf si l'utilisateur la confirme.
const importRecordSchema = z
  .object({
    ...entryFields,
    validation_status: z.enum(VALIDATION_STATUSES).optional(),
  })
  .refine(entryRule, entryMessage);

const importDocument = z
  .object({
    format: z.string().max(60).optional(),
    version: z.string().max(20).optional(),
    settings: referenceSettingsSchema.optional(),
    entries: z.array(importRecordSchema).max(MAX_ENTRIES).optional(),
    records: z.array(importRecordSchema).max(MAX_ENTRIES).optional(),
  })
  .refine((d) => !!(d.entries || d.records), 'Aucune référence dans le fichier.')
  .refine(
    (d) => (d.entries?.length ?? 0) + (d.records?.length ?? 0) <= MAX_ENTRIES,
    `Import : ${MAX_ENTRIES} références maximum.`,
  );

export const referenceActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('saveSettings'), settings: referenceSettingsSchema }),
  z.object({ action: z.literal('addCatalog') }),
  z.object({ action: z.literal('createEntry'), entry: referenceEntrySchema }),
  z.object({
    action: z.literal('updateEntry'),
    id: z.string().min(1).max(128),
    entry: referenceEntrySchema,
  }),
  z.object({ action: z.literal('deleteEntry'), id: z.string().min(1).max(128) }),
  z.object({
    action: z.literal('import'),
    document: importDocument,
    acceptToReview: z.boolean().default(false),
  }),
]);

export type ReferenceSettings = z.infer<typeof referenceSettingsSchema>;
export type ReferenceTemplate = z.infer<typeof referenceTemplateSchema>;
export type ReferenceField = z.infer<typeof referenceFieldSchema>;
export type ReferenceEntry = z.infer<typeof referenceEntrySchema>;
export type ReferenceAction = z.infer<typeof referenceActionSchema>;
export type StoredEntry = ReferenceEntry & { id: string; created: string; updated: string };

export const emptySettings = (): ReferenceSettings => ({
  categories: [],
  suppliers: [],
  fields: [],
  templates: [],
});

// Catalogue fourni : seuls les fournisseurs « verified » sont ajoutés automatiquement.
export const catalogFields = (): ReferenceField[] =>
  catalog.fields.map((f) => ({ key: f.key, label: f.label, type: f.type }) as ReferenceField);

export const catalogTemplates = (): ReferenceTemplate[] =>
  catalog.templates.map((t) => ({
    ...t,
    fields: t.fields.map((f) => ({ key: f.key, required: f.required })),
  }));

export const catalogSuppliers = (): ReferenceSupplier[] =>
  catalog.suppliers
    .filter((s) => s.status === 'verified')
    .map((s) => ({ name: s.name, zone: '', active: true }));

export const catalogToReview = () => catalog.suppliers.filter((s) => s.status === 'to_verify');

// Réglages d'un compte qui n'a encore rien enregistré : catalogue vérifié.
export const catalogSettings = (): ReferenceSettings => {
  const templates = catalogTemplates();
  return {
    categories: dedupe(templates.map((t) => t.category).filter(Boolean), (v) => v.toLowerCase()),
    suppliers: catalogSuppliers(),
    fields: catalogFields(),
    templates,
  };
};

// Adds names found in entries (or imports) to the managed lists, keeping existing order.
export function mergeSettings(
  current: ReferenceSettings,
  extra: Partial<ReferenceSettings>,
): ReferenceSettings {
  const categories = dedupe(
    [...current.categories, ...(extra.categories ?? []).map((v) => v.trim())],
    (v) => v.toLowerCase(),
  );
  const suppliers = dedupe(
    [...current.suppliers, ...(extra.suppliers ?? [])].map((s) => ({
      ...s,
      name: s.name.trim(),
    })),
    (s) => s.name.toLowerCase(),
  );
  const fields = [...current.fields];
  for (const f of extra.fields ?? []) if (!fields.some((c) => c.key === f.key)) fields.push(f);
  const templates = [...current.templates];
  for (const t of extra.templates ?? [])
    if (!templates.some((c) => c.id === t.id)) templates.push(t);
  return { categories, suppliers, fields, templates };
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

export function entryNames(entries: ReferenceEntry[]): Partial<ReferenceSettings> {
  return {
    categories: entries.map((e) => e.category).filter(Boolean),
    suppliers: entries
      .map((e) => e.supplier)
      .filter(Boolean)
      .map((n) => ({ name: n, zone: '', active: true })),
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
