import { ApiInputError, validateInput } from '../api-validation';
import {
  buildExport,
  catalogFields,
  catalogSettings,
  catalogSuppliers,
  catalogTemplates,
  emptySettings,
  entryNames,
  MAX_ENTRIES,
  mergeSettings,
  referenceSettingsSchema,
  type ReferenceEntry,
  type ReferenceField,
  type ReferenceSettings,
  type StoredEntry,
} from './model';

type Row = {
  id: string;
  category: string;
  supplier: string;
  reference: string;
  label: string;
  data: string;
  created: string;
  updated: string;
};

function toEntry(row: Row): StoredEntry {
  let data: ReferenceEntry['data'] = {};
  try {
    data = JSON.parse(row.data);
  } catch {
    data = {};
  }
  return {
    id: row.id,
    category: row.category,
    supplier: row.supplier,
    reference: row.reference,
    label: row.label,
    data,
    created: row.created,
    updated: row.updated,
  };
}

export async function readSettings(
  database: D1Database,
  owner: string,
): Promise<ReferenceSettings> {
  const row = await database
    .prepare('SELECT data FROM reference_settings WHERE owner = ?')
    .bind(owner)
    .first<{ data: string }>();
  // Un compte neuf part du catalogue vérifié ; un compte existant garde ses réglages.
  if (!row) return catalogSettings();
  try {
    const parsed = referenceSettingsSchema.safeParse(JSON.parse(row.data));
    return parsed.success ? parsed.data : emptySettings();
  } catch {
    return emptySettings();
  }
}

// Ajoute au compte les modèles, champs et fournisseurs vérifiés absents ; rien n'est remplacé.
export async function addCatalog(database: D1Database, owner: string, now: string) {
  const settings = await readSettings(database, owner);
  const catalog = catalogSettings();
  const merged = checkedSettings(settings, {
    categories: catalog.categories,
    fields: catalogFields(),
    templates: catalogTemplates(),
    suppliers: catalogSuppliers(),
  });
  await settingsStatement(database, owner, merged, now).run();
  return merged;
}

export async function listEntries(database: D1Database, owner: string): Promise<StoredEntry[]> {
  const { results } = await database
    .prepare('SELECT * FROM reference_entries WHERE owner = ? ORDER BY created, id')
    .bind(owner)
    .all<Row>();
  return results.map(toEntry);
}

// Settings lists must cover every name used by an entry, so a saved list never drops a used value.
function settingsStatement(
  database: D1Database,
  owner: string,
  settings: ReferenceSettings,
  now: string,
) {
  return database
    .prepare(
      'INSERT INTO reference_settings(owner, data, updated) VALUES(?, ?, ?) ON CONFLICT(owner) DO UPDATE SET data = excluded.data, updated = excluded.updated',
    )
    .bind(owner, JSON.stringify(settings), now);
}

function checkedSettings(current: ReferenceSettings, extra: Partial<ReferenceSettings>) {
  return validateInput(referenceSettingsSchema, mergeSettings(current, extra));
}

export async function saveSettings(
  database: D1Database,
  owner: string,
  settings: ReferenceSettings,
  now: string,
) {
  const entries = await listEntries(database, owner);
  const merged = checkedSettings(settings, entryNames(entries));
  await settingsStatement(database, owner, merged, now).run();
  return merged;
}

export async function createEntry(
  database: D1Database,
  owner: string,
  entry: ReferenceEntry,
  now: string,
  id = crypto.randomUUID(),
): Promise<StoredEntry> {
  const count = await database
    .prepare('SELECT COUNT(*) AS n FROM reference_entries WHERE owner = ?')
    .bind(owner)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_ENTRIES)
    throw new ApiInputError(`Limite de ${MAX_ENTRIES} références atteinte.`);
  const settings = await readSettings(database, owner);
  const merged = checkedSettings(settings, entryNames([entry]));
  await database.batch([
    database
      .prepare(
        'INSERT INTO reference_entries(id, owner, category, supplier, reference, label, data, created, updated) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        id,
        owner,
        entry.category,
        entry.supplier,
        entry.reference,
        entry.label,
        JSON.stringify(entry.data),
        now,
        now,
      ),
    settingsStatement(database, owner, merged, now),
  ]);
  return { ...entry, id, created: now, updated: now };
}

async function requireEntry(database: D1Database, owner: string, id: string) {
  const row = await database
    .prepare('SELECT created FROM reference_entries WHERE id = ? AND owner = ?')
    .bind(id, owner)
    .first<{ created: string }>();
  if (!row) throw new ApiInputError('Référence introuvable.', 404);
  return row;
}

