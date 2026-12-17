import { z } from 'zod';
import {
  REF_CLIENT_TYPES,
  REF_CONTRACT_SOURCES,
  REF_FIELD_TYPES,
  REF_VALIDATION_STATUSES,
} from './references-types';

const shortText = (max: number) => z.string().trim().max(max);
const reqText = (max: number) =>
  shortText(max).refine((v) => v.length > 0, 'Renseignez les champs obligatoires.');

const optEmail = z
  .string()
  .trim()
  .max(254)
  .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Adresse e-mail invalide.')
  .default('');

const optId = z.string().trim().max(128).nullish();

const fieldsMapSchema = z
  .record(
    reqText(64),
    z.union([z.string(), z.number()]).transform((v) => String(v).trim().slice(0, 500)),
  )
  .refine((obj) => Object.keys(obj).length <= 60, 'Trop de champs dans un même contrat.');

const fieldLabelsMapSchema = z
  .record(reqText(64), shortText(120))
  .refine((obj) => Object.keys(obj).length <= 60, 'Trop de libellés de champs.');

export const referenceRecordSchema = z.object({
  category: reqText(120),
  subcategory: shortText(120).optional().default(''),
  provider: shortText(160).optional().default(''),
  contract_type: shortText(120).optional().default(''),
  contract_name: reqText(160),
  fields: fieldsMapSchema,
  field_labels: fieldLabelsMapSchema.optional().default({}),
  missing_fields: z.array(shortText(64)).max(40).optional().default([]),
  uncertain_fields: z.array(shortText(64)).max(40).optional().default([]),
  notes: shortText(2000).optional().default(''),
  source: z.enum(REF_CONTRACT_SOURCES).optional().default('gemini_invoice'),
  validation_status: z.enum(REF_VALIDATION_STATUSES).optional().default('to_review'),
});

export const referencesJsonImportSchema = z.object({
  format: z
    .string()
    .refine(
      (v): v is 'soralink_references' => v === 'soralink_references',
      'Format invalide : "format" doit valoir "soralink_references".',
    ),
  version: z
    .string()
    .refine(
      (v): v is '1.0' => v === '1.0',
      'Version non prise en charge : "version" doit valoir "1.0".',
    ),
  exported_at: z.string().max(64).optional(),
  client: z
    .object({
      full_name: shortText(120).optional(),
      phone: shortText(40).optional(),
      account_email: shortText(254).optional(),
    })
    .optional(),
  records: z
    .array(referenceRecordSchema)
    .min(1, 'Le fichier JSON ne contient aucun enregistrement.')
    .max(200, 'Maximum 200 contrats par importation.'),
});

export const adminReferencesQuerySchema = z.object({
  view: z
    .enum(['overview', 'client', 'taxonomy', 'history', 'export'])
    .optional()
    .default('overview'),
  clientId: optId,
  search: shortText(120).optional().default(''),
  includeArchived: z.enum(['0', '1']).optional().default('0'),
});

