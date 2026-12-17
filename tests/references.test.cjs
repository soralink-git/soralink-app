const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { load, req } = require('./ts-loader.cjs');

const service = load(path.resolve('app/lib/references-service.ts'));
const schema = load(path.resolve('app/lib/references-schema.ts'));
const qrLib = load(path.resolve('app/lib/references-qr.ts'));
const publicAddress = load(path.resolve('app/lib/public-address.ts'));
const React = req('react');
const { renderToStaticMarkup } = req('react-dom/server');
const ReadOnlyView = load(path.resolve('app/r/[token]/view.tsx')).default;

function createDbFixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
  // Table profiles minimale existante pour tester l'association compte SoraLink et la séparation
  sqlite.exec(`
    CREATE TABLE profiles (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL UNIQUE,
      data TEXT NOT NULL,
      published INTEGER NOT NULL DEFAULT 0,
      updated TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      state TEXT NOT NULL DEFAULT 'trial',
      plan TEXT NOT NULL DEFAULT 'Identite',
      expires TEXT,
      pro_enabled INTEGER NOT NULL DEFAULT 0,
      catalog_rights TEXT,
      client_access TEXT,
      card_limit INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE schema_migrations (name TEXT PRIMARY KEY NOT NULL, applied_at TEXT NOT NULL);
  `);
  sqlite.exec(fs.readFileSync(path.resolve('drizzle/0021_references_module.sql'), 'utf8'));
  sqlite.exec(
    fs.readFileSync(path.resolve('drizzle/0022_references_provider_catalog.sql'), 'utf8'),
  );

  const DB = {
    prepare(sql) {
      let params = [];
      const stmt = {
        bind(...values) {
          params = values;
          return stmt;
        },
        async first() {
          const row = sqlite.prepare(sql).get(...params);
          return row === undefined ? null : row;
        },
        async all() {
          return { results: sqlite.prepare(sql).all(...params) };
        },
        async run() {
          const info = sqlite.prepare(sql).run(...params);
          return { meta: { changes: Number(info.changes) } };
        },
      };
      return stmt;
    },
  };

  return { sqlite, DB };
}

const adminActor = { id: 'sb:admin-1', role: 'admin' };

test('1-4. Création particulier, professionnel, QR permanent unique et consultation dossier', async () => {
  const { sqlite, DB } = createDbFixture();

  // 1. Création particulier sans carte professionnelle (profiles reste vide)
  const ind = await service.createClientDossier(
    DB,
    {
      clientType: 'individual',
      fullName: 'Amine El Fassi',
      phone: '+212611223344',
      accountEmail: 'amine@exemple.ma',
      city: 'Oujda',
    },
    adminActor,
  );
  assert.equal(ind.client.client_type, 'individual');
  assert.equal(ind.client.owner, null);
  assert.ok(qrLib.isValidQrTokenFormat(ind.qr.token));
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM profiles').get().n, 0);

  // Anti-doublon particulier (même e-mail refusé avec 409)
  await assert.rejects(
    () =>
      service.createClientDossier(
        DB,
        {
          clientType: 'individual',
          fullName: 'Amine Doublon',
          accountEmail: 'AMINE@exemple.ma',
        },
        adminActor,
      ),
    (err) => err.status === 409,
  );

  // 2. Création professionnel
  const pro = await service.createClientDossier(
    DB,
    {
      clientType: 'professional',
      fullName: 'Société Atlas Distribution',
      companyName: 'Atlas SARL',
      phone: '+212522001122',
      accountEmail: 'contact@atlas.ma',
      city: 'Casablanca',
    },
    adminActor,
  );
  assert.equal(pro.client.client_type, 'professional');
  assert.notEqual(pro.qr.token, ind.qr.token);

  // 3. QR permanent : ensureClientQr retourne toujours le même jeton tant qu'il est actif
  const sameQr = await service.ensureClientQr(DB, ind.client.id, adminActor);
  assert.equal(sameQr.token, ind.qr.token);

  // Le QR contient uniquement un chemin opaque, sans aucune donnée de facturation
  const qrUrl = qrLib.referencesQrUrl('https://soralink.link', ind.qr.token);
  assert.equal(qrUrl, `https://soralink.link/r/${ind.qr.token}`);
  assert(!qrUrl.includes('Amine'));

  // 4. Consultation du dossier
  const detail = await service.getClientDossierDetail(DB, ind.client.id);
  assert.equal(detail.client.full_name, 'Amine El Fassi');
  assert.equal(detail.qr.token, ind.qr.token);
  assert.ok(detail.history.length >= 2);
});

