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
  // Champs inconnus des données : créés à partir de leur clé (les champs du catalogue existent).
  const keys = result.settings.fields.map((f) => f.key);
  assert.ok(keys.includes('taille'));
  assert.equal(keys.filter((k) => k === 'numero_client').length, 1);
  const added = result.settings.fields.slice(model.catalogFields().length).map((f) => f.key);
  assert.equal(new Set(added).size, added.length);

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

test('catalogue : modèles par fournisseur, vérifiés seulement, zone configurable', () => {
  const settings = model.catalogSettings();
  const ids = settings.templates.map((t) => t.id);
  // Plusieurs contrats d'un même fournisseur : eau, électricité et Internet ONEE séparés.
  assert.ok(
    ids.includes('eau-onee') && ids.includes('electricite-onee') && ids.includes('internet-autre'),
  );
  assert.equal(new Set(ids).size, ids.length);
  for (const t of settings.templates) {
    assert.ok(t.category, `modèle sans catégorie : ${t.id}`);
    for (const f of t.fields)
      assert.ok(
        settings.fields.some((c) => c.key === f.key),
        t.id,
      );
  }
  // Seuls les fournisseurs vérifiés arrivent dans les listes ; les autres restent à confirmer.
  const names = settings.suppliers.map((s) => s.name);
  assert.deepEqual(names, [
    'ONEE',
    'Maroc Telecom',
    'Orange Maroc',
    'inwi',
    'Direction Générale des Impôts (DGI)',
    'Trésorerie Générale du Royaume (TGR)',
  ]);
  assert.ok(!names.includes('LYDEC') && !names.includes('RADEEF') && !names.includes('CNSS'));
  assert.ok(model.catalogToReview().some((s) => s.name === 'RADEEF'));
  assert.ok(
    model.catalogToReview().every((s) => s.status === 'to_verify' && !names.includes(s.name)),
  );
  // Aucun modèle ne rattache un fournisseur local à une zone sans vérification.
  assert.equal(
    settings.templates.some((t) => model.catalogToReview().some((s) => s.name === t.supplier)),
    false,
  );
  assert.equal(model.catalogZone().label, 'Oriental');
  // Données du catalogue, pas de listes codées en dur dans le composant.
  const ui = fs.readFileSync('app/dashboard-references.tsx', 'utf8');
  assert.equal(/RADEEF|LYDEC|ONEE/.test(ui), false);
});