export const adminReferencesActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('create_client'),
    clientType: z.enum(REF_CLIENT_TYPES),
    fullName: reqText(120),
    companyName: shortText(160).optional().default(''),
    phone: shortText(40).optional().default(''),
    accountEmail: optEmail,
    city: shortText(80).optional().default(''),
    notes: shortText(2000).optional().default(''),
  }),
  z.object({
    action: z.literal('update_client'),
    clientId: reqText(128),
    clientType: z.enum(REF_CLIENT_TYPES),
    fullName: reqText(120),
    companyName: shortText(160).optional().default(''),
    phone: shortText(40).optional().default(''),
    accountEmail: optEmail,
    city: shortText(80).optional().default(''),
    notes: shortText(2000).optional().default(''),
    status: z.enum(['active', 'archived']).optional().default('active'),
  }),
  z.object({
    action: z.literal('associate_account'),
    clientId: reqText(128),
    accountEmail: optEmail,
  }),
  z.object({
    action: z.literal('ensure_qr'),
    clientId: reqText(128),
  }),
  z.object({
    action: z.literal('revoke_qr'),
    clientId: reqText(128),
    reason: shortText(240).optional().default(''),
    regenerate: z.boolean().optional().default(true),
  }),
  z.object({
    action: z.literal('upsert_category'),
    id: optId,
    parentId: optId,
    nameFr: reqText(120),
    nameAr: shortText(120).optional().default(''),
    icon: shortText(40).optional().default('file-text'),
    sortOrder: z.number().int().min(0).max(9999).optional().default(100),
    isActive: z.boolean().optional().default(true),
  }),
  z.object({
    action: z.literal('toggle_category'),
    id: reqText(128),
    isActive: z.boolean(),
  }),
  z.object({
    action: z.literal('upsert_provider'),
    id: optId,
    categoryId: optId,
    name: reqText(160),
    countryCode: shortText(8).optional().default('MA'),
    website: shortText(300).optional().default(''),
    isActive: z.boolean().optional().default(true),
  }),
  z.object({
    action: z.literal('toggle_provider'),
    id: reqText(128),
    isActive: z.boolean(),
  }),
  z.object({
    action: z.literal('upsert_contract_type'),
    id: optId,
    categoryId: optId,
    nameFr: reqText(120),
    nameAr: shortText(120).optional().default(''),
    isActive: z.boolean().optional().default(true),
  }),
  z.object({
    action: z.literal('upsert_field_def'),
    id: optId,
    scopeType: z.enum(['global', 'category', 'provider', 'contract_type']).default('global'),
    scopeId: shortText(128).optional().default(''),
    fieldKey: reqText(64),
    labelFr: reqText(120),
    labelAr: shortText(120).optional().default(''),
    fieldType: z.enum(REF_FIELD_TYPES).default('text'),
    isRequired: z.boolean().optional().default(false),
    sortOrder: z.number().int().min(0).max(9999).optional().default(100),
    isActive: z.boolean().optional().default(true),
  }),
  z.object({
    action: z.literal('toggle_field_def'),
    id: reqText(128),
    isActive: z.boolean(),
  }),
  z.object({
    action: z.literal('upsert_contract'),
    id: optId,
    clientId: reqText(128),
    categoryId: optId,
    categoryLabel: shortText(120).optional().default(''),
    subcategoryLabel: shortText(120).optional().default(''),
    providerId: optId,
    providerLabel: shortText(160).optional().default(''),
    contractTypeId: optId,
    contractTypeLabel: shortText(120).optional().default(''),
    contractName: reqText(160),
    fields: fieldsMapSchema,
    fieldLabels: fieldLabelsMapSchema.optional().default({}),
    notes: shortText(2000).optional().default(''),
    source: z.enum(REF_CONTRACT_SOURCES).optional().default('manual'),
    validationStatus: z.enum(REF_VALIDATION_STATUSES).optional().default('verified'),
    clientEditable: z.boolean().optional().default(false),
  }),
  z.object({
    action: z.literal('archive_contract'),
    id: reqText(128),
    archived: z.boolean().default(true),
  }),
  z.object({
    action: z.literal('delete_contract'),
    id: reqText(128),
  }),
  z.object({
    action: z.literal('preview_json_import'),
    clientId: reqText(128),
    payload: z.unknown(),
  }),
  z.object({
    action: z.literal('commit_json_import'),
    clientId: reqText(128),
    createUnknownCategories: z.boolean().optional().default(true),
    createUnknownProviders: z.boolean().optional().default(true),
    createUnknownFields: z.boolean().optional().default(true),
    skipDuplicates: z.boolean().optional().default(true),
    clientEditable: z.boolean().optional().default(false),
    records: z
      .array(referenceRecordSchema)
      .min(1, 'Sélectionnez au moins un enregistrement à importer.')
      .max(200),
  }),
]);

export const clientReferencesActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('init_self'),
    clientType: z.enum(REF_CLIENT_TYPES).optional().default('individual'),
    fullName: reqText(120),
    companyName: shortText(160).optional().default(''),
    phone: shortText(40).optional().default(''),
    city: shortText(80).optional().default(''),
  }),
  z.object({
    action: z.literal('update_contract'),
    id: reqText(128),
    contractName: reqText(160),
    fields: fieldsMapSchema,
    fieldLabels: fieldLabelsMapSchema.optional().default({}),
    notes: shortText(2000).optional().default(''),
  }),
  z.object({
    action: z.literal('archive_contract'),
    id: reqText(128),
    archived: z.boolean().default(true),
  }),
  z.object({
    action: z.literal('delete_contract'),
    id: reqText(128),
  }),
]);