test('5-9. Catégories, fournisseurs, champs dynamiques, saisie manuelle et multi-contrats', async () => {
  const { DB } = createDbFixture();
  const { client } = await service.createClientDossier(
    DB,
    { clientType: 'individual', fullName: 'Nadia Benali', accountEmail: 'nadia@exemple.ma' },
    adminActor,
  );

  // 6. Création d'une catégorie personnalisée + sous-catégorie
  const customCat = await service.upsertCategory(DB, {
    nameFr: 'Syndic Copropriété',
    nameAr: 'السانديك',
    isActive: true,
  });
  assert.equal(customCat.name_fr, 'Syndic Copropriété');
  const subCat = await service.upsertCategory(DB, {
    parentId: customCat.id,
    nameFr: 'Immeuble Résidentiel',
    isActive: true,
  });
  assert.equal(subCat.parent_id, customCat.id);

  // 7. Création d'un fournisseur
  const prov = await service.upsertProvider(DB, {
    categoryId: 'cat-electricite',
    name: 'ONEE Branche Électricité',
    countryCode: 'MA',
  });
  assert.equal(prov.name, 'ONEE Branche Électricité');

  // 8. Création de champs personnalisés
  const fieldDef = await service.upsertFieldDefinition(DB, {
    scopeType: 'category',
    scopeId: customCat.id,
    fieldKey: 'numero_appartement',
    labelFr: 'Numéro d’appartement',
    labelAr: 'رقم الشقة',
    fieldType: 'identifier',
    isRequired: true,
  });
  assert.equal(fieldDef.field_key, 'numero_appartement');

  // 5 & 9. Ajout manuel de plusieurs contrats dans une même catégorie (2 compteurs d'électricité + 1 sans fournisseur)
  const c1 = await service.upsertContract(
    DB,
    {
      clientId: client.id,
      categoryId: 'cat-electricite',
      providerId: prov.id,
      contractName: 'Maison principale',
      fields: { reference_client: 'EL-1001', numero_compteur: 'CPT-A1' },
      source: 'manual',
    },
    adminActor,
  );
  const c2 = await service.upsertContract(
    DB,
    {
      clientId: client.id,
      categoryId: 'cat-electricite',
      providerId: null,
      providerLabel: '',
      contractName: 'Garage secondaire (sans fournisseur)',
      fields: { reference_client: 'EL-1002', numero_compteur: 'CPT-B2' },
      source: 'manual',
    },
    adminActor,
  );
  assert.notEqual(c1.id, c2.id);
  assert.equal(c2.provider_label, '');

  const detail = await service.getClientDossierDetail(DB, client.id);
  assert.equal(detail.contracts.length, 2);
});

