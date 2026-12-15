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
// Champs qu'une référence ne doit jamais collecter, même via un import.
export const SENSITIVE_FIELD =
  /pass(word)?|mot_de_passe|pin$|_pin|code_secret|cvv|cvc|otp|validation|motdepasse/i;
// Alias alignés sur l'exemple d'import Gemini (format `records`).
export const IMPORT_ALIASES: Record<string, string> = {
  provider: 'supplier',
  contract_name: 'label',
};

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

// Import : la liste de champs du fichier sert d'alias (clé importée → champ existant par libellé).
export const importSettingsSchema = z
  .object({
    categories: uniqueNames('Catégories'),
    suppliers: suppliersSchema,
    fields: z.array(referenceFieldSchema).max(MAX_FIELDS).default([]),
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
// Format Gemini accepté : `provider` (fournisseur), `contract_name` (libellé) et `fields` imbriqués.
const importRecordSchema = z
  .object({
    category: name.optional(),
    supplier: name.optional(),
    reference: text(120).optional(),
    label: text(200).optional(),
    data: data.optional(),
    provider: name.optional(),
    contract_name: text(200).optional(),
    fields: z.record(z.string(), value).optional(),
    validation_status: z.enum(VALIDATION_STATUSES).optional(),
  })
  .transform((row): ReferenceEntry => {
    const supplier = row.supplier ?? row.provider ?? '';
    const label = row.label ?? row.contract_name ?? '';
    // Les champs imbriqués passent avant `data` : ils viennent de la facture.
    const nested: ReferenceEntry['data'] = {};
    for (const [k, v] of Object.entries(nestedFields(row as Record<string, unknown>))) {
      const key = /^[a-z][a-z0-9_]{0,39}$/.test(k) ? k : safeImportKey(k);
      if (key) nested[key] = typeof v === 'string' ? v.slice(0, 1000) : (v as number | boolean);
    }
    return {
      category: row.category ?? '',
      supplier,
      reference: row.reference ?? '',
      label,
      data: { ...row.data, ...nested },
    };
  })
  .pipe(referenceEntrySchema);

const importDocument = z
  .object({
    format: z.string().max(60).optional(),
    version: z.string().max(20).optional(),
    settings: importSettingsSchema.optional(),
    entries: z.array(importRecordSchema).max(MAX_ENTRIES).optional(),
    records: z.array(importRecordSchema).max(MAX_ENTRIES).optional(),
  })
  .refine(
    (d) => (d.entries?.length ?? 0) + (d.records?.length ?? 0) > 0,
    'Aucune référence dans le fichier.',
  )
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
export type ImportDocument = z.infer<typeof importDocument>;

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

// Région à compléter par les fournisseurs locaux réels (jamais attribués automatiquement).
export const catalogZone = () => catalog.zone;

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
export const RESERVED_KEYS = new Set(['custom_fields']);

export function fieldKeyFor(label: string, taken: string[]) {
  const base = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const root = (/^[a-z]/.test(base) ? base : 'champ_' + base).replace(/_+$/, '').slice(0, 30);
  let key = root;
  // Une clé proposée peut être réservée (identifiant de modèle) : elle est alors suffixée.
  const blocked = (k: string) => taken.includes(k) || RESERVED_KEYS.has(k);
  for (let n = 2; blocked(key); n++) key = `${root}_${n}`;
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

// Clé reconnue ou créable pour un champ importé : identifiant lisible, jamais un champ sensible.
export function safeImportKey(raw: string): string | null {
  const key = String(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (!key || SENSITIVE_FIELD.test(key)) return null;
  return /^[a-z]/.test(key) ? key : 'champ_' + key;
}

const labelFromKey = (key: string) => key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const importText = (v: unknown) =>
  typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';

// Crée (une fois) la définition d'un champ inconnu trouvé dans un fichier importé.
function importField(
  key: string,
  value: unknown,
  known: Map<string, ReferenceField>,
  created: Map<string, ReferenceField>,
) {
  if (known.has(key)) return;
  const existing = created.get(key);
  if (existing) {
    if (typeof value === 'number') existing.type = 'number';
    return;
  }
  created.set(key, {
    key,
    label: labelFromKey(key),
    type: typeof value === 'number' ? 'number' : 'text',
  });
}

const README_KEYS = new Set([
  'format',
  'version',
  'source',
  'validation_status',
  'records',
  'entries',
  'fields',
  'data',
  // Colonnes de la référence : elles ne sont jamais recopiées dans les champs.
  'category',
  'supplier',
  'reference',
  'label',
  'provider',
  'contract_name',
]);

// Champs imbriqués d'une ligne (`fields: {...}`), jamais une liste de définitions.
function nestedFields(row: Record<string, unknown>): Record<string, unknown> {
  const fields = row.fields;
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) return {};
  return Object.fromEntries(
    Object.entries(fields as Record<string, unknown>).filter(
      ([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean',
    ),
  );
}

// Prépare un fichier importé (export SoraLink ou format Gemini `records`) pour l'enregistrement :
// alias provider/contract_name, champs inconnus créés (sauf sensibles), catégories et
// fournisseurs normalisés sur les noms existants. Aucune ligne n'est écartée pour un champ
// ou une catégorie personnalisés ; seules les lignes vides le sont.
export function prepareImport(document: ImportDocument, settings: ReferenceSettings) {
  const known = new Map(settings.fields.map((f) => [f.key, f] as const));
  const created = new Map<string, ReferenceField>();
  const byLabel = new Map(settings.fields.map((f) => [f.label.toLowerCase(), f.key] as const));
  // Une clé libre (pas encore au dictionnaire) peut être rattachée à un champ existant de même libellé.
  const aliasKeys = new Map<string, string>();
  for (const r of document.settings?.fields ?? []) {
    const target = byLabel.get(r.label.toLowerCase());
    if (target && !known.has(r.key)) aliasKeys.set(r.key, target);
  }
  const categories = new Map(settings.categories.map((c) => [c.toLowerCase(), c] as const));
  const suppliers = new Map(settings.suppliers.map((s) => [s.name.toLowerCase(), s.name] as const));
  const inactive = new Set(
    settings.suppliers.filter((s) => !s.active).map((s) => s.name.toLowerCase()),
  );

  const entries: ReferenceEntry[] = [];
  const toReview: ReferenceEntry[] = [];
  const skipped: Array<{ reason: 'to_review' | 'invalid' }> = [];
  const raw: unknown[] = [...(document.entries ?? []), ...(document.records ?? [])];
  for (const record of raw) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      skipped.push({ reason: 'invalid' });
      continue;
    }
    const row = record as Record<string, unknown>;
    // Le contenu imbriqué `fields` passe avant les colonnes de l'objet extérieur.
    const source: Record<string, unknown> = { ...row, ...nestedFields(row) };
    // Une colonne `data` (export SoraLink) suit les mêmes règles, sans prendre la place de `fields`.
    if (row.data && typeof row.data === 'object' && !Array.isArray(row.data))
      for (const [k, v] of Object.entries(row.data as Record<string, unknown>))
        if (source[k] === undefined) source[k] = v;
    for (const [from, to] of Object.entries(IMPORT_ALIASES))
      if (source[to] === undefined) source[to] = source[from];
    const data: ReferenceEntry['data'] = {};
    for (const [field, raw] of Object.entries(source)) {
      if (README_KEYS.has(field)) continue;
      if (typeof raw !== 'string' && typeof raw !== 'number' && typeof raw !== 'boolean') continue;
      const key = safeImportKey(aliasKeys.get(field) ?? field);
      if (!key) continue;
      data[key] = typeof raw === 'number' ? raw : importText(raw).slice(0, 1000);
      importField(key, raw, known, created);
    }
    const category = importText(source.category);
    if (category && !categories.has(category.toLowerCase()))
      categories.set(category.toLowerCase(), category);
    const supplier = importText(source.supplier);
    if (supplier && !suppliers.has(supplier.toLowerCase()))
      suppliers.set(supplier.toLowerCase(), supplier);
    const entry: ReferenceEntry = {
      category: category ? (categories.get(category.toLowerCase()) ?? category) : '',
      supplier: supplier ? (suppliers.get(supplier.toLowerCase()) ?? supplier) : '',
      reference: importText(source.reference),
      label: importText(source.label),
      data,
    };
    if (!entry.reference && !entry.label) {
      skipped.push({ reason: 'invalid' });
      continue;
    }
    entries.push(entry);
    if (source.validation_status === 'to_review') toReview.push(entry);
  }
  return {
    entries,
    toReview,
    skipped,
    categories: [...categories.values()],
    suppliers: [
      ...settings.suppliers,
      ...[...suppliers.values()]
        .filter(
          (n) =>
            !inactive.has(n.toLowerCase()) &&
            !settings.suppliers.some((s) => s.name.toLowerCase() === n.toLowerCase()),
        )
        .map((supplierName) => ({ name: supplierName, zone: '', active: true })),
    ],
    fields: [...settings.fields, ...created.values()],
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
