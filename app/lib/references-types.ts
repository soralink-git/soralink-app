export const REF_FIELD_TYPES = [
  'text',
  'number',
  'date',
  'phone',
  'identifier',
  'reference',
  'address',
  'email',
  'url',
  'note',
] as const;

export type RefFieldType = (typeof REF_FIELD_TYPES)[number];

export const REF_FIELD_TYPE_LABELS: Record<RefFieldType, [string, string]> = {
  text: ['Texte', 'نص'],
  number: ['Nombre', 'رقم'],
  date: ['Date', 'تاريخ'],
  phone: ['Téléphone', 'هاتف'],
  identifier: ['Identifiant', 'معرّف'],
  reference: ['Référence', 'مرجع'],
  address: ['Adresse', 'عنوان'],
  email: ['E-mail', 'بريد إلكتروني'],
  url: ['Lien web', 'رابط'],
  note: ['Note', 'ملاحظة'],
};

export const REF_CLIENT_TYPES = ['individual', 'professional'] as const;
export type RefClientType = (typeof REF_CLIENT_TYPES)[number];

export const REF_CONTRACT_SOURCES = ['manual', 'gemini_invoice', 'json_import'] as const;
export type RefContractSource = (typeof REF_CONTRACT_SOURCES)[number];

export const REF_VALIDATION_STATUSES = ['verified', 'to_review'] as const;
export type RefValidationStatus = (typeof REF_VALIDATION_STATUSES)[number];

export interface RefClient {
  id: string;
  owner: string | null;
  account_email: string;
  client_type: RefClientType;
  full_name: string;
  company_name: string;
  phone: string;
  city: string;
  notes: string;
  status: 'active' | 'archived';
  created_by: string;
  created: string;
  updated: string;
}

export interface RefQrToken {
  id: string;
  client_id: string;
  token: string;
  status: 'active' | 'revoked';
  revoked_reason: string;
  revoked_at: string | null;
  created_at: string;
  last_used_at: string | null;
}

export interface RefCategory {
  id: string;
  parent_id: string | null;
  slug: string;
  name_fr: string;
  name_ar: string;
  icon: string;
  sort_order: number;
  is_active: number;
  created: string;
  updated: string;
}

export const REF_CATALOG_SOURCES = ['riad_m2t', 'manual', 'custom', 'json_import'] as const;
export type RefCatalogSource = (typeof REF_CATALOG_SOURCES)[number];

export const REF_CATALOG_SOURCE_LABELS: Record<RefCatalogSource, [string, string]> = {
  riad_m2t: ['RIAD M2T (officiel)', 'RIAD M2T (رسمي)'],
  manual: ['Saisie manuelle', 'إدخال يدوي'],
  custom: ['Hors RIAD / Personnalisé', 'مخصص / خارج RIAD'],
  json_import: ['Import JSON', 'استيراد JSON'],
};

export interface ProviderFieldTemplate {
  field_key: string;
  label_fr: string;
  label_ar?: string;
  field_type: RefFieldType;
  is_required?: boolean;
}

export interface RefProvider {
  id: string;
  category_id: string | null;
  slug: string;
  name: string;
  subcategory: string;
  service_type: string;
  logo_url: string;
  fields_template_json: string;
  catalog_source: RefCatalogSource;
  verified_at: string | null;
  is_favorite: number;
  last_used_at: string | null;
  usage_count: number;
  external_code: string;
  country_code: string;
  website: string;
  is_active: number;
  created: string;
  updated: string;
}

export interface RefCatalogImportRecord {
  id: string;
  source: RefCatalogSource;
  filename: string;
  file_format: 'xlsx' | 'csv' | 'json';
  total_rows: number;
  created_count: number;
  updated_count: number;
  skipped_count: number;
  actor_id: string;
  created: string;
}

export interface CatalogImportEntry {
  external_code?: string;
  name: string;
  category?: string;
  subcategory?: string;
  service_type?: string;
  logo_url?: string;
  website?: string;
  is_active?: boolean;
  verified_at?: string;
  fields_template: ProviderFieldTemplate[];
}

export interface CatalogImportPreviewItem {
  index: number;
  entry: CatalogImportEntry;
  status: 'new' | 'update' | 'duplicate_in_file';
  matchedProviderId: string | null;
  matchedProviderName: string | null;
  matchedCategoryId: string | null;
  willCreateCategory: boolean;
  duplicateOfIndex: number | null;
}

export interface CatalogImportPreviewReport {
  totalRows: number;
  newCount: number;
  updateCount: number;
  duplicatesInFileCount: number;
  newCategories: string[];
  items: CatalogImportPreviewItem[];
}

export interface RefContractType {
  id: string;
  category_id: string | null;
  slug: string;
  name_fr: string;
  name_ar: string;
  is_active: number;
  created: string;
}

export interface RefFieldDefinition {
  id: string;
  scope_type: 'global' | 'category' | 'provider' | 'contract_type';
  scope_id: string;
  field_key: string;
  label_fr: string;
  label_ar: string;
  field_type: RefFieldType;
  is_required: number;
  sort_order: number;
  is_active: number;
  created: string;
}

export interface RefContract {
  id: string;
  client_id: string;
  category_id: string | null;
  category_label: string;
  subcategory_label: string;
  provider_id: string | null;
  provider_label: string;
  contract_type_id: string | null;
  contract_type_label: string;
  contract_name: string;
  fields_json: string;
  field_labels_json: string;
  notes: string;
  source: RefContractSource;
  validation_status: RefValidationStatus;
  client_editable: number;
  status: 'active' | 'archived';
  fingerprint: string;
  created_by: string;
  created: string;
  updated: string;
}