test('10-14. Import JSON Gemini valide, rejet JSON invalide, correction avant import, doublons et export JSON', async () => {
  const { DB } = createDbFixture();
  const { client } = await service.createClientDossier(
    DB,
    { clientType: 'professional', fullName: 'Café Atlas', accountEmail: 'cafe@atlas.ma' },
    adminActor,
  );

  // 11. Rejet JSON invalide (mauvais format / mauvaise version / tableau vide)
  assert.equal(
    schema.referencesJsonImportSchema.safeParse({ format: 'autre', version: '1.0', records: [] })
      .success,
    false,
  );
  assert.equal(
    schema.referencesJsonImportSchema.safeParse({
      format: 'soralink_references',
      version: '2.0',
      records: [{ category: 'Eau', contract_name: 'Test', fields: { a: '1' } }],
    }).success,
    false,
  );
  await assert.rejects(
    () =>
      service.previewJsonImport(DB, client.id, {
        format: 'soralink_references',
        version: '1.0',
        records: [],
      }),
    (err) => err.status === 400,
  );

  // 10 & 12. Prévisualisation JSON Gemini avec valeur incertaine, catégorie inconnue, fournisseur inconnu
  const rawImport = {
    format: 'soralink_references',
    version: '1.0',
    records: [
      {
        category: 'Électricité',
        provider: 'Lydec',
        contract_name: 'Compteur Café RDC',
        fields: {
          reference_client: 'LY-998877',
          numero_compteur: '?',
        },
        field_labels: {
          reference_client: 'Référence client',
          numero_compteur: 'Numéro de compteur',
        },
        uncertain_fields: ['numero_compteur'],
        source: 'gemini_invoice',
        validation_status: 'to_review',
      },
      {
        category: 'Alarme & Télésurveillance',
        provider: 'Securitas Maroc',
        contract_name: 'Abonnement boutique',
        fields: {
          numero_contrat: 'SEC-4455',
        },
        source: 'gemini_invoice',
        validation_status: 'to_review',
      },
    ],
  };

  const preview = await service.previewJsonImport(DB, client.id, rawImport);
  assert.equal(preview.totalRecords, 2);
  assert.equal(preview.uncertainCount, 1);
  assert.ok(preview.newCategories.includes('Alarme & Télésurveillance'));
  assert.ok(preview.newProviders.some((p) => p.name === 'Lydec'));

  // Correction avant confirmation (admin corrige le compteur '?' -> 'CPT-7744' et passe en verified)
  const correctedRecords = preview.items.map((item, idx) =>
    idx === 0
      ? {
          ...item.record,
          fields: { ...item.record.fields, numero_compteur: 'CPT-7744' },
          uncertain_fields: [],
          validation_status: 'verified',
        }
      : item.record,
  );

  const commit1 = await service.commitJsonImport(
    DB,
    {
      clientId: client.id,
      createUnknownCategories: true,
      createUnknownProviders: true,
      createUnknownFields: true,
      skipDuplicates: true,
      clientEditable: false,
      records: correctedRecords,
    },
    adminActor,
  );
  assert.equal(commit1.createdCount, 2);
  assert.equal(commit1.skippedDuplicates, 0);
  assert.ok(commit1.createdCategories.includes('Alarme & Télésurveillance'));

  // 13. Détection de doublons sur un ré-import identique
  const dupPreview = await service.previewJsonImport(DB, client.id, {
    format: 'soralink_references',
    version: '1.0',
    records: correctedRecords,
  });
  assert.equal(dupPreview.duplicatesCount, 2);

  const commitDup = await service.commitJsonImport(
    DB,
    {
      clientId: client.id,
      createUnknownCategories: true,
      createUnknownProviders: true,
      createUnknownFields: true,
      skipDuplicates: true,
      clientEditable: false,
      records: correctedRecords,
    },
    adminActor,
  );
  assert.equal(commitDup.createdCount, 0);
  assert.equal(commitDup.skippedDuplicates, 2);

  // 14. Export JSON conforme au format soralink_references v1.0 et ré-importable
  const exported = await service.exportClientReferencesJson(DB, client.id);
  assert.equal(exported.format, 'soralink_references');
  assert.equal(exported.version, '1.0');
  assert.equal(exported.records.length, 2);
  assert.equal(schema.referencesJsonImportSchema.safeParse(exported).success, true);
});

