-- Module Mes Références (indépendant des cartes publiques SoraLink)
-- Exécution via `node scripts/migrate.mjs` (suivi dans schema_migrations).

CREATE TABLE IF NOT EXISTS ref_clients (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT,
  account_email TEXT NOT NULL DEFAULT '',
  client_type TEXT NOT NULL DEFAULT 'individual',
  full_name TEXT NOT NULL,
  company_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  created_by TEXT NOT NULL DEFAULT '',
  created TEXT NOT NULL,
  updated TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS ref_clients_owner_uq ON ref_clients(owner) WHERE owner IS NOT NULL AND owner <> '';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_clients_email_idx ON ref_clients(lower(account_email));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_clients_phone_idx ON ref_clients(phone);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_clients_updated_idx ON ref_clients(updated);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS ref_qr_tokens (
  id TEXT PRIMARY KEY NOT NULL,
  client_id TEXT NOT NULL REFERENCES ref_clients(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  revoked_reason TEXT NOT NULL DEFAULT '',
  revoked_at TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS ref_qr_active_client_uq ON ref_qr_tokens(client_id) WHERE status = 'active';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_qr_token_status_idx ON ref_qr_tokens(token, status);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS ref_categories (
  id TEXT PRIMARY KEY NOT NULL,
  parent_id TEXT,
  slug TEXT NOT NULL UNIQUE,
  name_fr TEXT NOT NULL,
  name_ar TEXT NOT NULL DEFAULT '',
  icon TEXT NOT NULL DEFAULT 'file-text',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created TEXT NOT NULL,
  updated TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_categories_parent_idx ON ref_categories(parent_id, sort_order);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS ref_providers (
  id TEXT PRIMARY KEY NOT NULL,
  category_id TEXT REFERENCES ref_categories(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  country_code TEXT NOT NULL DEFAULT 'MA',
  website TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  created TEXT NOT NULL,
  updated TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_providers_category_idx ON ref_providers(category_id, name);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS ref_contract_types (
  id TEXT PRIMARY KEY NOT NULL,
  category_id TEXT REFERENCES ref_categories(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  name_fr TEXT NOT NULL,
  name_ar TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  created TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_contract_types_cat_idx ON ref_contract_types(category_id);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS ref_field_definitions (
  id TEXT PRIMARY KEY NOT NULL,
  scope_type TEXT NOT NULL DEFAULT 'global',
  scope_id TEXT NOT NULL DEFAULT '',
  field_key TEXT NOT NULL,
  label_fr TEXT NOT NULL,
  label_ar TEXT NOT NULL DEFAULT '',
  field_type TEXT NOT NULL DEFAULT 'text',
  is_required INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created TEXT NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS ref_field_defs_scope_key_uq ON ref_field_definitions(scope_type, scope_id, field_key);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_field_defs_scope_idx ON ref_field_definitions(scope_type, scope_id, sort_order);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS ref_contracts (
  id TEXT PRIMARY KEY NOT NULL,
  client_id TEXT NOT NULL REFERENCES ref_clients(id) ON DELETE CASCADE,
  category_id TEXT REFERENCES ref_categories(id) ON DELETE SET NULL,
  category_label TEXT NOT NULL DEFAULT '',
  subcategory_label TEXT NOT NULL DEFAULT '',
  provider_id TEXT REFERENCES ref_providers(id) ON DELETE SET NULL,
  provider_label TEXT NOT NULL DEFAULT '',
  contract_type_id TEXT REFERENCES ref_contract_types(id) ON DELETE SET NULL,
  contract_type_label TEXT NOT NULL DEFAULT '',
  contract_name TEXT NOT NULL,
  fields_json TEXT NOT NULL DEFAULT '{}',
  field_labels_json TEXT NOT NULL DEFAULT '{}',
  notes TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual',
  validation_status TEXT NOT NULL DEFAULT 'verified',
  client_editable INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  fingerprint TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created TEXT NOT NULL,
  updated TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_contracts_client_status_idx ON ref_contracts(client_id, status, updated);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_contracts_category_idx ON ref_contracts(category_id, client_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_contracts_fingerprint_idx ON ref_contracts(client_id, fingerprint);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS ref_history (
  id TEXT PRIMARY KEY NOT NULL,
  client_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  diff_json TEXT NOT NULL DEFAULT '{}',
  created TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_history_client_created_idx ON ref_history(client_id, created);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_history_created_idx ON ref_history(created);
--> statement-breakpoint

-- Catégories initiales ouvertes (modifiables, désactivables et extensibles librement depuis l'admin)
INSERT OR IGNORE INTO ref_categories(id, parent_id, slug, name_fr, name_ar, icon, sort_order, is_active, created, updated) VALUES
  ('cat-eau', NULL, 'eau', 'Eau', 'الماء', 'droplets', 10, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-electricite', NULL, 'electricite', 'Électricité', 'الكهرباء', 'zap', 20, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-internet', NULL, 'internet', 'Internet', 'الأنترنت', 'wifi', 30, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-telephone', NULL, 'telephone', 'Téléphone', 'الهاتف', 'phone', 40, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-television', NULL, 'television', 'Télévision', 'التلفاز', 'tv', 50, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-taxes', NULL, 'taxes', 'Taxes', 'الرسوم', 'landmark', 60, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-impots', NULL, 'impots', 'Impôts', 'الضرائب', 'receipt', 70, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-vignette', NULL, 'vignette', 'Vignette', 'الضريبة على السيارة', 'car', 80, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-assurance', NULL, 'assurance', 'Assurance', 'التأمين', 'shield-check', 90, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-credit', NULL, 'credit', 'Crédit', 'القرض', 'credit-card', 100, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-autres', NULL, 'autres-services', 'Autres services', 'خدمات أخرى', 'folder', 110, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
--> statement-breakpoint

-- Champs courants recommandés (configurables et extensibles sans intervention dans le code)
INSERT OR IGNORE INTO ref_field_definitions(id, scope_type, scope_id, field_key, label_fr, label_ar, field_type, is_required, sort_order, is_active, created) VALUES
  ('fld-ref-client', 'global', '', 'reference_client', 'Référence client', 'مرجع الزبون', 'reference', 0, 10, 1, '2026-01-01T00:00:00.000Z'),
  ('fld-num-contrat', 'global', '', 'numero_contrat', 'Numéro de contrat', 'رقم العقد', 'identifier', 0, 20, 1, '2026-01-01T00:00:00.000Z'),
  ('fld-num-compteur', 'global', '', 'numero_compteur', 'Numéro de compteur', 'رقم العداد', 'identifier', 0, 30, 1, '2026-01-01T00:00:00.000Z'),
  ('fld-num-ligne', 'global', '', 'numero_ligne', 'Numéro de ligne', 'رقم الخط', 'phone', 0, 40, 1, '2026-01-01T00:00:00.000Z'),
  ('fld-identifiant-paiement', 'global', '', 'identifiant_paiement', 'Identifiant de paiement', 'معرّف الأداء', 'reference', 0, 50, 1, '2026-01-01T00:00:00.000Z'),
  ('fld-adresse-service', 'global', '', 'adresse_service', 'Adresse du point de service', 'عنوان الخدمة', 'address', 0, 60, 1, '2026-01-01T00:00:00.000Z');
