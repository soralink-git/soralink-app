import { sql } from 'drizzle-orm';
import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
  primaryKey,
} from 'drizzle-orm/sqlite-core';
export const profiles = sqliteTable(
  'profiles',
  {
    id: text('id').primaryKey(),
    owner: text('owner').notNull().unique(),
    data: text('data').notNull(),
    published: integer('published').notNull().default(0),
    updated: text('updated').notNull(),
    email: text('email').notNull().default(''),
    state: text('state').notNull().default('trial'),
    plan: text('plan').notNull().default('Identite'),
    expires: text('expires'),
    proEnabled: integer('pro_enabled').notNull().default(0),
    catalogRights: text('catalog_rights'),
    clientAccess: text('client_access'),
    cardLimit: integer('card_limit').notNull().default(1),
  },
  (t) => [index('profiles_email').on(t.email)],
);
export const secondaryCards = sqliteTable(
  'secondary_cards',
  {
    id: text('id').primaryKey(),
    owner: text('owner').notNull(),
    data: text('data').notNull(),
    published: integer('published').notNull().default(0),
    updated: text('updated').notNull(),
    created: text('created').notNull(),
  },
  (t) => [index('secondary_cards_owner_idx').on(t.owner)],
);
export const requests = sqliteTable(
  'requests',
  {
    id: text('id').primaryKey(),
    profile: text('profile').notNull(),
    kind: text('kind').notNull(),
    language: text('language').notNull().default('fr'),
    name: text('name').notNull(),
    phone: text('phone').notNull(),
    message: text('message').notNull(),
    slot: text('slot'),
    email: text('email').notNull().default(''),
    service: text('service').notNull().default(''),
    duration: integer('duration').notNull().default(30),
    notificationRevision: integer('notification_revision').notNull().default(0),
    status: text('status').notNull().default('new'),
    created: text('created').notNull(),
  },
  (t) => [
    index('requests_profile_created').on(t.profile, t.created),
    index('requests_profile_phone_created').on(t.profile, t.phone, t.created),
  ],
);
export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(),
    owner: text('owner').notNull(),
    plan: text('plan').notNull(),
    kind: text('kind').notNull().default('purchase'),
    amount: integer('amount'),
    applied: text('applied'),
    status: text('status').notNull().default('pending'),
    created: text('created').notNull(),
  },
  (t) => [index('orders_owner_created').on(t.owner, t.created)],
);
export const bookings = sqliteTable(
  'bookings',
  { id: text('id').primaryKey(), profile: text('profile').notNull(), slot: text('slot').notNull() },
  (t) => [uniqueIndex('booking_slot').on(t.profile, t.slot)],
);
export const audit = sqliteTable('audit', {
  id: text('id').primaryKey(),
  actor: text('actor').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull(),
  created: text('created').notNull(),
});

export const notifications = sqliteTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    profile: text('profile').notNull(),
    requestId: text('request_id').notNull(),
    recipient: text('recipient').notNull(),
    subject: text('subject').notNull(),
    body: text('body').notNull(),
    state: text('state').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    created: text('created').notNull(),
    nextAttempt: text('next_attempt').notNull(),
    sentAt: text('sent_at'),
    providerId: text('provider_id'),
    error: text('error'),
  },
  (t) => [
    index('notifications_pending').on(t.state, t.nextAttempt),
    index('notifications_profile').on(t.profile, t.created),
  ],
);

export const mediaAssets = sqliteTable(
  'media_assets',
  {
    key: text('key').primaryKey(),
    owner: text('owner').notNull(),
    bytes: integer('bytes').notNull(),
    state: text('state').notNull(),
    created: text('created').notNull(),
  },
  (t) => [index('media_owner_state').on(t.owner, t.state)],
);

export const profileMedia = sqliteTable(
  'profile_media',
  {
    profileId: text('profile_id')
      .notNull()
      .references(() => profiles.id, { onDelete: 'cascade' }),
    mediaKey: text('media_key').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.profileId, t.mediaKey] }),
    index('profile_media_key').on(t.mediaKey),
  ],
);

export const cardRegistry = sqliteTable('card_registry', { id: text('id').primaryKey() });

export const profileAddresses = sqliteTable(
  'profile_addresses',
  {
    name: text('name').primaryKey(),
    profile: text('profile')
      .notNull()
      .references(() => cardRegistry.id),
    isCurrent: integer('is_current').notNull().default(1),
    created: text('created').notNull(),
  },
  (t) => [
    uniqueIndex('profile_current_address')
      .on(t.profile)
      .where(sql`${t.isCurrent}=1`),
    index('profile_address_history').on(t.profile),
  ],
);

export const appSessions = sqliteTable(
  'app_sessions',
  {
    id: text('id').primaryKey(),
    owner: text('owner').notNull(),
    expires: integer('expires').notNull(),
  },
  (t) => [index('app_sessions_expiry').on(t.expires)],
);

