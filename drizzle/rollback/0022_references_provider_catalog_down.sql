-- Retour arrière pour 0022_references_provider_catalog.sql

DROP TABLE IF EXISTS ref_catalog_imports;
--> statement-breakpoint
DROP INDEX IF EXISTS ref_providers_source_active_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS ref_providers_fav_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS ref_providers_recent_idx;
--> statement-breakpoint
DROP INDEX IF EXISTS ref_providers_ext_code_idx;
--> statement-breakpoint
DELETE FROM schema_migrations WHERE name = '0022_references_provider_catalog.sql';
