import {
  REF_CATALOG_SOURCES,
  REF_FIELD_TYPES,
  isSafeLogoUrl,
  normalizeFieldKey,
  parseFieldsTemplate,
  type CatalogImportEntry,
  type ProviderFieldTemplate,
  type RefCatalogSource,
  type RefFieldType,
} from './references-types';

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function normalizeHeader(value: string): string {
  return String(value || '')
    .replace(/^\uFEFF/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const HEADER_ALIASES: Record<string, string> = {
  name: 'name',
  nom: 'name',
  nom_officiel: 'name',
  fournisseur: 'name',
  organisme: 'name',
  provider: 'name',
  libelle: 'name',
  category: 'category',
  categorie: 'category',
  famille: 'category',
  subcategory: 'subcategory',
  sous_categorie: 'subcategory',
  service_type: 'service_type',
  type_service: 'service_type',
  type_de_service: 'service_type',
  service: 'service_type',
  type: 'service_type',
  external_code: 'external_code',
  code: 'external_code',
  code_riad: 'external_code',
  id_riad: 'external_code',
  code_fournisseur: 'external_code',
  fields: 'fields',
  champs: 'fields',
  champs_reference: 'fields',
  modele_champs: 'fields',
  fields_template: 'fields',
  references: 'fields',
  logo: 'logo_url',
  logo_url: 'logo_url',
  icone: 'logo_url',
  website: 'website',
  site: 'website',
  site_web: 'website',
  url: 'website',
  is_active: 'is_active',
  actif: 'is_active',
  active: 'is_active',
  statut: 'is_active',
  status: 'is_active',
  verified_at: 'verified_at',
  date_verification: 'verified_at',
  verifie_le: 'verified_at',
};

function parseBooleanValue(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  const s = String(val ?? '')
    .trim()
    .toLowerCase();
  if (!s) return true;
  if (['0', 'false', 'non', 'no', 'inactif', 'inactive', 'désactivé', 'desactive'].includes(s)) {
    return false;
  }
  return true;
}

function parseFieldsColumn(raw: unknown): ProviderFieldTemplate[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return parseFieldsTemplate(raw);
  const s = String(raw).trim();
  if (!s) return [];
  if (s.startsWith('[')) return parseFieldsTemplate(s);

  const validTypes = new Set<string>(REF_FIELD_TYPES);
  const parts = s
    .split(/[|;\n,]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: ProviderFieldTemplate[] = [];
  for (const part of parts) {
    // Format optionnel : "Libellé:type" ou "Libellé"
    const [rawLabel, rawType] = part.split(':').map((x) => x.trim());
    if (!rawLabel) continue;
    const key = normalizeFieldKey(rawLabel);
    const type = rawType && validTypes.has(rawType) ? (rawType as RefFieldType) : 'reference';
    out.push({
      field_key: key,
      label_fr: rawLabel,
      label_ar: '',
      field_type: type,
      is_required: false,
    });
  }
  return out;
}

function normalizeRowObject(rawObj: Record<string, unknown>): CatalogImportEntry | null {
  const mapped: Record<string, unknown> = {};
  for (const [rawKey, val] of Object.entries(rawObj)) {
    const canon = HEADER_ALIASES[normalizeHeader(rawKey)] || normalizeHeader(rawKey);
    if (mapped[canon] === undefined || mapped[canon] === '') {
      mapped[canon] = val;
    }
  }
  const name = String(mapped.name || '').trim();
  if (!name) return null;
  return {
    external_code: String(mapped.external_code || '').trim(),
    name,
    category: String(mapped.category || '').trim(),
    subcategory: String(mapped.subcategory || '').trim(),
    service_type: String(mapped.service_type || '').trim(),
    logo_url: isSafeLogoUrl(mapped.logo_url),
    website: String(mapped.website || '').trim(),
    is_active: parseBooleanValue(mapped.is_active),
    verified_at: String(mapped.verified_at || '').trim() || undefined,
    fields_template: parseFieldsColumn(mapped.fields),
  };
}

export function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] || '';
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delimiter =
    tabCount > semiCount && tabCount > commaCount ? '\t' : semiCount >= commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((v) => v.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((v) => v.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== '')) rows.push(row);
  return rows;
}

export function rowsToCatalogEntries(rows: string[][]): CatalogImportEntry[] {
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const out: CatalogImportEntry[] = [];
  for (let r = 1; r < rows.length; r++) {
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      if (headers[c]) obj[headers[c]] = rows[r][c] ?? '';
    }
    const entry = normalizeRowObject(obj);
    if (entry) out.push(entry);
  }
  return out;
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  await writer.write(new Uint8Array(compressed));
  await writer.close();
  const chunks: Uint8Array[] = [];
  const reader = ds.readable.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

async function unzipXmlFiles(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Rechercher End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) throw new Error('Fichier Excel (.xlsx) invalide.');
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  const files = new Map<string, string>();
  const decoder = new TextDecoder('utf-8');
  let ptr = cdOffset;
  const cdEnd = cdOffset + cdSize;
  while (ptr + 46 <= cdEnd && view.getUint32(ptr, true) === 0x02014b50) {
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localOffset = view.getUint32(ptr + 42, true);
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (!/^xl\/(sharedStrings\.xml|worksheets\/sheet1\.xml)$/i.test(name)) continue;
    if (view.getUint32(localOffset, true) !== 0x04034b50) continue;
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const slice = bytes.subarray(dataStart, dataStart + compSize);
    const raw = method === 0 ? slice : method === 8 ? await inflateRaw(slice) : null;
    if (raw) files.set(name.toLowerCase(), decoder.decode(raw));
  }
  return files;
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

export async function parseXlsxRows(buffer: ArrayBuffer): Promise<string[][]> {
  const xmlFiles = await unzipXmlFiles(buffer);
  const sharedStringsXml = xmlFiles.get('xl/sharedstrings.xml') || '';
  const sheetXml = xmlFiles.get('xl/worksheets/sheet1.xml') || '';
  if (!sheetXml) throw new Error('Aucune feuille trouvée dans le fichier Excel.');

  const sharedStrings: string[] = [];
  for (const siMatch of sharedStringsXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    const parts = Array.from(siMatch[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)).map((m) =>
      decodeXmlEntities(m[1]),
    );
    sharedStrings.push(parts.join(''));
  }

  const rows: string[][] = [];
  for (const rowMatch of sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const rowCells: string[] = [];
    for (const cMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cMatch[1];
      const inner = cMatch[2];
      const refMatch = /\br="([A-Z]+\d+)"/i.exec(attrs);
      const typeMatch = /\bt="([^"]+)"/i.exec(attrs);
      const colIdx = refMatch ? colRefToIndex(refMatch[1]) : rowCells.length;
      const cellType = typeMatch?.[1] || '';

      let value = '';
      if (cellType === 'inlineStr') {
        value = Array.from(inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g))
          .map((m) => decodeXmlEntities(m[1]))
          .join('');
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
        const rawVal = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          value = sharedStrings[Number(rawVal)] ?? '';
        } else {
          value = rawVal;
        }
      }
      rowCells[colIdx] = value;
    }
    if (rowCells.some((v) => String(v || '').trim() !== '')) {
      rows.push(rowCells.map((v) => v ?? ''));
    }
  }
  return rows;
}

