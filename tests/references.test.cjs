const { test } = require('node:test'),
  strictAssert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { load } = require('./ts-loader.cjs');
// Values built in the loaded module come from another realm: compare them as plain JSON.
const assert = {
  ...strictAssert,
  deepEqual: (a, b) => strictAssert.deepEqual(JSON.parse(JSON.stringify(a)), b),
};
const model = load(path.resolve('app/lib/references/model.ts'));
const store = load(path.resolve('app/lib/references/store.ts'));
const { ApiInputError, validateInput } = load(path.resolve('app/lib/api-validation.ts'));

function fixture() {
  const sqlite = new DatabaseSync(':memory:');
  for (const name of fs
    .readdirSync('drizzle')
    .filter((n) => /^\d{4}.*\.sql$/.test(n))
    .sort())
    sqlite.exec(fs.readFileSync('drizzle/' + name, 'utf8'));
  return {
    prepare(sql) {
      let values = [];
      return {
        bind(...args) {
          values = args;
          return this;
        },
        async first() {
          return sqlite.prepare(sql).get(...values) || null;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...values) };
        },
        async run() {
          return {
            results: [],
            meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) },
          };
        },
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const result = [];
        for (const statement of statements) result.push(await statement.run());
        sqlite.exec('COMMIT');
        return result;
      } catch (e) {
        sqlite.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

const NOW = '2026-01-01T10:00:00.000Z';
const LATER = '2026-01-02T10:00:00.000Z';
const entry = (over = {}) => ({
  category: 'Cuir',
  supplier: 'Atelier Nord',
  reference: 'REF-1',
  label: 'Sac',
  data: { couleur: 'noir', poids: 1.2 },
  ...over,
});

test('schémas : actions, références et clés de champs', () => {
  const { referenceActionSchema, referenceEntrySchema } = model;
  assert.equal(referenceActionSchema.safeParse({ action: 'deleteEntry', id: 'a' }).success, true);
  assert.equal(referenceActionSchema.safeParse({ action: 'unknown' }).success, false);
  assert.equal(referenceEntrySchema.safeParse(entry({ reference: '', label: '' })).success, false);
  assert.equal(
    referenceEntrySchema.safeParse(entry({ reference: '', label: 'Ceinture' })).success,
    true,
  );
  assert.equal(referenceEntrySchema.safeParse(entry({ data: { 'Bad Key': 'x' } })).success, false);
  assert.equal(
    referenceEntrySchema.safeParse(entry({ data: { couleur: 'x'.repeat(1001) } })).success,
    false,
  );
});

test('listes : doublons ignorés sans casse, limite de 60 noms', () => {
  const { referenceSettingsSchema, MAX_LIST } = model;
  const parsed = referenceSettingsSchema.parse({
    categories: ['Cuir', 'cuir', '  Tissu  ', ''],
    suppliers: [],
    fields: [{ key: 'couleur', label: 'Couleur' }],
  });
  assert.deepEqual(parsed.categories, ['Cuir', 'Tissu']);
  const many = Array.from({ length: MAX_LIST + 1 }, (_, i) => 'C' + i);
  assert.throws(
    () => validateInput(referenceSettingsSchema, { categories: many, suppliers: [], fields: [] }),
    ApiInputError,
  );
});

test('fusion : garde l’ordre existant et ajoute sans doublon', () => {
  const merged = model.mergeSettings(
    {
      categories: ['Cuir'],
      suppliers: [{ name: 'A', zone: 'Nord', active: true }],
      fields: [{ key: 'couleur', label: 'Couleur', type: 'text' }],
      templates: [],
    },
    {
      categories: ['tissu', 'CUIR', 'Métal'],
      suppliers: [{ name: 'a', zone: '', active: true }],
      fields: [
        { key: 'couleur', label: 'Autre', type: 'text' },
        { key: 'poids', label: 'Poids', type: 'number' },
      ],
    },
  );
  assert.deepEqual(merged.categories, ['Cuir', 'tissu', 'Métal']);
  assert.deepEqual(merged.suppliers, [{ name: 'A', zone: 'Nord', active: true }]);
  assert.deepEqual(
    merged.fields.map((f) => f.key),
    ['couleur', 'poids'],
  );
  assert.equal(merged.fields[0].label, 'Couleur');
});

test('CRUD : création, mise à jour, suppression et listes', async () => {
  const db = fixture();
  const created = await store.createEntry(db, 'user1', entry(), NOW, 'e1');
  assert.equal(created.id, 'e1');
  assert.equal(created.created, NOW);
  const settings = await store.readSettings(db, 'user1');
  const catalog = model.catalogSettings();
  assert.deepEqual(settings.categories, [...catalog.categories, 'Cuir']);
  assert.deepEqual(
    settings.suppliers.map((s) => s.name),
    [...catalog.suppliers.map((s) => s.name), 'Atelier Nord'],
  );

  const updated = await store.updateEntry(db, 'user1', 'e1', entry({ label: 'Sac XL' }), LATER);
  assert.equal(updated.label, 'Sac XL');
  assert.equal(updated.created, NOW);
  assert.equal(updated.updated, LATER);

  const list = await store.listEntries(db, 'user1');
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].data, { couleur: 'noir', poids: 1.2 });

  await store.deleteEntry(db, 'user1', 'e1');
  assert.equal((await store.listEntries(db, 'user1')).length, 0);
});

