const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { DatabaseSync } = require('node:sqlite');
const { load } = require('./ts-loader.cjs');

const service = load(path.resolve('app/lib/references-service.ts'));
const catalogImport = load(path.resolve('app/lib/references-catalog-import.ts'));
const types = load(path.resolve('app/lib/references-types.ts'));

function createCatalogDbFixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON;');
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

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildMinimalZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const raw = Buffer.from(entry.content, 'utf8');
    const compressed = zlib.deflateRawSync(raw);
    const crc = crc32(raw);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, compressed);
    centralParts.push(central);
    offset += local.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

const adminActor = { id: 'sb:admin-1', role: 'admin' };

test('1. Migration 0022 ne pré-remplit aucun fournisseur fictif et initialise les catégories ouvertes', async () => {
  const { DB } = createCatalogDbFixture();
  const taxonomy = await service.getTaxonomy(DB, true);

  assert.equal(taxonomy.providers.length, 0);
  assert.ok(taxonomy.categories.length >= 12);
  assert.ok(taxonomy.categories.some((c) => c.name_fr.includes('Services automobiles')));
  assert.ok(taxonomy.categories.some((c) => c.name_fr.includes('Télécommunications')));
});

test('2. Parsing CSV (; et BOM) et modèle de champs catalogue', async () => {
  const csv = `\uFEFFcode;nom;categorie;sous_categorie;type_service;champs\nEXP-1;Fournisseur Test A;Eau;Distribution;Facture eau;reference_client:Référence client:identifier|numero_compteur:Compteur:number\n`;
  const parsed = await catalogImport.parseProviderCatalogFile({
    filename: 'export-test.csv',
    text: csv,
  });

  assert.equal(parsed.fileFormat, 'csv');
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].external_code, 'EXP-1');
  assert.equal(parsed.entries[0].name, 'Fournisseur Test A');
  assert.equal(parsed.entries[0].fields_template.length, 2);
  assert.equal(parsed.entries[0].fields_template[0].field_key, 'reference_client');
});