export interface RefHistoryEntry {
  id: string;
  client_id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  actor_id: string;
  actor_role: string;
  summary: string;
  diff_json: string;
  created: string;
}

export interface SoraLinkReferenceRecord {
  category: string;
  subcategory?: string;
  provider?: string;
  contract_type?: string;
  contract_name: string;
  fields: Record<string, string>;
  field_labels?: Record<string, string>;
  missing_fields?: string[];
  uncertain_fields?: string[];
  notes?: string;
  source?: RefContractSource;
  validation_status?: RefValidationStatus;
}

export interface SoraLinkReferencesDocument {
  format: 'soralink_references';
  version: '1.0';
  exported_at?: string;
  client?: {
    full_name?: string;
    phone?: string;
    account_email?: string;
  };
  records: SoraLinkReferenceRecord[];
}

export interface ImportPreviewRecord {
  index: number;
  record: SoraLinkReferenceRecord;
  matchedCategoryId: string | null;
  matchedCategoryLabel: string;
  willCreateCategory: boolean;
  matchedProviderId: string | null;
  matchedProviderName: string;
  willCreateProvider: boolean;
  unknownFields: Array<{ key: string; label: string }>;
  providerSuggestions: Array<{ id: string; name: string; catalog_source: RefCatalogSource }>;
  missingFields: string[];
  uncertainFields: string[];
  duplicateContractId: string | null;
  duplicateContractName: string | null;
  duplicateInBatchIndex: number | null;
  fingerprint: string;
}

export interface ImportPreviewReport {
  format: 'soralink_references';
  version: '1.0';
  totalRecords: number;
  validRecords: number;
  duplicatesCount: number;
  missingCount: number;
  uncertainCount: number;
  newCategories: string[];
  newProviders: Array<{ name: string; category: string }>;
  newFields: Array<{ key: string; label: string }>;
  items: ImportPreviewRecord[];
}

export function normalizeSlug(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function normalizeFieldKey(value: string): string {
  const key = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return key || 'champ';
}

export function normalizePhoneValue(value: string): string {
  return String(value || '')
    .replace(/[^\d+]/g, '')
    .trim();
}

export function parseJsonRecord(raw: unknown): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k === 'string' && (typeof v === 'string' || typeof v === 'number')) {
        out[k] = String(v);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function computeContractFingerprint(input: {
  category: string;
  provider?: string;
  contractName: string;
  fields: Record<string, string>;
}): string {
  const cat = normalizeSlug(input.category);
  const prov = normalizeSlug(input.provider || '');
  const name = normalizeSlug(input.contractName);
  const sortedEntries = Object.entries(input.fields)
    .map(
      ([k, v]) =>
        [
          normalizeFieldKey(k),
          String(v || '')
            .trim()
            .toLowerCase(),
        ] as const,
    )
    .filter(([, v]) => v.length > 0)
    .sort(([a], [b]) => a.localeCompare(b));
  const fieldSignature = sortedEntries.map(([k, v]) => `${k}=${v}`).join('|');
  return `${cat}::${prov}::${fieldSignature || name}`;
}

const UNCERTAIN_PATTERNS = [
  /^\?+$/,
  /\[?\?\]?/,
  /^inconnu$/i,
  /^illisible$/i,
  /^non\s*lisible$/i,
  /^a\s*verifier$/i,
  /^à\s*vérifier$/i,
  /^n\/?a$/i,
  /^null$/i,
  /^undefined$/i,
];

export function detectUncertainFields(
  fields: Record<string, string>,
  explicitUncertain: string[] = [],
): string[] {
  const flagged = new Set(explicitUncertain.map((k) => String(k).trim()).filter(Boolean));
  for (const [key, rawValue] of Object.entries(fields)) {
    const val = String(rawValue || '').trim();
    if (val && UNCERTAIN_PATTERNS.some((re) => re.test(val))) {
      flagged.add(key);
    }
  }
  return Array.from(flagged);
}

export function humanizeFieldKey(key: string): string {
  return String(key || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function parseFieldsTemplate(raw: unknown): ProviderFieldTemplate[] {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    const out: ProviderFieldTemplate[] = [];
    const validTypes = new Set<string>(REF_FIELD_TYPES);
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawKey = String(obj.field_key || obj.key || obj.label_fr || obj.label || '').trim();
      const labelFr = String(obj.label_fr || obj.label || humanizeFieldKey(rawKey)).trim();
      if (!rawKey && !labelFr) continue;
      const key = normalizeFieldKey(rawKey || labelFr);
      const rawType = String(obj.field_type || obj.type || 'text').trim();
      out.push({
        field_key: key,
        label_fr: labelFr || humanizeFieldKey(key),
        label_ar: obj.label_ar ? String(obj.label_ar).trim() : '',
        field_type: validTypes.has(rawType) ? (rawType as RefFieldType) : 'text',
        is_required: Boolean(obj.is_required ?? obj.required),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function isSafeLogoUrl(raw: unknown): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^\/api\/upload\?key=[a-f0-9-]{36}$/i.test(val) || val.startsWith('/assets/')) return val;
  try {
    const u = new URL(val);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
  } catch {}
  return '';
}