test('isolation : un compte ne voit ni ne modifie les références d’un autre', async () => {
  const db = fixture();
  await store.createEntry(db, 'user1', entry(), NOW, 'e1');
  assert.deepEqual(await store.listEntries(db, 'user2'), []);
  await assert.rejects(
    store.updateEntry(db, 'user2', 'e1', entry(), LATER),
    (e) => e.status === 404,
  );
  await assert.rejects(store.deleteEntry(db, 'user2', 'e1'), (e) => e.status === 404);
  assert.equal((await store.listEntries(db, 'user1')).length, 1);
});

test('réglages : une catégorie utilisée ne peut pas être retirée', async () => {
  const db = fixture();
  await store.createEntry(db, 'user1', entry(), NOW, 'e1');
  const saved = await store.saveSettings(
    db,
    'user1',
    {
      categories: ['Tissu'],
      suppliers: [],
      fields: [{ key: 'couleur', label: 'Couleur', type: 'text' }],
      templates: [],
    },
    LATER,
  );
  assert.deepEqual(saved.categories, ['Tissu', 'Cuir']);
  assert.deepEqual(saved.suppliers, [{ name: 'Atelier Nord', zone: '', active: true }]);
  assert.deepEqual(await store.readSettings(db, 'user1'), saved);
});