export const catalogOrderIntents = sqliteTable(
  'catalog_order_intents',
  {
    id: text('id').primaryKey(),
    profile: text('profile')
      .notNull()
      .references(() => cardRegistry.id, { onDelete: 'cascade' }),
    requestId: text('request_id').notNull(),
    payloadHash: text('payload_hash').notNull(),
    visitorHash: text('visitor_hash').notNull(),
    created: text('created').notNull(),
  },
  (t) => [
    index('catalog_intents_profile_created').on(t.profile, t.created),
    index('catalog_intents_visitor_created').on(t.visitorHash, t.created),
  ],
);
export const profileMetrics = sqliteTable(
  'profile_metrics',
  {
    profile: text('profile')
      .notNull()
      .references(() => cardRegistry.id, { onDelete: 'cascade' }),
    day: text('day').notNull(),
    source: text('source').notNull(),
    visits: integer('visits').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.profile, t.day, t.source] })],
);
export const profileMetricSeen = sqliteTable(
  'profile_metric_seen',
  {
    id: text('id').primaryKey(),
    profile: text('profile')
      .notNull()
      .references(() => cardRegistry.id, { onDelete: 'cascade' }),
    created: text('created').notNull(),
  },
  (t) => [index('metric_seen_created').on(t.created)],
);
export const paymentReceipts = sqliteTable(
  'payment_receipts',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    owner: text('owner').notNull(),
    objectKey: text('object_key').notNull().unique(),
    mime: text('mime').notNull(),
    bytes: integer('bytes').notNull(),
    created: text('created').notNull(),
  },
  (t) => [
    index('receipts_order_created').on(t.orderId, t.created),
    index('receipts_owner_created').on(t.owner, t.created),
  ],
);

export const refClients = sqliteTable(
  'ref_clients',
  {
    id: text('id').primaryKey(),
    owner: text('owner'),
    accountEmail: text('account_email').notNull().default(''),
    clientType: text('client_type').notNull().default('individual'),
    fullName: text('full_name').notNull(),
    companyName: text('company_name').notNull().default(''),
    phone: text('phone').notNull().default(''),
    city: text('city').notNull().default(''),
    notes: text('notes').notNull().default(''),
    status: text('status').notNull().default('active'),
    createdBy: text('created_by').notNull().default(''),
    created: text('created').notNull(),
    updated: text('updated').notNull(),
  },
  (t) => [
    uniqueIndex('ref_clients_owner_uq')
      .on(t.owner)
      .where(sql`${t.owner} IS NOT NULL AND ${t.owner} <> ''`),
    index('ref_clients_phone_idx').on(t.phone),
    index('ref_clients_updated_idx').on(t.updated),
  ],
);

export const refQrTokens = sqliteTable(
  'ref_qr_tokens',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => refClients.id, { onDelete: 'cascade' }),
    token: text('token').notNull().unique(),
    status: text('status').notNull().default('active'),
    revokedReason: text('revoked_reason').notNull().default(''),
    revokedAt: text('revoked_at'),
    createdAt: text('created_at').notNull(),
    lastUsedAt: text('last_used_at'),
  },
  (t) => [
    uniqueIndex('ref_qr_active_client_uq')
      .on(t.clientId)
      .where(sql`${t.status} = 'active'`),
    index('ref_qr_token_status_idx').on(t.token, t.status),
  ],
);