export async function parseProviderCatalogFile(input: {
  filename: string;
  text?: string;
  buffer?: ArrayBuffer;
}): Promise<{
  fileFormat: 'xlsx' | 'csv' | 'json';
  entries: CatalogImportEntry[];
  suggestedSource?: RefCatalogSource;
}> {
  const lower = input.filename.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    if (!input.buffer) throw new Error('Contenu binaire Excel requis.');
    const rows = await parseXlsxRows(input.buffer);
    const entries = rowsToCatalogEntries(rows);
    if (!entries.length) throw new Error('Aucun fournisseur valide trouvé dans ce fichier Excel.');
    return { fileFormat: 'xlsx', entries };
  }

  const text = input.text ?? (input.buffer ? new TextDecoder('utf-8').decode(input.buffer) : '');
  if (!text.trim()) throw new Error('Le fichier est vide.');

  if (lower.endsWith('.json') || text.trim().startsWith('{') || text.trim().startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error('JSON invalide.');
    }
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as any).providers)
        ? (parsed as any).providers
        : null;
    if (!list) {
      throw new Error(
        'Structure JSON catalogue invalide : tableau ou propriété "providers" attendue.',
      );
    }
    const rawSource =
      parsed && typeof parsed === 'object' && typeof (parsed as any).source === 'string'
        ? (parsed as any).source.trim()
        : '';
    const suggestedSource = (REF_CATALOG_SOURCES as readonly string[]).includes(rawSource)
      ? (rawSource as RefCatalogSource)
      : undefined;
    const entries = list
      .map((item: unknown) =>
        item && typeof item === 'object' && !Array.isArray(item)
          ? normalizeRowObject(item as Record<string, unknown>)
          : null,
      )
      .filter((x: CatalogImportEntry | null): x is CatalogImportEntry => !!x);
    if (!entries.length) throw new Error('Aucun fournisseur valide trouvé dans ce JSON.');
    return { fileFormat: 'json', entries, suggestedSource };
  }

  const rows = parseCsvRows(text);
  const entries = rowsToCatalogEntries(rows);
  if (!entries.length) throw new Error('Aucun fournisseur valide trouvé dans ce fichier CSV.');
  return { fileFormat: 'csv', entries };
}

export function buildEmptyCatalogCsvTemplate(): string {
  return [
    'code_riad;nom_officiel;categorie;sous_categorie;type_service;champs;logo_url;site_web;actif;date_verification',
    'EXP-001;Nom exact du fournisseur RIAD;Électricité;Distribution;Paiement de facture;Référence client:reference|Numéro de contrat:identifier|Numéro de compteur:identifier;;https://...;1;2026-12-17',
  ].join('\n');
}

export function buildEmptyCatalogJsonTemplate() {
  return {
    format: 'soralink_provider_catalog',
    version: '1.0',
    source: 'riad_m2t',
    verified_at: new Date().toISOString().slice(0, 10),
    providers: [
      {
        external_code: 'EXP-001',
        name: 'Nom officiel issu de RIAD M2T',
        category: 'Électricité',
        subcategory: 'Distribution',
        service_type: 'Paiement de facture',
        logo_url: '',
        website: '',
        is_active: true,
        fields_template: [
          {
            field_key: 'reference_client',
            label_fr: 'Référence client',
            label_ar: 'مرجع الزبون',
            field_type: 'reference',
            is_required: true,
          },
          {
            field_key: 'numero_compteur',
            label_fr: 'Numéro de compteur',
            label_ar: 'رقم العداد',
            field_type: 'identifier',
            is_required: false,
          },
        ],
      },
    ],
  };
}
