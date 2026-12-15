-- Mes références: per-account billing references (text only), private permanent QR token.
CREATE TABLE reference_settings (
  owner TEXT PRIMARY KEY NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  updated TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE reference_access (
  owner TEXT PRIMARY KEY NOT NULL,
  token TEXT NOT NULL UNIQUE,
  created TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE reference_entries (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  supplier TEXT NOT NULL DEFAULT '',
  reference TEXT NOT NULL DEFAULT '',
  label TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}',
  created TEXT NOT NULL,
  updated TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX reference_entries_owner_created ON reference_entries(owner, created);