export const refCategories = sqliteTable(
  'ref_categories',
  {
    id: text('id').primaryKey(),
    parentId: text('parent_id'),
    slug: text('slug').notNull().unique(),
    nameFr: text('name_fr').notNull(),
    nameAr: text('name_ar').notNull().default(''),
    icon: text('icon').notNull().default('file-text'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: integer('is_active').notNull().default(1),
    created: text('created').notNull(),
    updated: text('updated').notNull(),
  },
  (t) => [index('ref_categories_parent_idx').on(t.parentId, t.sortOrder)],
);

export const refProviders = sqliteTable(
  'ref_providers',
  {
    id: text('id').primaryKey(),
    categoryId: text('category_id').references(() => refCategories.id, { onDelete: 'set null' }),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    subcategory: text('subcategory').notNull().default(''),
    serviceType: text('service_type').notNull().default(''),
    logoUrl: text('logo_url').notNull().default(''),
    fieldsTemplateJson: text('fields_template_json').notNull().default('[]'),
    catalogSource: text('catalog_source').notNull().default('manual'),
    verifiedAt: text('verified_at'),
    isFavorite: integer('is_favorite').notNull().default(0),
    lastUsedAt: text('last_used_at'),
    usageCount: integer('usage_count').notNull().default(0),
    externalCode: text('external_code').notNull().default(''),
    countryCode: text('country_code').notNull().default('MA'),
    website: text('website').notNull().default(''),
    isActive: integer('is_active').notNull().default(1),
    created: text('created').notNull(),
    updated: text('updated').notNull(),
  },
  (t) => [
    index('ref_providers_category_idx').on(t.categoryId, t.name),
    index('ref_providers_source_active_idx').on(t.catalogSource, t.isActive, t.name),
    index('ref_providers_fav_idx').on(t.isFavorite, t.name),
    index('ref_providers_recent_idx').on(t.lastUsedAt),
    index('ref_providers_ext_code_idx').on(t.externalCode),
  ],
);

export const refCatalogImports = sqliteTable(
  'ref_catalog_imports',
  {
    id: text('id').primaryKey(),
    source: text('source').notNull().default('riad_m2t'),
    filename: text('filename').notNull().default(''),
    fileFormat: text('file_format').notNull().default('json'),
    totalRows: integer('total_rows').notNull().default(0),
    createdCount: integer('created_count').notNull().default(0),
    updatedCount: integer('updated_count').notNull().default(0),
    skippedCount: integer('skipped_count').notNull().default(0),
    actorId: text('actor_id').notNull().default(''),
    created: text('created').notNull(),
  },
  (t) => [index('ref_catalog_imports_created_idx').on(t.created)],
);

export const refContractTypes = sqliteTable(
  'ref_contract_types',
  {
    id: text('id').primaryKey(),
    categoryId: text('category_id').references(() => refCategories.id, { onDelete: 'set null' }),
    slug: text('slug').notNull().unique(),
    nameFr: text('name_fr').notNull(),
    nameAr: text('name_ar').notNull().default(''),
    isActive: integer('is_active').notNull().default(1),
    created: text('created').notNull(),
  },
  (t) => [index('ref_contract_types_cat_idx').on(t.categoryId)],
);

export const refFieldDefinitions = sqliteTable(
  'ref_field_definitions',
  {
    id: text('id').primaryKey(),
    scopeType: text('scope_type').notNull().default('global'),
    scopeId: text('scope_id').notNull().default(''),
    fieldKey: text('field_key').notNull(),
    labelFr: text('label_fr').notNull(),
    labelAr: text('label_ar').notNull().default(''),
    fieldType: text('field_type').notNull().default('text'),
    isRequired: integer('is_required').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: integer('is_active').notNull().default(1),
    created: text('created').notNull(),
  },
  (t) => [
    uniqueIndex('ref_field_defs_scope_key_uq').on(t.scopeType, t.scopeId, t.fieldKey),
    index('ref_field_defs_scope_idx').on(t.scopeType, t.scopeId, t.sortOrder),
  ],
);

export const refContracts = sqliteTable(
  'ref_contracts',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => refClients.id, { onDelete: 'cascade' }),
    categoryId: text('category_id').references(() => refCategories.id, { onDelete: 'set null' }),
    categoryLabel: text('category_label').notNull().default(''),
    subcategoryLabel: text('subcategory_label').notNull().default(''),
    providerId: text('provider_id').references(() => refProviders.id, { onDelete: 'set null' }),
    providerLabel: text('provider_label').notNull().default(''),
    contractTypeId: text('contract_type_id').references(() => refContractTypes.id, {
      onDelete: 'set null',
    }),
    contractTypeLabel: text('contract_type_label').notNull().default(''),
    contractName: text('contract_name').notNull(),
    fieldsJson: text('fields_json').notNull().default('{}'),
    fieldLabelsJson: text('field_labels_json').notNull().default('{}'),
    notes: text('notes').notNull().default(''),
    source: text('source').notNull().default('manual'),
    validationStatus: text('validation_status').notNull().default('verified'),
    clientEditable: integer('client_editable').notNull().default(0),
    status: text('status').notNull().default('active'),
    fingerprint: text('fingerprint').notNull().default(''),
    createdBy: text('created_by').notNull().default(''),
    created: text('created').notNull(),
    updated: text('updated').notNull(),
  },
  (t) => [
    index('ref_contracts_client_status_idx').on(t.clientId, t.status, t.updated),
    index('ref_contracts_category_idx').on(t.categoryId, t.clientId),
    index('ref_contracts_fingerprint_idx').on(t.clientId, t.fingerprint),
  ],
);

export const refHistory = sqliteTable(
  'ref_history',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull(),
    action: text('action').notNull(),
    actorId: text('actor_id').notNull(),
    actorRole: text('actor_role').notNull(),
    summary: text('summary').notNull().default(''),
    diffJson: text('diff_json').notNull().default('{}'),
    created: text('created').notNull(),
  },
  (t) => [
    index('ref_history_client_created_idx').on(t.clientId, t.created),
    index('ref_history_created_idx').on(t.created),
  ],
);
