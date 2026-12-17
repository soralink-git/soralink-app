-- Extension du catalogue fournisseurs Mes Références pour intégrer la bibliothèque RIAD M2T
-- (importation officielle Excel/CSV/JSON, modèles de champs par fournisseur, favoris, récents).

ALTER TABLE ref_providers ADD COLUMN subcategory TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE ref_providers ADD COLUMN service_type TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE ref_providers ADD COLUMN logo_url TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE ref_providers ADD COLUMN fields_template_json TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
ALTER TABLE ref_providers ADD COLUMN catalog_source TEXT NOT NULL DEFAULT 'manual';
--> statement-breakpoint
ALTER TABLE ref_providers ADD COLUMN verified_at TEXT;
--> statement-breakpoint
ALTER TABLE ref_providers ADD COLUMN is_favorite INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE ref_providers ADD COLUMN last_used_at TEXT;
--> statement-breakpoint
ALTER TABLE ref_providers ADD COLUMN usage_count INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE ref_providers ADD COLUMN external_code TEXT NOT NULL DEFAULT '';
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS ref_providers_source_active_idx ON ref_providers(catalog_source, is_active, name);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_providers_fav_idx ON ref_providers(is_favorite, name);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_providers_recent_idx ON ref_providers(last_used_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_providers_ext_code_idx ON ref_providers(external_code);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS ref_catalog_imports (
  id TEXT PRIMARY KEY NOT NULL,
  source TEXT NOT NULL DEFAULT 'riad_m2t',
  filename TEXT NOT NULL DEFAULT '',
  file_format TEXT NOT NULL DEFAULT 'json',
  total_rows INTEGER NOT NULL DEFAULT 0,
  created_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  skipped_count INTEGER NOT NULL DEFAULT 0,
  actor_id TEXT NOT NULL DEFAULT '',
  created TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS ref_catalog_imports_created_idx ON ref_catalog_imports(created);
--> statement-breakpoint

-- Adaptation des catégories initiales recommandées (liste ouverte, non figée)
INSERT OR IGNORE INTO ref_categories(id, parent_id, slug, name_fr, name_ar, icon, sort_order, is_active, created, updated) VALUES
  ('cat-telecom', NULL, 'telecommunications', 'Télécommunications', 'الاتصالات', 'phone-call', 25, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-admin-pub', NULL, 'administrations-publiques', 'Administrations publiques', 'الإدارات العمومية', 'building-2', 65, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-auto', NULL, 'services-automobiles', 'Services automobiles', 'خدمات السيارات', 'car', 85, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'),
  ('cat-prive', NULL, 'etablissements-prives', 'Établissements et services privés', 'المؤسسات والخدمات الخاصة', 'briefcase', 105, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z');
--> statement-breakpoint
UPDATE ref_categories SET name_fr='Impôts et taxes', name_ar='الضرائب والرسوم' WHERE id='cat-impots' AND name_fr='Impôts';
--> statement-breakpoint
UPDATE ref_categories SET name_fr='Assurances', name_ar='التأمينات' WHERE id='cat-assurance' AND name_fr='Assurance';
--> statement-breakpoint
UPDATE ref_categories SET name_fr='Crédits et financements', name_ar='القروض والتمويل' WHERE id='cat-credit' AND name_fr='Crédit';