test('catalogue : compte neuf, ajout sans écraser, modèles personnalisés conservés', async () => {
  const db = fixture();
  const fresh = await store.readSettings(db, 'user1');
  assert.ok(fresh.templates.some((t) => t.id === 'eau-onee'));
  const mine = {
    id: 'mon-modele',
    name: 'Mon modèle',
    category: 'Maison',
    supplier: '',
    fields: [],
  };
  await store.saveSettings(
    db,
    'user1',
    { ...fresh, categories: ['Maison'], templates: [mine] },
    NOW,
  );
  const added = await store.addCatalog(db, 'user1', LATER);
  assert.deepEqual(added.categories, ['Maison', ...fresh.categories]);
  assert.equal(added.templates[0].id, 'mon-modele');
  assert.equal(added.templates.length, fresh.templates.length + 1);
  // Un second ajout ne duplique rien.
  const again = await store.addCatalog(db, 'user1', LATER);
  assert.equal(again.templates.length, added.templates.length);
  assert.ok(again.suppliers.some((s) => s.name === 'ONEE'));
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

// Modèle personnalisé : champs obligatoires et facultatifs, rempli depuis le formulaire.
const myTemplate = () => ({
  id: 'mon-contrat',
  name: 'Mon contrat',
  category: 'Boutique',
  supplier: 'Local',
  fields: [
    { key: 'numero_client', required: true },
    { key: 'notes', required: false },
  ],
});

test('modèle : une référence remplie depuis un modèle garde ses champs', async () => {
  const db = fixture();
  const settings = await store.readSettings(db, 'user1');
  await store.saveSettings(db, 'user1', { ...settings, templates: [myTemplate()] }, NOW);
  const created = await store.createEntry(
    db,
    'user1',
    {
      category: 'Boutique',
      supplier: 'Local',
      reference: '',
      label: 'Contrat 1',
      data: { numero_client: 'C-1' },
    },
    NOW,
    'm1',
  );
  assert.deepEqual(created.data, { numero_client: 'C-1' });
  const saved = await store.readSettings(db, 'user1');
  assert.equal(saved.templates[0].fields.find((f) => f.key === 'numero_client').required, true);
  const view = await store.referencesByToken(db, await store.ensureAccessToken(db, 'user1', NOW));
  assert.deepEqual(view.entries[0].data, { numero_client: 'C-1' });
});

test('référence libre : sans modèle, sans catégorie imposée', async () => {
  const db = fixture();
  const free = {
    category: 'Chose inventée',
    supplier: 'Épicerie du coin',
    reference: '',
    label: 'Achat',
    data: {},
  };
  const created = await store.createEntry(db, 'user1', free, NOW, 'f1');
  assert.equal(created.label, 'Achat');
  const settings = await store.readSettings(db, 'user1');
  // La catégorie et le fournisseur libres entrent dans les listes, sans rien rendre obligatoire.
  assert.ok(settings.categories.includes('Chose inventée'));
  assert.ok(settings.suppliers.some((s) => s.name === 'Épicerie du coin'));
  assert.equal(
    settings.templates.some((t) => t.category === 'Chose inventée'),
    false,
  );
});

test('modèle modifié : les références déjà saisies restent intactes', async () => {
  const db = fixture();
  const settings = await store.readSettings(db, 'user1');
  await store.saveSettings(db, 'user1', { ...settings, templates: [myTemplate()] }, NOW);
  await store.createEntry(
    db,
    'user1',
    {
      category: 'Boutique',
      supplier: 'Local',
      reference: 'R-1',
      label: 'Contrat 1',
      data: { numero_client: 'C-1', notes: 'payé', obstacle: 'ancien champ' },
    },
    NOW,
    'k1',
  );
  // On renomme le modèle et on retire son second champ.
  const changed = {
    ...myTemplate(),
    name: 'Mon contrat (2026)',
    fields: [{ key: 'numero_client', required: true }],
  };
  const saved = await store.saveSettings(db, 'user1', { ...settings, templates: [changed] }, LATER);
  assert.equal(saved.templates[0].name, 'Mon contrat (2026)');
  const [stored] = await store.listEntries(db, 'user1');
  assert.deepEqual(stored.data, { numero_client: 'C-1', notes: 'payé', obstacle: 'ancien champ' });
  assert.equal(stored.updated, NOW);
});

test('fournisseur : nouveau fournisseur local, puis désactivation sans perte de référence', async () => {
  const db = fixture();
  const settings = await store.readSettings(db, 'user1');
  const withLocal = await store.saveSettings(
    db,
    'user1',
    {
      ...settings,
      suppliers: [...settings.suppliers, { name: 'Régie Oujda', zone: 'Oriental', active: true }],
    },
    NOW,
  );
  assert.deepEqual(withLocal.suppliers.at(-1), {
    name: 'Régie Oujda',
    zone: 'Oriental',
    active: true,
  });
  await store.createEntry(
    db,
    'user1',
    { category: 'Eau', supplier: 'Régie Oujda', reference: 'O-1', label: '', data: {} },
    NOW,
    's1',
  );
  // Retirer un fournisseur utilisé est refusé par un message explicite : on garde la référence.
  const toggled = await store.saveSettings(
    db,
    'user1',
    {
      ...withLocal,
      suppliers: withLocal.suppliers.map((s) =>
        s.name === 'Régie Oujda' ? { ...s, active: false } : s,
      ),
    },
    LATER,
  );
  assert.equal(toggled.suppliers.at(-1).active, false);
  assert.equal((await store.listEntries(db, 'user1'))[0].supplier, 'Régie Oujda');
});

test('plusieurs contrats du même fournisseur restent distincts', async () => {
  const db = fixture();
  const entryOf = (category, reference, data) => ({
    category,
    supplier: 'ONEE',
    reference,
    label: '',
    data,
  });
  await store.createEntry(db, 'user1', entryOf('Eau', 'E-1', { numero_client: '11' }), NOW, 'a');
  await store.createEntry(
    db,
    'user1',
    entryOf('Électricité', 'EL-1', { numero_client: '22' }),
    NOW,
    'b',
  );
  const list = await store.listEntries(db, 'user1');
  assert.deepEqual(
    list.map((e) => [e.category, e.reference, e.supplier]),
    [
      ['Eau', 'E-1', 'ONEE'],
      ['Électricité', 'EL-1', 'ONEE'],
    ],
  );
});

test('champ personnalisé : créé, typé, utilisable dans un modèle', async () => {
  const db = fixture();
  const settings = await store.readSettings(db, 'user1');
  const key = model.fieldKeyFor(
    'Année de facture',
    settings.fields.map((f) => f.key),
  );
  assert.equal(
    model.fieldKeyFor(
      'Année de facture',
      settings.fields.map((f) => f.key),
    ),
    'annee_de_facture',
  );
  // Clé réservée au marqueur « champs uniquement » : jamais proposée comme champ.
  assert.equal(model.fieldKeyFor('Custom fields', []), 'custom_fields_2');
  const withField = await store.saveSettings(
    db,
    'user1',
    {
      ...settings,
      fields: [...settings.fields, { key, label: 'Année de facture', type: 'number' }],
      templates: [
        ...settings.templates,
        { id: 'annee', name: 'Avec année', category: '', supplier: '', fields: [{ key }] },
      ],
    },
    NOW,
  );
  assert.equal(withField.fields.at(-1).type, 'number');
  await store.createEntry(
    db,
    'user1',
    { category: '', supplier: '', reference: '', label: 'Facture', data: { [key]: 2026 } },
    NOW,
    'c1',
  );
  assert.deepEqual((await store.listEntries(db, 'user1'))[0].data, { [key]: 2026 });
});

test('import Gemini : records, provider et contract_name, validation à vérifier', async () => {
  const db = fixture();
  const document = {
    format: 'soralink_references',
    source: 'gemini',
    records: [
      {
        provider: 'Régie Oujda',
        category: 'Eau',
        contract_name: 'Contrat principal',
        reference: 'OU-1',
        fields: { numero_client: '5566', code_abonne: 'A9', mot_de_passe: 'secret' },
        validation_status: 'to_review',
      },
      {
        provider: 'ONEE',
        category: 'électricité',
        contract_name: 'Compteur atelier',
        reference: 'EL-7',
        fields: { numero_client: '7788', annee: 2026 },
        validation_status: 'verified',
      },
    ],
  };
  assert.equal(model.referenceActionSchema.safeParse({ action: 'import', document }).success, true);
  const result = await store.importReferences(db, 'user1', document, NOW, true);
  assert.equal(result.imported, 2);
  assert.equal(result.skipped, 0);
  const list = await store.listEntries(db, 'user1');
  // Ordre de la liste non significatif : on retrouve chaque ligne par son fournisseur.
  const regie = list.find((e) => e.supplier === 'Régie Oujda');
  const onee = list.find((e) => e.supplier === 'ONEE');
  assert.equal(list.length, 2);
  assert.equal(regie.supplier, 'Régie Oujda');
  assert.equal(regie.label, 'Contrat principal');
  assert.equal(onee.supplier, 'ONEE');
  // Catégorie normalisée sur le nom existant, pas de doublon insensible à la casse.
  assert.equal(onee.category, 'Électricité');
  assert.deepEqual(onee.data, { numero_client: '7788', annee: 2026 });
  // Champ inconnu créé, numéro créé en type nombre, champ sensible ignoré.
  const keys = result.settings.fields.map((f) => f.key);
  assert.ok(keys.includes('code_abonne'));
  assert.equal(result.settings.fields.find((f) => f.key === 'annee').type, 'number');
  assert.equal(keys.includes('mot_de_passe'), false);
  assert.equal(JSON.stringify(list).includes('secret'), false);
  assert.equal(result.newFields, 1);
  // Fournisseur local importé à l'état actif, sans zone inventée.
  const local = result.settings.suppliers.find((s) => s.name === 'Régie Oujda');
  assert.deepEqual(local, { name: 'Régie Oujda', zone: '', active: true });
});

test('import Gemini : lignes « à vérifier » ignorées sans confirmation', async () => {
  const db = fixture();
  const document = {
    records: [
      { provider: 'ONEE', contract_name: 'A', reference: 'A-1', fields: {} },
      {
        provider: 'ONEE',
        contract_name: 'B',
        reference: 'B-1',
        fields: {},
        validation_status: 'to_review',
      },
    ],
  };
  const result = await store.importReferences(db, 'user1', document, NOW);
  assert.equal(result.imported, 1);
  assert.equal(result.skipped, 1);
  assert.deepEqual(
    (await store.listEntries(db, 'user1')).map((e) => e.reference),
    ['A-1'],
  );
});

test('import : réglages enregistrés conservés, seule la nouvelle liste est ajoutée', async () => {
  const db = fixture();
  const settings = await store.readSettings(db, 'user1');
  const before = await store.saveSettings(
    db,
    'user1',
    {
      ...settings,
      categories: [...settings.categories, 'Atelier'],
      templates: [...settings.templates, myTemplate()],
    },
    NOW,
  );
  const result = await store.importReferences(
    db,
    'user1',
    {
      settings: { categories: ['Autre'], suppliers: [], fields: [{ key: 'x_1', label: 'X 1' }] },
      entries: [{ reference: 'R-9', supplier: 'Inconnu SARL', category: 'Autre' }],
    },
    LATER,
  );
  // Rien n'est remplacé : les modèles et catégories existants restent en tête.
  assert.deepEqual(
    result.settings.templates.map((t) => t.id),
    before.templates.map((t) => t.id),
  );
  assert.deepEqual(
    result.settings.categories.slice(0, before.categories.length),
    before.categories,
  );
  assert.ok(result.settings.categories.includes('Autre'));
  assert.ok(result.settings.fields.some((f) => f.key === 'x_1'));
  assert.ok(result.settings.suppliers.some((s) => s.name === 'Inconnu SARL'));
  // `x_1` vient de la liste de champs du fichier, pas des données : il n'est pas marqué « nouveau ».
  assert.equal(result.newFields, 0);
  assert.ok(result.settings.fields.some((f) => f.key === 'x_1'));
});

test('import : lignes vides et fichiers sans référence refusés', async () => {
  const prepared = model.prepareImport(
    { records: [{ provider: 'ONEE', fields: { numero_client: '1' } }, {}] },
    model.emptySettings(),
  );
  assert.equal(prepared.entries.length, 0);
  assert.deepEqual(
    prepared.skipped.map((s) => s.reason),
    ['invalid', 'invalid'],
  );
  assert.equal(
    model.referenceActionSchema.safeParse({ action: 'import', document: { records: [] } }).success,
    false,
  );
});

test('bibliothèque : filtre par catégorie, fournisseur et recherche, sans accents', () => {
  const ui = load(path.resolve('app/dashboard-references.tsx'));
  const settings = model.catalogSettings();
  const { filterTemplates, supplierTemplates, FIELDS_ONLY_TEMPLATE } = ui;
  const all = [FIELDS_ONLY_TEMPLATE, ...settings.templates];
  const eau = filterTemplates(all, settings.fields, { category: 'eau' });
  assert.ok(
    eau.length > 0 && eau.every((t) => t.category === 'Eau' || t.id === FIELDS_ONLY_TEMPLATE.id),
  );
  const onee = filterTemplates(all, settings.fields, { category: 'Eau', supplier: 'ONEE' });
  assert.deepEqual(
    onee.map((t) => t.id),
    ['eau-onee'],
  );
  assert.deepEqual(
    filterTemplates(all, settings.fields, { query: 'ELECTRICITE' }).map((t) => t.id),
    ['electricite-onee', 'electricite-regie'],
  );
  assert.deepEqual(
    filterTemplates(all, settings.fields, { query: 'numéro de compteur' })
      .map((t) => t.id)
      .slice(0, 1),
    ['eau-onee'],
  );
  // Les fournisseurs locaux sans modèle restent proposés, sans champ imposé.
  const locals = supplierTemplates(
    [
      { name: 'Régie Oujda', zone: 'Oriental', active: true },
      { name: 'Off', zone: '', active: false },
    ],
    settings.templates,
    'Eau',
  );
  assert.deepEqual(
    locals.map((t) => [t.supplier, t.category, t.fields.length]),
    [['Régie Oujda', 'Eau', 0]],
  );
});