export async function updateEntry(
  database: D1Database,
  owner: string,
  id: string,
  entry: ReferenceEntry,
  now: string,
): Promise<StoredEntry> {
  const current = await requireEntry(database, owner, id);
  const settings = await readSettings(database, owner);
  const merged = checkedSettings(settings, entryNames([entry]));
  await database.batch([
    database
      .prepare(
        'UPDATE reference_entries SET category = ?, supplier = ?, reference = ?, label = ?, data = ?, updated = ? WHERE id = ? AND owner = ?',
      )
      .bind(
        entry.category,
        entry.supplier,
        entry.reference,
        entry.label,
        JSON.stringify(entry.data),
        now,
        id,
        owner,
      ),
    settingsStatement(database, owner, merged, now),
  ]);
  return { ...entry, id, created: current.created, updated: now };
}

export async function deleteEntry(database: D1Database, owner: string, id: string) {
  await requireEntry(database, owner, id);
  await database
    .prepare('DELETE FROM reference_entries WHERE id = ? AND owner = ?')
    .bind(id, owner)
    .run();
}

// Imported entries always receive new ids, so an import never overwrites existing references.
type ImportRecord = ReferenceEntry & { validation_status?: 'verified' | 'to_review' };

// Données sans champ connu : le champ est créé à partir de sa clé.
function fieldsFromData(entries: ReferenceEntry[], known: ReferenceField[]): ReferenceField[] {
  const found = new Map<string, ReferenceField>();
  for (const entry of entries)
    for (const [key, value] of Object.entries(entry.data)) {
      if (known.some((f) => f.key === key) || found.has(key)) continue;
      const label = key.replace(/_/g, ' ');
      found.set(key, {
        key,
        label: label.charAt(0).toUpperCase() + label.slice(1),
        type: typeof value === 'number' ? 'number' : 'text',
      });
    }
  return [...found.values()];
}

export async function importReferences(
  database: D1Database,
  owner: string,
  document: {
    settings?: ReferenceSettings;
    entries?: ImportRecord[];
    records?: ImportRecord[];
  },
  now: string,
  acceptToReview = false,
) {
  const records = [...(document.entries ?? []), ...(document.records ?? [])];
  // Les lignes « à vérifier » ne sont enregistrées qu'après confirmation explicite.
  const accepted: ReferenceEntry[] = records.filter(
    (r) => acceptToReview || r.validation_status !== 'to_review',
  );
  const count = await database
    .prepare('SELECT COUNT(*) AS n FROM reference_entries WHERE owner = ?')
    .bind(owner)
    .first<{ n: number }>();
  if ((count?.n ?? 0) + accepted.length > MAX_ENTRIES)
    throw new ApiInputError(`Limite de ${MAX_ENTRIES} références atteinte.`);
  const settings = await readSettings(database, owner);
  const merged = checkedSettings(checkedSettings(settings, document.settings ?? {}), {
    ...entryNames(accepted),
    fields: fieldsFromData(accepted, settings.fields),
  });
  const inserts = accepted.map((entry) =>
    database
      .prepare(
        'INSERT INTO reference_entries(id, owner, category, supplier, reference, label, data, created, updated) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        crypto.randomUUID(),
        owner,
        entry.category,
        entry.supplier,
        entry.reference,
        entry.label,
        JSON.stringify(entry.data),
        now,
        now,
      ),
  );
  await database.batch([...inserts, settingsStatement(database, owner, merged, now)]);
  return { imported: accepted.length, skipped: records.length - accepted.length, settings: merged };
}

export async function exportReferences(database: D1Database, owner: string, now = new Date()) {
  const [settings, entries] = await Promise.all([
    readSettings(database, owner),
    listEntries(database, owner),
  ]);
  return buildExport(settings, entries, now);
}

// Private QR access: one permanent random token per account, never rotated in this lot.
export async function ensureAccessToken(database: D1Database, owner: string, now: string) {
  const found = await database
    .prepare('SELECT token FROM reference_access WHERE owner = ?')
    .bind(owner)
    .first<{ token: string }>();
  if (found) return found.token;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  await database
    .prepare('INSERT OR IGNORE INTO reference_access(owner, token, created) VALUES(?, ?, ?)')
    .bind(owner, token, now)
    .run();
  const row = await database
    .prepare('SELECT token FROM reference_access WHERE owner = ?')
    .bind(owner)
    .first<{ token: string }>();
  return row?.token ?? '';
}

export async function referencesByToken(database: D1Database, token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const access = await database
    .prepare('SELECT owner FROM reference_access WHERE token = ?')
    .bind(token)
    .first<{ owner: string }>();
  if (!access) return null;
  return exportReferences(database, access.owner);
}
