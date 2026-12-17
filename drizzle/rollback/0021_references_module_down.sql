-- Script de retour arrière pour la migration 0021_references_module.sql
-- À exécuter uniquement si le module Mes Références doit être retiré de la base.

DROP TABLE IF EXISTS ref_history;
--> statement-breakpoint
DROP TABLE IF EXISTS ref_contracts;
--> statement-breakpoint
DROP TABLE IF EXISTS ref_field_definitions;
--> statement-breakpoint
DROP TABLE IF EXISTS ref_contract_types;
--> statement-breakpoint
DROP TABLE IF EXISTS ref_providers;
--> statement-breakpoint
DROP TABLE IF EXISTS ref_categories;
--> statement-breakpoint
DROP TABLE IF EXISTS ref_qr_tokens;
--> statement-breakpoint
DROP TABLE IF EXISTS ref_clients;
--> statement-breakpoint
DELETE FROM schema_migrations WHERE name = '0021_references_module.sql';