test('limite : 2000 références par compte, création et import', async () => {
  const db = fixture();
  const insert = db.prepare(
    'INSERT INTO reference_entries(id, owner, category, supplier, reference, label, data, created, updated) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  for (let i = 0; i < model.MAX_ENTRIES; i++)
    await insert.bind('x' + i, 'full', '', '', 'R' + i, '', '{}', NOW, NOW).run();
  await assert.rejects(
    store.createEntry(db, 'full', entry(), NOW),
    (e) => e instanceof ApiInputError,
  );
  await assert.rejects(
    store.importReferences(
      db,
      'full',
      { settings: model.emptySettings(), entries: [entry()] },
      NOW,
    ),
    (e) => e instanceof ApiInputError,
  );
});

test('import : nouveaux ids, fusion des réglages, sans écraser l’existant', async () => {
  const db = fixture();
  await store.createEntry(db, 'user1', entry(), NOW, 'e1');
  const result = await store.importReferences(
    db,
    'user1',
    {
      settings: {
        categories: ['Métal'],
        suppliers: [],
        fields: [{ key: 'taille', label: 'Taille' }],
      },
      entries: [
        entry({ category: 'Métal', supplier: 'Forge', reference: 'M-9' }),
        entry({ reference: 'REF-1' }),
      ],
    },
    LATER,
  );
  assert.equal(result.imported, 2);
  assert.equal(result.skipped, 0);
  const catalog = model.catalogSettings();
  assert.deepEqual(result.settings.categories, [...catalog.categories, 'Cuir', 'Métal']);
  assert.ok(result.settings.suppliers.some((s) => s.name === 'Forge'));
  // Champs inconnus des données : créés à partir de leur clé.
  const keys = result.settings.fields.map((f) => f.key);
  assert.ok(keys.includes('taille') && keys.includes('couleur') && keys.includes('poids'));
  assert.equal(result.settings.fields.find((f) => f.key === 'poids').type, 'number');

  const list = await store.listEntries(db, 'user1');
  assert.equal(list.length, 3);
  assert.equal(new Set(list.map((e) => e.id)).size, 3);
  assert.ok(list.some((e) => e.id === 'e1' && e.reference === 'REF-1'));
});

test('import : lignes « à vérifier » écartées sauf confirmation', async () => {
  const db = fixture();
  const doc = {
    entries: [
      entry({ reference: 'OK-1' }),
      { ...entry({ reference: 'DOUTE-1' }), validation_status: 'to_review' },
    ],
  };
  const first = await store.importReferences(db, 'user1', doc, NOW);
  assert.equal(first.imported, 1);
  assert.equal(first.skipped, 1);
  assert.deepEqual(
    (await store.listEntries(db, 'user1')).map((e) => e.reference),
    ['OK-1'],
  );
  const second = await store.importReferences(db, 'user1', doc, LATER, true);
  assert.equal(second.imported, 2);
  assert.equal(second.skipped, 0);
});

test('catalogue : compte neuf et ajout sans écraser, fournisseurs à vérifier exclus', async () => {
  const db = fixture();
  const fresh = await store.readSettings(db, 'user1');
  assert.ok(fresh.templates.some((t) => t.id === 'facture-eau'));
  assert.ok(!fresh.suppliers.some((s) => s.name === 'LYDEC'));
  const custom = { ...fresh, templates: [], categories: ['Maison'] };
  await store.saveSettings(db, 'user1', custom, NOW);
  const added = await store.addCatalog(db, 'user1', LATER);
  assert.deepEqual(added.categories, ['Maison', ...fresh.categories]);
  assert.equal(added.templates.length, fresh.templates.length);
  assert.ok(added.suppliers.some((s) => s.name === 'RADEEF'));
  assert.ok(!added.suppliers.some((s) => s.name === 'Jawal'));
});

test('export : format versionné avec réglages et références', async () => {
  const db = fixture();
  await store.createEntry(db, 'user1', entry(), NOW, 'e1');
  const doc = await store.exportReferences(db, 'user1', new Date(LATER));
  assert.equal(doc.format, 'soralink_references');
  assert.equal(doc.version, '1.0');
  assert.equal(doc.exportedAt, LATER);
  assert.equal(doc.entries.length, 1);
  assert.equal(doc.entries[0].reference, 'REF-1');
  const reimport = model.referenceActionSchema.safeParse({ action: 'import', document: doc });
  assert.equal(reimport.success, true);
});

test('token QR : stable, aléatoire, accès seulement par token valide', async () => {
  const db = fixture();
  const token = await store.ensureAccessToken(db, 'user1', NOW);
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(await store.ensureAccessToken(db, 'user1', LATER), token);
  assert.notEqual(await store.ensureAccessToken(db, 'user2', NOW), token);

  await store.createEntry(db, 'user1', entry(), NOW, 'e1');
  await store.createEntry(db, 'user2', entry({ reference: 'AUTRE' }), NOW, 'e2');
  const doc = await store.referencesByToken(db, token);
  assert.deepEqual(
    doc.entries.map((e) => e.reference),
    ['REF-1'],
  );

  assert.equal(await store.referencesByToken(db, 'abc'), null);
  assert.equal(await store.referencesByToken(db, '0'.repeat(64)), null);
});

test('clé de champ : slug unique et sûr depuis le libellé', () => {
  assert.equal(model.fieldKeyFor('Numéro de série', []), 'numero_de_serie');
  assert.equal(model.fieldKeyFor('Numéro de série', ['numero_de_serie']), 'numero_de_serie_2');
  assert.equal(model.fieldKeyFor('2e voie', []), 'champ_2e_voie');
  assert.equal(model.fieldKeyFor('مرجع', []), 'champ');
  assert.ok(model.fieldKeyFor('x'.repeat(200), []).length <= 30);
});

test('lien privé : vue sans identifiants ni horodatages', async () => {
  const db = fixture();
  const owner = 'owner-a';
  await store.saveSettings(
    db,
    owner,
    {
      categories: ['Pompes'],
      suppliers: [],
      fields: [{ key: 'serie', label: 'Série', type: 'text' }],
      templates: [],
    },
    NOW,
  );
  await store.createEntry(
    db,
    owner,
    {
      category: 'Pompes',
      supplier: '',
      reference: 'P-1',
      label: 'Pompe',
      data: { serie: 'S-9' },
    },
    NOW,
  );
  const token = await store.ensureAccessToken(db, owner, NOW);
  const document = await store.referencesByToken(db, token);
  const view = JSON.parse(JSON.stringify(model.privateReferenceView(document)));
  assert.deepEqual(view.fields, [{ key: 'serie', label: 'Série', type: 'text' }]);
  assert.deepEqual(view.entries, [
    { category: 'Pompes', supplier: '', reference: 'P-1', label: 'Pompe', data: { serie: 'S-9' } },
  ]);
  assert.equal(JSON.stringify(view).includes(owner), false);
});