test('15-20. Copie rapide, archivage, reconnexion, permissions, séparation QR et non-régression', async () => {
  const { DB } = createDbFixture();
  const { client, qr } = await service.createClientDossier(
    DB,
    {
      clientType: 'individual',
      fullName: 'Salma Berrada',
      accountEmail: 'salma@exemple.ma',
      city: 'Rabat',
    },
    adminActor,
  );

  // Contrat en lecture seule pour le client (clientEditable: false) + un contrat modifiable (clientEditable: true)
  const locked = await service.upsertContract(
    DB,
    {
      clientId: client.id,
      categoryId: 'cat-eau',
      contractName: 'Appartement Agdal',
      fields: { reference_client: 'EAU-555' },
      clientEditable: false,
    },
    adminActor,
  );
  const editable = await service.upsertContract(
    DB,
    {
      clientId: client.id,
      categoryId: 'cat-internet',
      contractName: 'Fibre Maison',
      fields: { numero_ligne: '0537001122' },
      clientEditable: true,
    },
    adminActor,
  );

  // 17. Persistance après reconnexion : association automatique de l'owner vérifié Supabase à la connexion
  const resolved1 = await service.resolveClientForUser(DB, {
    userId: 'sb:user-salma',
    email: 'salma@exemple.ma',
  });
  assert.equal(resolved1.id, client.id);
  assert.equal(resolved1.owner, 'sb:user-salma');

  const resolved2 = await service.resolveClientForUser(DB, {
    userId: 'sb:user-salma',
    email: 'salma@exemple.ma',
  });
  assert.equal(resolved2.id, client.id);

  // 18. Respect des droits d'accès
  const salmaActor = { id: 'sb:user-salma', role: 'client' };
  const otherActor = { id: 'sb:autre', role: 'client' };
  assert.equal(service.referencesPermission(salmaActor, 'read', locked, resolved2), true);
  assert.equal(service.referencesPermission(salmaActor, 'write', locked, resolved2), false);
  assert.equal(service.referencesPermission(salmaActor, 'write', editable, resolved2), true);
  assert.equal(service.referencesPermission(otherActor, 'read', locked, { id: 'autre-id' }), false);

  await assert.rejects(
    () =>
      service.upsertContract(
        DB,
        {
          id: locked.id,
          clientId: client.id,
          contractName: 'Hack',
          fields: { reference_client: '999' },
        },
        salmaActor,
      ),
    (err) => err.status === 403,
  );

  // 16. Modification autorisée + archivage + restauration
  const updatedEditable = await service.upsertContract(
    DB,
    {
      id: editable.id,
      clientId: client.id,
      contractName: 'Fibre Maison Principale',
      fields: { numero_ligne: '0537998877' },
    },
    salmaActor,
  );
  assert.equal(updatedEditable.contract_name, 'Fibre Maison Principale');

  const archived = await service.archiveOrDeleteContract(
    DB,
    editable.id,
    'archive',
    salmaActor,
    client.id,
  );
  assert.equal(archived.status, 'archived');

  // 15 & 19. Lecture directe QR (/r/<token>) en lecture seule + boutons de copie rapide + révocation QR
  const qrPayload = await service.readReferencesByQrToken(DB, qr.token);
  assert.ok(qrPayload);
  assert.equal(qrPayload.client.fullName, 'Salma Berrada');
  assert.equal(qrPayload.contracts.length, 1); // seul le contrat actif apparaît

  const html = renderToStaticMarkup(
    React.createElement(ReadOnlyView, {
      found: true,
      client: qrPayload.client,
      contracts: qrPayload.contracts,
      fieldDefinitions: qrPayload.fieldDefinitions,
      categories: qrPayload.categories,
      initialArabic: false,
    }),
  );
  assert.match(html, /EAU-555/);
  assert.match(html, /Tout copier/);
  assert.doesNotMatch(html, /Modifier|Supprimer|Archiver/);

  // Séparation route publique carte vs route privée Mes Références
  assert.equal(publicAddress.publicNameError('references'), 'reserved');
  assert.notEqual(publicAddress.publicNameError('r'), null);
  assert.notEqual(
    qrLib.referencesQrPath(qr.token),
    publicAddress.publicCardPath(client.id, 'salma'),
  );

  // Révocation du QR -> ancien jeton rejeté immédiatement
  const newQr = await service.revokeClientQr(DB, client.id, adminActor, 'Carte perdue', true);
  assert.notEqual(newQr.token, qr.token);
  assert.equal(await service.readReferencesByQrToken(DB, qr.token), null);
  assert.ok(await service.readReferencesByQrToken(DB, newQr.token));
});