test('3. Parsing natif Excel (.xlsx) avec sharedStrings et inline', async () => {
  const sharedStringsXml = `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="5" uniqueCount="5">
  <si><t>code</t></si>
  <si><t>nom</t></si>
  <si><t>categorie</t></si>
  <si><t>Organisme Excel Test</t></si>
  <si><t>Administrations publiques</t></si>
</sst>`;
  const sheetXml = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1">
      <c r="A1" t="s"><v>0</v></c>
      <c r="B1" t="s"><v>1</v></c>
      <c r="C1" t="s"><v>2</v></c>
    </row>
    <row r="2">
      <c r="A2" t="inlineStr"><is><t>XLS-99</t></is></c>
      <c r="B2" t="s"><v>3</v></c>
      <c r="C2" t="s"><v>4</v></c>
    </row>
  </sheetData>
</worksheet>`;

  const xlsxBuf = buildMinimalZip([
    { name: 'xl/sharedStrings.xml', content: sharedStringsXml },
    { name: 'xl/worksheets/sheet1.xml', content: sheetXml },
  ]);

  const parsed = await catalogImport.parseProviderCatalogFile({
    filename: 'export-test.xlsx',
    buffer: xlsxBuf.buffer.slice(xlsxBuf.byteOffset, xlsxBuf.byteOffset + xlsxBuf.byteLength),
  });

  assert.equal(parsed.fileFormat, 'xlsx');
  assert.equal(parsed.entries.length, 1);
  assert.equal(parsed.entries[0].external_code, 'XLS-99');
  assert.equal(parsed.entries[0].name, 'Organisme Excel Test');
  assert.equal(parsed.entries[0].category, 'Administrations publiques');
});

test('4. Import catalogue sans perte d historique client lors des mises a jour ni doublons', async () => {
  const { DB } = createCatalogDbFixture();
  const clientRes = await service.createClientDossier(
    DB,
    { clientType: 'individual', fullName: 'Karim Test', phone: '0600000001', city: 'Rabat' },
    adminActor,
  );

  // Premier import JSON officiel simulé (données fictives de test uniquement)
  const firstReport = await service.commitCatalogImport(
    DB,
    {
      source: 'riad_m2t',
      filename: 'test-v1.json',
      fileFormat: 'json',
      createUnknownCategories: true,
      updateExisting: true,
      markMissingInactive: false,
      entries: [
        {
          external_code: 'CODE-101',
          name: 'Organisme Factice 101',
          category: 'Eau',
          service_type: 'Facture mensuelle',
          fields_template: [
            { field_key: 'num_police', label_fr: 'Numéro de police', field_type: 'identifier' },
          ],
        },
        {
          external_code: 'CODE-101',
          name: 'Organisme Factice 101 Doublon',
          category: 'Eau',
          fields_template: [],
        },
      ],
    },
    adminActor,
  );

  assert.equal(firstReport.createdCount, 1);
  assert.equal(firstReport.skippedCount, 1);

  const taxAfterFirst = await service.getTaxonomy(DB, true);
  const prov = taxAfterFirst.providers[0];
  assert.equal(prov.catalog_source, 'riad_m2t');
  assert.equal(types.parseFieldsTemplate(prov.fields_template_json).length, 1);

  // Associer un contrat client à ce fournisseur + marquer favori
  await service.toggleProviderFavorite(DB, prov.id, true);
  const contract = await service.upsertContract(
    DB,
    {
      clientId: clientRes.client.id,
      categoryId: prov.category_id,
      categoryLabel: 'Eau',
      providerId: prov.id,
      providerLabel: prov.name,
      contractName: 'Domicile',
      fields: { num_police: '778899' },
      source: 'manual',
    },
    adminActor,
  );

  // Deuxième import (mise à jour + désactivation d'un autre)
  const secondReport = await service.commitCatalogImport(
    DB,
    {
      source: 'riad_m2t',
      filename: 'test-v2.json',
      fileFormat: 'json',
      createUnknownCategories: true,
      updateExisting: true,
      markMissingInactive: false,
      entries: [
        {
          external_code: 'CODE-101',
          name: 'Organisme Factice 101 MAJ',
          category: 'Eau',
          service_type: 'Eau potable',
          fields_template: [
            { field_key: 'num_police', label_fr: 'Numéro de police', field_type: 'identifier' },
            { field_key: 'tournee', label_fr: 'Tournée', field_type: 'text' },
          ],
        },
      ],
    },
    adminActor,
  );

  assert.equal(secondReport.updatedCount, 1);
  const detail = await service.getClientDossierDetail(DB, clientRes.client.id);
  assert.equal(detail.contracts.length, 1);
  assert.equal(detail.contracts[0].id, contract.id);

  const taxAfterSecond = await service.getTaxonomy(DB, true);
  const updatedProv = taxAfterSecond.providers.find((p) => p.id === prov.id);
  assert.equal(updatedProv.name, 'Organisme Factice 101 MAJ');
  assert.equal(updatedProv.is_favorite, 1);
  assert.ok(updatedProv.usage_count >= 1);
  assert.ok(updatedProv.last_used_at);
  assert.equal(types.parseFieldsTemplate(updatedProv.fields_template_json).length, 2);

  // Suggestions Gemini sur nom approximatif
  const geminiPreview = await service.previewJsonImport(DB, clientRes.client.id, {
    format: 'soralink_references',
    version: '1.0',
    records: [
      {
        category: 'Eau',
        provider: 'Factice 101',
        contract_name: 'Annexe',
        fields: { num_police: '112233' },
      },
    ],
  });

  assert.equal(geminiPreview.items[0].willCreateProvider, true);
  assert.ok(geminiPreview.items[0].providerSuggestions.some((s) => s.id === prov.id));
});

test('5. Validation complète du répertoire Maroc (JSON et CSV générés depuis recherche web)', async () => {
  const { DB } = createCatalogDbFixture();
  const jsonText = fs.readFileSync(path.resolve('docs/catalogue-maroc-web.json'), 'utf8');
  const csvText = fs.readFileSync(path.resolve('docs/catalogue-maroc-web.csv'), 'utf8');

  const parsedJson = await catalogImport.parseProviderCatalogFile({
    filename: 'catalogue-maroc-web.json',
    text: jsonText,
  });
  const parsedCsv = await catalogImport.parseProviderCatalogFile({
    filename: 'catalogue-maroc-web.csv',
    text: csvText,
  });

  assert.equal(parsedJson.suggestedSource, 'custom');
  assert.equal(parsedJson.entries.length, parsedCsv.entries.length);
  assert.ok(parsedJson.entries.length >= 60);

  const preview = await service.previewCatalogImport(DB, { entries: parsedJson.entries });
  assert.equal(preview.duplicatesInFileCount, 0);
  assert.equal(preview.newCategories.length, 0);

  const report = await service.commitCatalogImport(
    DB,
    {
      source: 'custom',
      filename: 'catalogue-maroc-web.json',
      fileFormat: 'json',
      createUnknownCategories: true,
      updateExisting: true,
      markMissingInactive: false,
      entries: parsedJson.entries,
    },
    adminActor,
  );

  assert.equal(report.createdCount, parsedJson.entries.length);
  const tax = await service.getTaxonomy(DB, true);
  assert.equal(tax.providers.length, parsedJson.entries.length);
  assert.ok(tax.providers.every((p) => p.catalog_source === 'custom'));
});
