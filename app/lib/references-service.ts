import { ApiInputError } from './api-validation';
import { generateOpaqueQrToken, isValidQrTokenFormat } from './references-qr';
import { referencesJsonImportSchema } from './references-schema';
import {
  computeContractFingerprint,
  detectUncertainFields,
  humanizeFieldKey,
  isSafeLogoUrl,
  normalizeFieldKey,
  normalizePhoneValue,
  normalizeSlug,
  parseFieldsTemplate,
  parseJsonRecord,
  type CatalogImportEntry,
  type CatalogImportPreviewItem,
  type CatalogImportPreviewReport,
  type ImportPreviewRecord,
  type ImportPreviewReport,
  type ProviderFieldTemplate,
  type RefCatalogImportRecord,
  type RefCatalogSource,
  type RefCategory,
  type RefClient,
  type RefClientType,
  type RefContract,
  type RefContractType,
  type RefFieldDefinition,
  type RefHistoryEntry,
  type RefProvider,
  type RefQrToken,
  type SoraLinkReferenceRecord,
  type SoraLinkReferencesDocument,
} from './references-types';

export type RefActor = {
  id: string;
  role: 'admin' | 'client';
};

export function referencesPermission(
  actor: RefActor,
  action: 'read' | 'write' | 'admin_taxonomy' | 'revoke_qr' | 'import_json',
  contract?: { client_editable?: number; client_id?: string },
  client?: { id?: string },
): boolean {
  if (actor.role === 'admin') return true;
  if (action === 'admin_taxonomy' || action === 'revoke_qr' || action === 'import_json') {
    return false;
  }
  if (!client?.id) return false;
  if (action === 'read') return !contract || contract.client_id === client.id;
  if (action === 'write') {
    return !!contract && contract.client_id === client.id && Number(contract.client_editable) === 1;
  }
  return false;
}

export async function recordHistory(
  database: D1Database,
  entry: {
    clientId: string;
    entityType: string;
    entityId: string;
    action: string;
    actor: RefActor;
    summary: string;
    diff?: Record<string, unknown>;
  },
) {
  await database
    .prepare(
      'INSERT INTO ref_history(id,client_id,entity_type,entity_id,action,actor_id,actor_role,summary,diff_json,created) VALUES(?,?,?,?,?,?,?,?,?,?)',
    )
    .bind(
      crypto.randomUUID(),
      entry.clientId,
      entry.entityType,
      entry.entityId,
      entry.action,
      entry.actor.id,
      entry.actor.role,
      entry.summary.slice(0, 240),
      JSON.stringify(entry.diff || {}),
      new Date().toISOString(),
    )
    .run();
}

export async function getTaxonomy(database: D1Database, includeInactive = false) {
  const filter = includeInactive ? '1=1' : 'is_active=1';
  const [cats, provs, types, fields] = await Promise.all([
    database
      .prepare(`SELECT * FROM ref_categories WHERE ${filter} ORDER BY sort_order ASC, name_fr ASC`)
      .all<RefCategory>(),
    database
      .prepare(`SELECT * FROM ref_providers WHERE ${filter} ORDER BY name ASC`)
      .all<RefProvider>(),
    database
      .prepare(`SELECT * FROM ref_contract_types WHERE ${filter} ORDER BY name_fr ASC`)
      .all<RefContractType>(),
    database
      .prepare(
        `SELECT * FROM ref_field_definitions WHERE ${filter} ORDER BY sort_order ASC, label_fr ASC`,
      )
      .all<RefFieldDefinition>(),
  ]);
  return {
    categories: cats.results || [],
    providers: provs.results || [],
    contractTypes: types.results || [],
    fieldDefinitions: fields.results || [],
  };
}

export async function ensureClientQr(
  database: D1Database,
  clientId: string,
  actor: RefActor,
): Promise<RefQrToken> {
  const existing = await database
    .prepare("SELECT * FROM ref_qr_tokens WHERE client_id=? AND status='active' LIMIT 1")
    .bind(clientId)
    .first<RefQrToken>();
  if (existing) return existing;
  const now = new Date().toISOString();
  const row: RefQrToken = {
    id: crypto.randomUUID(),
    client_id: clientId,
    token: generateOpaqueQrToken(),
    status: 'active',
    revoked_reason: '',
    revoked_at: null,
    created_at: now,
    last_used_at: null,
  };
  await database
    .prepare(
      "INSERT INTO ref_qr_tokens(id,client_id,token,status,revoked_reason,created_at) VALUES(?,?,?,'active','',?)",
    )
    .bind(row.id, row.client_id, row.token, row.created_at)
    .run();
  await recordHistory(database, {
    clientId,
    entityType: 'qr',
    entityId: row.id,
    action: 'create',
    actor,
    summary: 'Attribution du QR permanent Mes Références',
  });
  return row;
}

export async function revokeClientQr(
  database: D1Database,
  clientId: string,
  actor: RefActor,
  reason = '',
  regenerate = true,
) {
  if (!referencesPermission(actor, 'revoke_qr')) {
    throw new ApiInputError('Accès refusé.', 403);
  }
  const now = new Date().toISOString();
  const current = await database
    .prepare("SELECT * FROM ref_qr_tokens WHERE client_id=? AND status='active' LIMIT 1")
    .bind(clientId)
    .first<RefQrToken>();
  if (current) {
    await database
      .prepare(
        "UPDATE ref_qr_tokens SET status='revoked', revoked_reason=?, revoked_at=? WHERE id=? AND status='active'",
      )
      .bind(reason.trim().slice(0, 240), now, current.id)
      .run();
    await recordHistory(database, {
      clientId,
      entityType: 'qr',
      entityId: current.id,
      action: 'revoke_qr',
      actor,
      summary: reason ? `QR révoqué (${reason})` : 'QR révoqué',
    });
  }
  return regenerate ? ensureClientQr(database, clientId, actor) : null;
}

async function resolveOwnerByEmail(database: D1Database, email: string): Promise<string | null> {
  if (!email) return null;
  const profile = await database
    .prepare('SELECT owner FROM profiles WHERE lower(email)=lower(?) LIMIT 1')
    .bind(email)
    .first<{ owner: string }>();
  if (!profile?.owner) return null;
  const taken = await database
    .prepare('SELECT id FROM ref_clients WHERE owner=? LIMIT 1')
    .bind(profile.owner)
    .first<{ id: string }>();
  return taken ? null : profile.owner;
}

export async function checkClientDuplicate(
  database: D1Database,
  input: {
    excludeClientId?: string;
    accountEmail?: string;
    phone?: string;
    fullName?: string;
    owner?: string | null;
  },
) {
  if (input.owner) {
    const byOwner = await database
      .prepare('SELECT id, full_name FROM ref_clients WHERE owner=? AND id<>? LIMIT 1')
      .bind(input.owner, input.excludeClientId || '')
      .first<{ id: string; full_name: string }>();
    if (byOwner) return `Un dossier existe déjà pour ce compte (${byOwner.full_name}).`;
  }
  const email = (input.accountEmail || '').trim().toLowerCase();
  if (email) {
    const byEmail = await database
      .prepare(
        'SELECT id, full_name FROM ref_clients WHERE lower(account_email)=? AND id<>? LIMIT 1',
      )
      .bind(email, input.excludeClientId || '')
      .first<{ id: string; full_name: string }>();
    if (byEmail) return `Un dossier existe déjà avec cet e-mail (${byEmail.full_name}).`;
  }
  const phone = normalizePhoneValue(input.phone || '');
  const fullName = (input.fullName || '').trim().toLowerCase();
  if (phone && fullName) {
    const candidates = await database
      .prepare('SELECT id, full_name, phone FROM ref_clients WHERE lower(full_name)=? AND id<>?')
      .bind(fullName, input.excludeClientId || '')
      .all<{ id: string; full_name: string; phone: string }>();
    const match = (candidates.results || []).find((c) => normalizePhoneValue(c.phone) === phone);
    if (match) return `Un dossier identique (nom + téléphone) existe déjà (${match.full_name}).`;
  }
  return null;
}

export async function createClientDossier(
  database: D1Database,
  input: {
    clientType: RefClientType;
    fullName: string;
    companyName?: string;
    phone?: string;
    accountEmail?: string;
    city?: string;
    notes?: string;
    owner?: string | null;
  },
  actor: RefActor,
) {
  const email = (input.accountEmail || '').trim().toLowerCase();
  const owner = input.owner ?? (await resolveOwnerByEmail(database, email));
  const duplicateError = await checkClientDuplicate(database, {
    accountEmail: email,
    phone: input.phone,
    fullName: input.fullName,
    owner,
  });
  if (duplicateError) throw new ApiInputError(duplicateError, 409);

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  await database
    .prepare(
      'INSERT INTO ref_clients(id,owner,account_email,client_type,full_name,company_name,phone,city,notes,status,created_by,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
    )
    .bind(
      id,
      owner,
      email,
      input.clientType,
      input.fullName.trim(),
      (input.companyName || '').trim(),
      (input.phone || '').trim(),
      (input.city || '').trim(),
      (input.notes || '').trim(),
      'active',
      actor.id,
      now,
      now,
    )
    .run();

  await recordHistory(database, {
    clientId: id,
    entityType: 'client',
    entityId: id,
    action: 'create',
    actor,
    summary: `Création du dossier (${input.clientType === 'professional' ? 'Professionnel' : 'Particulier'})`,
  });

  const qr = await ensureClientQr(database, id, actor);
  const client = await database
    .prepare('SELECT * FROM ref_clients WHERE id=?')
    .bind(id)
    .first<RefClient>();
  return { client: client!, qr };
}

export async function updateClientDossier(
  database: D1Database,
  input: {
    clientId: string;
    clientType: RefClientType;
    fullName: string;
    companyName?: string;
    phone?: string;
    accountEmail?: string;
    city?: string;
    notes?: string;
    status?: 'active' | 'archived';
  },
  actor: RefActor,
) {
  const existing = await database
    .prepare('SELECT * FROM ref_clients WHERE id=?')
    .bind(input.clientId)
    .first<RefClient>();
  if (!existing) throw new ApiInputError('Dossier client introuvable.', 404);

  const email = (input.accountEmail || '').trim().toLowerCase();
  const duplicateError = await checkClientDuplicate(database, {
    excludeClientId: existing.id,
    accountEmail: email,
    phone: input.phone,
    fullName: input.fullName,
  });
  if (duplicateError) throw new ApiInputError(duplicateError, 409);

  let nextOwner = existing.owner;
  if (!nextOwner && email) {
    nextOwner = await resolveOwnerByEmail(database, email);
  }
  const now = new Date().toISOString();
  await database
    .prepare(
      'UPDATE ref_clients SET owner=?, account_email=?, client_type=?, full_name=?, company_name=?, phone=?, city=?, notes=?, status=?, updated=? WHERE id=?',
    )
    .bind(
      nextOwner,
      email,
      input.clientType,
      input.fullName.trim(),
      (input.companyName || '').trim(),
      (input.phone || '').trim(),
      (input.city || '').trim(),
      (input.notes || '').trim(),
      input.status || existing.status,
      now,
      existing.id,
    )
    .run();

  await recordHistory(database, {
    clientId: existing.id,
    entityType: 'client',
    entityId: existing.id,
    action: 'update',
    actor,
    summary: `Mise à jour du dossier client`,
  });

  return database
    .prepare('SELECT * FROM ref_clients WHERE id=?')
    .bind(existing.id)
    .first<RefClient>();
}

export async function associateClientAccount(
  database: D1Database,
  clientId: string,
  accountEmail: string,
  actor: RefActor,
) {
  const existing = await database
    .prepare('SELECT * FROM ref_clients WHERE id=?')
    .bind(clientId)
    .first<RefClient>();
  if (!existing) throw new ApiInputError('Dossier client introuvable.', 404);
  const email = accountEmail.trim().toLowerCase();
  if (email) {
    const duplicate = await checkClientDuplicate(database, {
      excludeClientId: clientId,
      accountEmail: email,
    });
    if (duplicate) throw new ApiInputError(duplicate, 409);
  }
  const owner = email ? await resolveOwnerByEmail(database, email) : null;
  const now = new Date().toISOString();
  await database
    .prepare('UPDATE ref_clients SET account_email=?, owner=?, updated=? WHERE id=?')
    .bind(email, owner, now, clientId)
    .run();
  await recordHistory(database, {
    clientId,
    entityType: 'client',
    entityId: clientId,
    action: 'update',
    actor,
    summary: email ? `Compte SoraLink associé (${email})` : 'Association compte retirée',
  });
  return database.prepare('SELECT * FROM ref_clients WHERE id=?').bind(clientId).first<RefClient>();
}

export async function listClientsForAdmin(
  database: D1Database,
  search = '',
  includeArchived = false,
) {
  const trimmed = search.trim().toLowerCase();
  const statusCond = includeArchived ? '1=1' : "c.status='active'";
  const rows = await database
    .prepare(
      `SELECT c.*, q.token AS qr_token, q.status AS qr_status,
        (SELECT COUNT(*) FROM ref_contracts rc WHERE rc.client_id=c.id AND rc.status='active') AS contracts_count
       FROM ref_clients c
       LEFT JOIN ref_qr_tokens q ON q.client_id=c.id AND q.status='active'
       WHERE ${statusCond}
         AND (?='' OR instr(lower(c.full_name),?)>0 OR instr(lower(c.company_name),?)>0 OR instr(lower(c.account_email),?)>0 OR instr(lower(c.phone),?)>0 OR instr(lower(c.city),?)>0)
       ORDER BY c.updated DESC
       LIMIT 200`,
    )
    .bind(trimmed, trimmed, trimmed, trimmed, trimmed, trimmed)
    .all();
  return rows.results || [];
}

export async function getClientDossierDetail(database: D1Database, clientId: string) {
  const client = await database
    .prepare('SELECT * FROM ref_clients WHERE id=?')
    .bind(clientId)
    .first<RefClient>();
  if (!client) return null;
  const [qr, qrHistory, contracts, history] = await Promise.all([
    database
      .prepare("SELECT * FROM ref_qr_tokens WHERE client_id=? AND status='active' LIMIT 1")
      .bind(clientId)
      .first<RefQrToken>(),
    database
      .prepare('SELECT * FROM ref_qr_tokens WHERE client_id=? ORDER BY created_at DESC LIMIT 20')
      .bind(clientId)
      .all<RefQrToken>(),
    database
      .prepare('SELECT * FROM ref_contracts WHERE client_id=? ORDER BY status ASC, updated DESC')
      .bind(clientId)
      .all<RefContract>(),
    database
      .prepare('SELECT * FROM ref_history WHERE client_id=? ORDER BY created DESC LIMIT 100')
      .bind(clientId)
      .all<RefHistoryEntry>(),
  ]);
  return {
    client,
    qr: qr || null,
    qrHistory: qrHistory.results || [],
    contracts: contracts.results || [],
    history: history.results || [],
  };
}

export async function resolveClientForUser(
  database: D1Database,
  user: { userId: string; email: string },
): Promise<RefClient | null> {
  const byOwner = await database
    .prepare('SELECT * FROM ref_clients WHERE owner=? LIMIT 1')
    .bind(user.userId)
    .first<RefClient>();
  if (byOwner) return byOwner;

  const email = user.email.trim().toLowerCase();
  if (!email) return null;
  const byEmail = await database
    .prepare(
      "SELECT * FROM ref_clients WHERE (owner IS NULL OR owner='') AND lower(account_email)=? ORDER BY created ASC LIMIT 1",
    )
    .bind(email)
    .first<RefClient>();
  if (!byEmail) return null;

  await database
    .prepare("UPDATE ref_clients SET owner=?, updated=? WHERE id=? AND (owner IS NULL OR owner='')")
    .bind(user.userId, new Date().toISOString(), byEmail.id)
    .run();
  return database
    .prepare('SELECT * FROM ref_clients WHERE id=?')
    .bind(byEmail.id)
    .first<RefClient>();
}

export async function upsertCategory(
  database: D1Database,
  input: {
    id?: string | null;
    parentId?: string | null;
    nameFr: string;
    nameAr?: string;
    icon?: string;
    sortOrder?: number;
    isActive?: boolean;
  },
) {
  const now = new Date().toISOString();
  const baseSlug = normalizeSlug(input.nameFr) || 'categorie';
  if (input.id) {
    await database
      .prepare(
        'UPDATE ref_categories SET parent_id=?, name_fr=?, name_ar=?, icon=?, sort_order=?, is_active=?, updated=? WHERE id=?',
      )
      .bind(
        input.parentId || null,
        input.nameFr.trim(),
        (input.nameAr || '').trim(),
        (input.icon || 'file-text').trim(),
        input.sortOrder ?? 100,
        input.isActive === false ? 0 : 1,
        now,
        input.id,
      )
      .run();
    return database
      .prepare('SELECT * FROM ref_categories WHERE id=?')
      .bind(input.id)
      .first<RefCategory>();
  }
  const existingSlug = await database
    .prepare('SELECT id FROM ref_categories WHERE slug=?')
    .bind(baseSlug)
    .first();
  const id = crypto.randomUUID();
  const slug = existingSlug ? `${baseSlug}-${id.slice(0, 6)}` : baseSlug;
  await database
    .prepare(
      'INSERT INTO ref_categories(id,parent_id,slug,name_fr,name_ar,icon,sort_order,is_active,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?)',
    )
    .bind(
      id,
      input.parentId || null,
      slug,
      input.nameFr.trim(),
      (input.nameAr || '').trim(),
      (input.icon || 'file-text').trim(),
      input.sortOrder ?? 100,
      input.isActive === false ? 0 : 1,
      now,
      now,
    )
    .run();
  return database.prepare('SELECT * FROM ref_categories WHERE id=?').bind(id).first<RefCategory>();
}

export async function upsertProvider(
  database: D1Database,
  input: {
    id?: string | null;
    categoryId?: string | null;
    name: string;
    subcategory?: string;
    serviceType?: string;
    logoUrl?: string;
    fieldsTemplate?: ProviderFieldTemplate[];
    catalogSource?: RefCatalogSource;
    verifiedAt?: string | null;
    externalCode?: string;
    isFavorite?: boolean;
    countryCode?: string;
    website?: string;
    isActive?: boolean;
  },
) {
  const now = new Date().toISOString();
  const baseSlug = normalizeSlug(input.name) || 'fournisseur';
  if (input.id) {
    const current = await database
      .prepare('SELECT * FROM ref_providers WHERE id=?')
      .bind(input.id)
      .first<RefProvider>();
    if (!current) throw new ApiInputError('Fournisseur introuvable.', 404);

    const safeLogo =
      input.logoUrl !== undefined ? isSafeLogoUrl(input.logoUrl) : current.logo_url || '';
    const templateJson =
      input.fieldsTemplate !== undefined
        ? JSON.stringify(parseFieldsTemplate(input.fieldsTemplate))
        : current.fields_template_json || '[]';
    const catalogSource = input.catalogSource ?? current.catalog_source ?? 'manual';
    const verifiedAt =
      input.verifiedAt !== undefined
        ? input.verifiedAt || null
        : catalogSource === 'riad_m2t' && !current.verified_at
          ? now
          : current.verified_at;

    await database
      .prepare(
        `UPDATE ref_providers
         SET category_id=?, name=?, subcategory=?, service_type=?, logo_url=?,
             fields_template_json=?, catalog_source=?, verified_at=?, external_code=?,
             is_favorite=?, country_code=?, website=?, is_active=?, updated=?
         WHERE id=?`,
      )
      .bind(
        input.categoryId !== undefined ? input.categoryId || null : current.category_id,
        input.name.trim(),
        input.subcategory !== undefined ? input.subcategory.trim() : current.subcategory || '',
        input.serviceType !== undefined ? input.serviceType.trim() : current.service_type || '',
        safeLogo,
        templateJson,
        catalogSource,
        verifiedAt,
        input.externalCode !== undefined ? input.externalCode.trim() : current.external_code || '',
        input.isFavorite !== undefined ? (input.isFavorite ? 1 : 0) : current.is_favorite,
        input.countryCode !== undefined
          ? (input.countryCode || 'MA').trim()
          : current.country_code || 'MA',
        input.website !== undefined ? input.website.trim() : current.website || '',
        input.isActive !== undefined ? (input.isActive ? 1 : 0) : current.is_active,
        now,
        input.id,
      )
      .run();
    return database
      .prepare('SELECT * FROM ref_providers WHERE id=?')
      .bind(input.id)
      .first<RefProvider>();
  }

  const existingSlug = await database
    .prepare('SELECT id FROM ref_providers WHERE slug=?')
    .bind(baseSlug)
    .first();
  const id = crypto.randomUUID();
  const slug = existingSlug ? `${baseSlug}-${id.slice(0, 6)}` : baseSlug;
  const catalogSource: RefCatalogSource = input.catalogSource || 'manual';
  const verifiedAt = input.verifiedAt ?? (catalogSource === 'riad_m2t' ? now : null);
  const templateJson = JSON.stringify(parseFieldsTemplate(input.fieldsTemplate || []));
  const safeLogo = isSafeLogoUrl(input.logoUrl || '');

  await database
    .prepare(
      `INSERT INTO ref_providers(
        id,category_id,slug,name,subcategory,service_type,logo_url,
        fields_template_json,catalog_source,verified_at,is_favorite,
        last_used_at,usage_count,external_code,country_code,website,is_active,created,updated
      ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(
      id,
      input.categoryId || null,
      slug,
      input.name.trim(),
      (input.subcategory || '').trim(),
      (input.serviceType || '').trim(),
      safeLogo,
      templateJson,
      catalogSource,
      verifiedAt,
      input.isFavorite ? 1 : 0,
      null,
      0,
      (input.externalCode || '').trim(),
      (input.countryCode || 'MA').trim(),
      (input.website || '').trim(),
      input.isActive === false ? 0 : 1,
      now,
      now,
    )
    .run();
  return database.prepare('SELECT * FROM ref_providers WHERE id=?').bind(id).first<RefProvider>();
}

export async function toggleProviderFavorite(
  database: D1Database,
  providerId: string,
  isFavorite: boolean,
) {
  const existing = await database
    .prepare('SELECT id FROM ref_providers WHERE id=?')
    .bind(providerId)
    .first<{ id: string }>();
  if (!existing) throw new ApiInputError('Fournisseur introuvable.', 404);
  await database
    .prepare('UPDATE ref_providers SET is_favorite=?, updated=? WHERE id=?')
    .bind(isFavorite ? 1 : 0, new Date().toISOString(), providerId)
    .run();
  return database
    .prepare('SELECT * FROM ref_providers WHERE id=?')
    .bind(providerId)
    .first<RefProvider>();
}

export async function touchProviderUsage(
  database: D1Database,
  providerId: string | null | undefined,
) {
  if (!providerId) return;
  await database
    .prepare(
      'UPDATE ref_providers SET usage_count = COALESCE(usage_count, 0) + 1, last_used_at = ? WHERE id = ?',
    )
    .bind(new Date().toISOString(), providerId)
    .run();
}

export async function listCatalogImports(database: D1Database, limit = 20) {
  const rows = await database
    .prepare('SELECT * FROM ref_catalog_imports ORDER BY created DESC LIMIT ?')
    .bind(Math.min(Math.max(limit, 1), 100))
    .all<RefCatalogImportRecord>();
  return rows.results || [];
}

function matchCatalogProvider(entry: CatalogImportEntry, providers: RefProvider[]) {
  const extCode = (entry.external_code || '').trim().toLowerCase();
  const entrySlug = normalizeSlug(entry.name);
  const entryName = entry.name.trim().toLowerCase();
  return providers.find(
    (p) =>
      (extCode && p.external_code && p.external_code.trim().toLowerCase() === extCode) ||
      p.slug === entrySlug ||
      p.name.trim().toLowerCase() === entryName,
  );
}

function matchCatalogCategory(categoryLabel: string | undefined, categories: RefCategory[]) {
  const label = (categoryLabel || '').trim();
  if (!label) return undefined;
  const slug = normalizeSlug(label);
  const lower = label.toLowerCase();
  return categories.find(
    (c) =>
      c.slug === slug ||
      normalizeSlug(c.name_fr) === slug ||
      c.name_fr.toLowerCase() === lower ||
      (c.name_ar && c.name_ar === label),
  );
}

export async function previewCatalogImport(
  database: D1Database,
  input: { entries: CatalogImportEntry[] },
): Promise<CatalogImportPreviewReport> {
  const taxonomy = await getTaxonomy(database, true);
  const seenKeys = new Map<string, number>();
  const newCategoriesSet = new Set<string>();
  const items: CatalogImportPreviewItem[] = [];

  for (let index = 0; index < input.entries.length; index++) {
    const entry = input.entries[index];
    const dedupKey = (entry.external_code || '').trim().toLowerCase() || normalizeSlug(entry.name);
    const duplicateOfIndex = seenKeys.has(dedupKey) ? seenKeys.get(dedupKey)! : null;
    if (duplicateOfIndex === null) seenKeys.set(dedupKey, index);

    const matchedCat = matchCatalogCategory(entry.category, taxonomy.categories);
    if (entry.category && entry.category.trim() && !matchedCat) {
      newCategoriesSet.add(entry.category.trim());
    }

    const matchedProv = matchCatalogProvider(entry, taxonomy.providers);
    const status: CatalogImportPreviewItem['status'] =
      duplicateOfIndex !== null ? 'duplicate_in_file' : matchedProv ? 'update' : 'new';

    items.push({
      index,
      entry,
      status,
      matchedProviderId: matchedProv?.id || null,
      matchedProviderName: matchedProv?.name || null,
      matchedCategoryId: matchedCat?.id || null,
      willCreateCategory: Boolean(entry.category && entry.category.trim() && !matchedCat),
      duplicateOfIndex,
    });
  }

  return {
    totalRows: items.length,
    newCount: items.filter((i) => i.status === 'new').length,
    updateCount: items.filter((i) => i.status === 'update').length,
    duplicatesInFileCount: items.filter((i) => i.status === 'duplicate_in_file').length,
    newCategories: Array.from(newCategoriesSet),
    items,
  };
}

export async function commitCatalogImport(
  database: D1Database,
  input: {
    source: RefCatalogSource;
    filename: string;
    fileFormat: 'xlsx' | 'csv' | 'json';
    createUnknownCategories: boolean;
    updateExisting: boolean;
    markMissingInactive: boolean;
    entries: CatalogImportEntry[];
  },
  actor: RefActor,
) {
  if (!referencesPermission(actor, 'admin_taxonomy')) {
    throw new ApiInputError('Gestion du catalogue réservée à l’administrateur.', 403);
  }
  const preview = await previewCatalogImport(database, { entries: input.entries });
  const taxonomy = await getTaxonomy(database, true);
  const categoryByKey = new Map<string, string>();
  for (const cat of taxonomy.categories) {
    categoryByKey.set(cat.slug, cat.id);
    categoryByKey.set(cat.name_fr.toLowerCase(), cat.id);
  }

  const now = new Date().toISOString();
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  let deactivatedCount = 0;
  const createdCategories: string[] = [];
  const touchedProviderIds = new Set<string>();

  for (const item of preview.items) {
    if (item.status === 'duplicate_in_file') {
      skippedCount++;
      continue;
    }

    let categoryId = item.matchedCategoryId;
    const catName = (item.entry.category || '').trim();
    if (!categoryId && catName) {
      const catLookup = normalizeSlug(catName);
      if (categoryByKey.has(catLookup)) {
        categoryId = categoryByKey.get(catLookup)!;
      } else if (input.createUnknownCategories) {
        const createdCat = await upsertCategory(database, { nameFr: catName, isActive: true });
        if (createdCat) {
          categoryId = createdCat.id;
          categoryByKey.set(createdCat.slug, createdCat.id);
          categoryByKey.set(createdCat.name_fr.toLowerCase(), createdCat.id);
          createdCategories.push(createdCat.name_fr);
        }
      }
    }

    if (item.matchedProviderId) {
      touchedProviderIds.add(item.matchedProviderId);
      if (!input.updateExisting) {
        skippedCount++;
        continue;
      }
      await upsertProvider(database, {
        id: item.matchedProviderId,
        categoryId,
        name: item.entry.name,
        subcategory: item.entry.subcategory || '',
        serviceType: item.entry.service_type || '',
        logoUrl: item.entry.logo_url || '',
        fieldsTemplate: item.entry.fields_template || [],
        catalogSource: input.source,
        verifiedAt: item.entry.verified_at || now,
        externalCode: item.entry.external_code || '',
        website: item.entry.website || '',
        isActive: item.entry.is_active !== false,
      });
      updatedCount++;
    } else {
      const createdProv = await upsertProvider(database, {
        categoryId,
        name: item.entry.name,
        subcategory: item.entry.subcategory || '',
        serviceType: item.entry.service_type || '',
        logoUrl: item.entry.logo_url || '',
        fieldsTemplate: item.entry.fields_template || [],
        catalogSource: input.source,
        verifiedAt: item.entry.verified_at || (input.source === 'riad_m2t' ? now : null),
        externalCode: item.entry.external_code || '',
        website: item.entry.website || '',
        isActive: item.entry.is_active !== false,
      });
      if (createdProv) touchedProviderIds.add(createdProv.id);
      createdCount++;
    }
  }

  if (input.markMissingInactive) {
    for (const existingProv of taxonomy.providers) {
      if (
        existingProv.catalog_source === input.source &&
        existingProv.is_active === 1 &&
        !touchedProviderIds.has(existingProv.id)
      ) {
        await database
          .prepare('UPDATE ref_providers SET is_active=0, updated=? WHERE id=?')
          .bind(now, existingProv.id)
          .run();
        deactivatedCount++;
      }
    }
  }

  const importId = crypto.randomUUID();
  await database
    .prepare(
      `INSERT INTO ref_catalog_imports(
        id,source,filename,file_format,total_rows,created_count,updated_count,skipped_count,actor_id,created
      ) VALUES(?,?,?,?,?,?,?,?,?,?)`,
    )
    .bind(
      importId,
      input.source,
      input.filename.slice(0, 120) || 'catalogue',
      input.fileFormat,
      preview.totalRows,
      createdCount,
      updatedCount,
      skippedCount,
      actor.id,
      now,
    )
    .run();

  return {
    ok: true,
    importId,
    createdCount,
    updatedCount,
    skippedCount,
    deactivatedCount,
    createdCategories,
  };
}

export async function exportProviderCatalogJson(database: D1Database) {
  const taxonomy = await getTaxonomy(database, true);
  const categoryNameById = new Map(taxonomy.categories.map((c) => [c.id, c.name_fr]));
  const hasRiadM2t = taxonomy.providers.some((p) => p.catalog_source === 'riad_m2t');

  return {
    format: 'soralink_provider_catalog' as const,
    version: '1.0' as const,
    exported_at: new Date().toISOString(),
    riad_m2t_count: taxonomy.providers.filter((p) => p.catalog_source === 'riad_m2t').length,
    verified_riad_import_present: hasRiadM2t,
    providers: taxonomy.providers.map((p) => ({
      external_code: p.external_code || '',
      name: p.name,
      category: p.category_id ? categoryNameById.get(p.category_id) || '' : '',
      subcategory: p.subcategory || '',
      service_type: p.service_type || '',
      logo_url: p.logo_url || '',
      website: p.website || '',
      catalog_source: p.catalog_source || 'manual',
      verified_at: p.verified_at || null,
      is_active: p.is_active === 1,
      fields_template: parseFieldsTemplate(p.fields_template_json),
    })),
  };
}

export async function upsertContractType(
  database: D1Database,
  input: {
    id?: string | null;
    categoryId?: string | null;
    nameFr: string;
    nameAr?: string;
    isActive?: boolean;
  },
) {
  const now = new Date().toISOString();
  const baseSlug = normalizeSlug(input.nameFr) || 'contrat';
  if (input.id) {
    await database
      .prepare(
        'UPDATE ref_contract_types SET category_id=?, name_fr=?, name_ar=?, is_active=? WHERE id=?',
      )
      .bind(
        input.categoryId || null,
        input.nameFr.trim(),
        (input.nameAr || '').trim(),
        input.isActive === false ? 0 : 1,
        input.id,
      )
      .run();
    return database
      .prepare('SELECT * FROM ref_contract_types WHERE id=?')
      .bind(input.id)
      .first<RefContractType>();
  }
  const existingSlug = await database
    .prepare('SELECT id FROM ref_contract_types WHERE slug=?')
    .bind(baseSlug)
    .first();
  const id = crypto.randomUUID();
  const slug = existingSlug ? `${baseSlug}-${id.slice(0, 6)}` : baseSlug;
  await database
    .prepare(
      'INSERT INTO ref_contract_types(id,category_id,slug,name_fr,name_ar,is_active,created) VALUES(?,?,?,?,?,?,?)',
    )
    .bind(
      id,
      input.categoryId || null,
      slug,
      input.nameFr.trim(),
      (input.nameAr || '').trim(),
      input.isActive === false ? 0 : 1,
      now,
    )
    .run();
  return database
    .prepare('SELECT * FROM ref_contract_types WHERE id=?')
    .bind(id)
    .first<RefContractType>();
}

export async function upsertFieldDefinition(
  database: D1Database,
  input: {
    id?: string | null;
    scopeType: 'global' | 'category' | 'provider' | 'contract_type';
    scopeId?: string;
    fieldKey: string;
    labelFr: string;
    labelAr?: string;
    fieldType: string;
    isRequired?: boolean;
    sortOrder?: number;
    isActive?: boolean;
  },
) {
  const key = normalizeFieldKey(input.fieldKey);
  const scopeId = (input.scopeId || '').trim();
  if (input.id) {
    await database
      .prepare(
        'UPDATE ref_field_definitions SET scope_type=?, scope_id=?, field_key=?, label_fr=?, label_ar=?, field_type=?, is_required=?, sort_order=?, is_active=? WHERE id=?',
      )
      .bind(
        input.scopeType,
        scopeId,
        key,
        input.labelFr.trim(),
        (input.labelAr || '').trim(),
        input.fieldType,
        input.isRequired ? 1 : 0,
        input.sortOrder ?? 100,
        input.isActive === false ? 0 : 1,
        input.id,
      )
      .run();
    return database
      .prepare('SELECT * FROM ref_field_definitions WHERE id=?')
      .bind(input.id)
      .first<RefFieldDefinition>();
  }
  const existing = await database
    .prepare(
      'SELECT id FROM ref_field_definitions WHERE scope_type=? AND scope_id=? AND field_key=?',
    )
    .bind(input.scopeType, scopeId, key)
    .first<{ id: string }>();
  if (existing) {
    return upsertFieldDefinition(database, { ...input, id: existing.id });
  }
  const id = crypto.randomUUID();
  await database
    .prepare(
      'INSERT INTO ref_field_definitions(id,scope_type,scope_id,field_key,label_fr,label_ar,field_type,is_required,sort_order,is_active,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    )
    .bind(
      id,
      input.scopeType,
      scopeId,
      key,
      input.labelFr.trim(),
      (input.labelAr || '').trim(),
      input.fieldType,
      input.isRequired ? 1 : 0,
      input.sortOrder ?? 100,
      input.isActive === false ? 0 : 1,
      new Date().toISOString(),
    )
    .run();
  return database
    .prepare('SELECT * FROM ref_field_definitions WHERE id=?')
    .bind(id)
    .first<RefFieldDefinition>();
}

export async function upsertContract(
  database: D1Database,
  input: {
    id?: string | null;
    clientId: string;
    categoryId?: string | null;
    categoryLabel?: string;
    subcategoryLabel?: string;
    providerId?: string | null;
    providerLabel?: string;
    contractTypeId?: string | null;
    contractTypeLabel?: string;
    contractName: string;
    fields: Record<string, string>;
    fieldLabels?: Record<string, string>;
    notes?: string;
    source?: 'manual' | 'gemini_invoice' | 'json_import';
    validationStatus?: 'verified' | 'to_review';
    clientEditable?: boolean;
  },
  actor: RefActor,
) {
  const client = await database
    .prepare('SELECT * FROM ref_clients WHERE id=?')
    .bind(input.clientId)
    .first<RefClient>();
  if (!client) throw new ApiInputError('Dossier client introuvable.', 404);

  let categoryLabel = (input.categoryLabel || '').trim();
  if (input.categoryId) {
    const cat = await database
      .prepare('SELECT name_fr FROM ref_categories WHERE id=?')
      .bind(input.categoryId)
      .first<{ name_fr: string }>();
    if (cat?.name_fr) categoryLabel = cat.name_fr;
  }
  if (!categoryLabel) categoryLabel = 'Autres services';

  let providerLabel = (input.providerLabel || '').trim();
  if (input.providerId) {
    const prov = await database
      .prepare('SELECT name FROM ref_providers WHERE id=?')
      .bind(input.providerId)
      .first<{ name: string }>();
    if (prov?.name) providerLabel = prov.name;
  }

  let contractTypeLabel = (input.contractTypeLabel || '').trim();
  if (input.contractTypeId) {
    const ct = await database
      .prepare('SELECT name_fr FROM ref_contract_types WHERE id=?')
      .bind(input.contractTypeId)
      .first<{ name_fr: string }>();
    if (ct?.name_fr) contractTypeLabel = ct.name_fr;
  }

  const normalizedFields: Record<string, string> = {};
  const normalizedLabels: Record<string, string> = {};
  for (const [rawKey, rawVal] of Object.entries(input.fields)) {
    const key = normalizeFieldKey(rawKey);
    const val = String(rawVal || '').trim();
    if (!val) continue;
    normalizedFields[key] = val;
    if (input.fieldLabels?.[rawKey] || input.fieldLabels?.[key]) {
      normalizedLabels[key] = String(input.fieldLabels[rawKey] || input.fieldLabels[key]).trim();
    }
  }
  const fingerprint = computeContractFingerprint({
    category: categoryLabel,
    provider: providerLabel,
    contractName: input.contractName,
    fields: normalizedFields,
  });
  const now = new Date().toISOString();

  if (input.id) {
    const existing = await database
      .prepare('SELECT * FROM ref_contracts WHERE id=? AND client_id=?')
      .bind(input.id, input.clientId)
      .first<RefContract>();
    if (!existing) throw new ApiInputError('Contrat introuvable.', 404);
    if (!referencesPermission(actor, 'write', existing, client)) {
      throw new ApiInputError('Modification non autorisée.', 403);
    }
    await database
      .prepare(
        'UPDATE ref_contracts SET category_id=?, category_label=?, subcategory_label=?, provider_id=?, provider_label=?, contract_type_id=?, contract_type_label=?, contract_name=?, fields_json=?, field_labels_json=?, notes=?, source=?, validation_status=?, client_editable=?, fingerprint=?, updated=? WHERE id=?',
      )
      .bind(
        actor.role === 'admin' ? (input.categoryId ?? existing.category_id) : existing.category_id,
        actor.role === 'admin' ? categoryLabel : existing.category_label,
        actor.role === 'admin' ? (input.subcategoryLabel || '').trim() : existing.subcategory_label,
        actor.role === 'admin' ? (input.providerId ?? existing.provider_id) : existing.provider_id,
        actor.role === 'admin' ? providerLabel : existing.provider_label,
        actor.role === 'admin'
          ? (input.contractTypeId ?? existing.contract_type_id)
          : existing.contract_type_id,
        actor.role === 'admin' ? contractTypeLabel : existing.contract_type_label,
        input.contractName.trim(),
        JSON.stringify(normalizedFields),
        JSON.stringify(normalizedLabels),
        (input.notes || '').trim(),
        actor.role === 'admin' ? input.source || existing.source : existing.source,
        actor.role === 'admin'
          ? input.validationStatus || existing.validation_status
          : existing.validation_status,
        actor.role === 'admin'
          ? input.clientEditable === undefined
            ? existing.client_editable
            : input.clientEditable
              ? 1
              : 0
          : existing.client_editable,
        fingerprint,
        now,
        existing.id,
      )
      .run();

    await recordHistory(database, {
      clientId: client.id,
      entityType: 'contract',
      entityId: existing.id,
      action: 'update',
      actor,
      summary: `Modification du contrat « ${input.contractName.trim()} »`,
      diff: { before: parseJsonRecord(existing.fields_json), after: normalizedFields },
    });
    return database
      .prepare('SELECT * FROM ref_contracts WHERE id=?')
      .bind(existing.id)
      .first<RefContract>();
  }

  if (actor.role !== 'admin') {
    throw new ApiInputError('Seul l’administrateur peut créer ce contrat.', 403);
  }
  const id = crypto.randomUUID();
  await database
    .prepare(
      'INSERT INTO ref_contracts(id,client_id,category_id,category_label,subcategory_label,provider_id,provider_label,contract_type_id,contract_type_label,contract_name,fields_json,field_labels_json,notes,source,validation_status,client_editable,status,fingerprint,created_by,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    )
    .bind(
      id,
      client.id,
      input.categoryId || null,
      categoryLabel,
      (input.subcategoryLabel || '').trim(),
      input.providerId || null,
      providerLabel,
      input.contractTypeId || null,
      contractTypeLabel,
      input.contractName.trim(),
      JSON.stringify(normalizedFields),
      JSON.stringify(normalizedLabels),
      (input.notes || '').trim(),
      input.source || 'manual',
      input.validationStatus || 'verified',
      input.clientEditable ? 1 : 0,
      'active',
      fingerprint,
      actor.id,
      now,
      now,
    )
    .run();

  await touchProviderUsage(database, input.providerId);
  await recordHistory(database, {
    clientId: client.id,
    entityType: 'contract',
    entityId: id,
    action: 'create',
    actor,
    summary: `Ajout du contrat « ${input.contractName.trim()} » (${categoryLabel})`,
    diff: { fields: normalizedFields },
  });
  return database.prepare('SELECT * FROM ref_contracts WHERE id=?').bind(id).first<RefContract>();
}

export async function archiveOrDeleteContract(
  database: D1Database,
  contractId: string,
  mode: 'archive' | 'restore' | 'delete',
  actor: RefActor,
  clientScopeId?: string,
) {
  const existing = await database
    .prepare('SELECT * FROM ref_contracts WHERE id=?')
    .bind(contractId)
    .first<RefContract>();
  if (!existing) throw new ApiInputError('Contrat introuvable.', 404);
  if (
    !referencesPermission(actor, 'write', existing, { id: clientScopeId || existing.client_id })
  ) {
    throw new ApiInputError('Opération non autorisée sur ce contrat.', 403);
  }
  const now = new Date().toISOString();
  if (mode === 'delete') {
    await database.prepare('DELETE FROM ref_contracts WHERE id=?').bind(existing.id).run();
    await recordHistory(database, {
      clientId: existing.client_id,
      entityType: 'contract',
      entityId: existing.id,
      action: 'delete',
      actor,
      summary: `Suppression du contrat « ${existing.contract_name} »`,
    });
    return { ok: true };
  }
  const nextStatus = mode === 'archive' ? 'archived' : 'active';
  await database
    .prepare('UPDATE ref_contracts SET status=?, updated=? WHERE id=?')
    .bind(nextStatus, now, existing.id)
    .run();
  await recordHistory(database, {
    clientId: existing.client_id,
    entityType: 'contract',
    entityId: existing.id,
    action: mode === 'archive' ? 'archive' : 'update',
    actor,
    summary:
      mode === 'archive'
        ? `Archivage du contrat « ${existing.contract_name} »`
        : `Restauration du contrat « ${existing.contract_name} »`,
  });
  return database
    .prepare('SELECT * FROM ref_contracts WHERE id=?')
    .bind(existing.id)
    .first<RefContract>();
}

export async function previewJsonImport(
  database: D1Database,
  clientId: string,
  rawPayload: unknown,
): Promise<ImportPreviewReport> {
  const client = await database
    .prepare('SELECT id FROM ref_clients WHERE id=?')
    .bind(clientId)
    .first<{ id: string }>();
  if (!client) throw new ApiInputError('Dossier client introuvable.', 404);

  const parsed = referencesJsonImportSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new ApiInputError(first?.message || 'Fichier JSON invalide.');
  }

  const taxonomy = await getTaxonomy(database, true);
  const existingContracts = await database
    .prepare(
      "SELECT id, contract_name, fingerprint FROM ref_contracts WHERE client_id=? AND status='active'",
    )
    .bind(clientId)
    .all<{ id: string; contract_name: string; fingerprint: string }>();

  const existingByFp = new Map<string, { id: string; contract_name: string }>();
  for (const row of existingContracts.results || []) {
    if (row.fingerprint) existingByFp.set(row.fingerprint, row);
  }

  const knownFieldKeys = new Set(taxonomy.fieldDefinitions.map((f) => f.field_key));
  const newCategoriesSet = new Set<string>();
  const newProvidersMap = new Map<string, string>();
  const newFieldsMap = new Map<string, string>();
  const batchFingerprints = new Map<string, number>();

  const items: ImportPreviewRecord[] = parsed.data.records.map((record, index) => {
    const catSlug = normalizeSlug(record.category);
    const matchedCat = taxonomy.categories.find(
      (c) =>
        c.slug === catSlug ||
        normalizeSlug(c.name_fr) === catSlug ||
        c.name_fr.toLowerCase() === record.category.toLowerCase() ||
        (c.name_ar && c.name_ar === record.category),
    );
    const provName = (record.provider || '').trim();
    const provSlug = normalizeSlug(provName);
    const matchedProv = provName
      ? taxonomy.providers.find(
          (p) =>
            p.slug === provSlug ||
            p.name.toLowerCase() === provName.toLowerCase() ||
            (p.external_code && p.external_code.toLowerCase() === provName.toLowerCase()),
        )
      : undefined;

    const providerSuggestions =
      !matchedProv && taxonomy.providers.length > 0
        ? taxonomy.providers
            .map((p) => {
              let score = 0;
              const pName = p.name.toLowerCase();
              const rawLower = provName.toLowerCase();
              if (matchedCat && p.category_id === matchedCat.id) score += 2;
              if (provName) {
                if (p.slug === provSlug || pName === rawLower) score += 10;
                else if (pName.includes(rawLower) || rawLower.includes(pName)) score += 5;
                else {
                  const tokens = rawLower.split(/\s+/).filter((t) => t.length >= 3);
                  score += tokens.filter((t) => pName.includes(t)).length * 2;
                }
              }
              return { p, score };
            })
            .filter((entry) => entry.score > 0)
            .sort((a, b) => b.score - a.score || b.p.usage_count - a.p.usage_count)
            .slice(0, 5)
            .map((entry) => ({
              id: entry.p.id,
              name: entry.p.name,
              catalog_source: entry.p.catalog_source,
            }))
        : [];

    if (!matchedCat) newCategoriesSet.add(record.category);
    if (provName && !matchedProv) newProvidersMap.set(provName.toLowerCase(), record.category);

    const unknownFields: Array<{ key: string; label: string }> = [];
    const missingFields = new Set(record.missing_fields || []);
    for (const [rawKey, rawValue] of Object.entries(record.fields)) {
      const key = normalizeFieldKey(rawKey);
      if (!String(rawValue || '').trim()) missingFields.add(key);
      if (!knownFieldKeys.has(key)) {
        const label = record.field_labels?.[rawKey] || humanizeFieldKey(key);
        unknownFields.push({ key, label });
        if (!newFieldsMap.has(key)) newFieldsMap.set(key, label);
      }
    }

    const uncertainFields = detectUncertainFields(record.fields, record.uncertain_fields);
    const fingerprint = computeContractFingerprint({
      category: matchedCat ? matchedCat.name_fr : record.category,
      provider: matchedProv ? matchedProv.name : provName,
      contractName: record.contract_name,
      fields: record.fields,
    });
    const dupExisting = existingByFp.get(fingerprint);
    const dupBatch = batchFingerprints.get(fingerprint) ?? null;
    if (dupBatch === null) batchFingerprints.set(fingerprint, index);

    return {
      index,
      record,
      matchedCategoryId: matchedCat?.id || null,
      matchedCategoryLabel: matchedCat ? matchedCat.name_fr : record.category,
      willCreateCategory: !matchedCat,
      matchedProviderId: matchedProv?.id || null,
      matchedProviderName: matchedProv ? matchedProv.name : provName,
      willCreateProvider: !!provName && !matchedProv,
      unknownFields,
      providerSuggestions,
      missingFields: Array.from(missingFields),
      uncertainFields,
      duplicateContractId: dupExisting?.id || null,
      duplicateContractName: dupExisting?.contract_name || null,
      duplicateInBatchIndex: dupBatch,
      fingerprint,
    };
  });

  return {
    format: 'soralink_references',
    version: '1.0',
    totalRecords: items.length,
    validRecords: items.length,
    duplicatesCount: items.filter((i) => i.duplicateContractId || i.duplicateInBatchIndex !== null)
      .length,
    missingCount: items.filter((i) => i.missingFields.length > 0).length,
    uncertainCount: items.filter((i) => i.uncertainFields.length > 0).length,
    newCategories: Array.from(newCategoriesSet),
    newProviders: Array.from(newProvidersMap.entries()).map(([k, category]) => ({
      name:
        parsed.data.records.find((r) => (r.provider || '').trim().toLowerCase() === k)?.provider ||
        k,
      category,
    })),
    newFields: Array.from(newFieldsMap.entries()).map(([key, label]) => ({ key, label })),
    items,
  };
}

export async function commitJsonImport(
  database: D1Database,
  input: {
    clientId: string;
    createUnknownCategories: boolean;
    createUnknownProviders: boolean;
    createUnknownFields: boolean;
    skipDuplicates: boolean;
    clientEditable: boolean;
    records: SoraLinkReferenceRecord[];
  },
  actor: RefActor,
) {
  if (!referencesPermission(actor, 'import_json')) {
    throw new ApiInputError('Importation réservée à l’administrateur.', 403);
  }
  const preview = await previewJsonImport(database, input.clientId, {
    format: 'soralink_references',
    version: '1.0',
    records: input.records,
  });

  const createdCategories: string[] = [];
  const createdProviders: string[] = [];
  const createdFields: string[] = [];
  const categoryIdByLabel = new Map<string, string>();
  const providerIdByLabel = new Map<string, string>();
  const taxonomy = await getTaxonomy(database, true);
  const knownFields = new Set(taxonomy.fieldDefinitions.map((f) => f.field_key));

  let createdCount = 0;
  let skippedDuplicates = 0;

  for (const item of preview.items) {
    if (input.skipDuplicates && (item.duplicateContractId || item.duplicateInBatchIndex !== null)) {
      skippedDuplicates++;
      continue;
    }

    let categoryId = item.matchedCategoryId;
    if (!categoryId && input.createUnknownCategories) {
      const catKey = item.record.category.toLowerCase();
      if (categoryIdByLabel.has(catKey)) {
        categoryId = categoryIdByLabel.get(catKey)!;
      } else {
        const createdCat = await upsertCategory(database, {
          nameFr: item.record.category,
          isActive: true,
        });
        if (createdCat) {
          categoryId = createdCat.id;
          categoryIdByLabel.set(catKey, createdCat.id);
          createdCategories.push(createdCat.name_fr);
        }
      }
    }

    let providerId = item.matchedProviderId;
    const provName = (item.record.provider || '').trim();
    if (provName && !providerId && input.createUnknownProviders) {
      const provKey = provName.toLowerCase();
      if (providerIdByLabel.has(provKey)) {
        providerId = providerIdByLabel.get(provKey)!;
      } else {
        const createdProv = await upsertProvider(database, {
          categoryId,
          name: provName,
          catalogSource: 'custom',
          isActive: true,
        });
        if (createdProv) {
          providerId = createdProv.id;
          providerIdByLabel.set(provKey, createdProv.id);
          createdProviders.push(createdProv.name);
        }
      }
    }

    if (input.createUnknownFields) {
      for (const unk of item.unknownFields) {
        if (!knownFields.has(unk.key)) {
          await upsertFieldDefinition(database, {
            scopeType: 'global',
            scopeId: '',
            fieldKey: unk.key,
            labelFr: unk.label,
            fieldType: 'text',
            isActive: true,
          });
          knownFields.add(unk.key);
          createdFields.push(unk.label);
        }
      }
    }

    await upsertContract(
      database,
      {
        clientId: input.clientId,
        categoryId,
        categoryLabel: item.matchedCategoryLabel,
        subcategoryLabel: item.record.subcategory || '',
        providerId,
        providerLabel: provName,
        contractTypeLabel: item.record.contract_type || '',
        contractName: item.record.contract_name,
        fields: item.record.fields,
        fieldLabels: item.record.field_labels || {},
        notes: item.record.notes || '',
        source: item.record.source || 'gemini_invoice',
        validationStatus: item.record.validation_status || 'to_review',
        clientEditable: input.clientEditable,
      },
      actor,
    );
    createdCount++;
  }

  await recordHistory(database, {
    clientId: input.clientId,
    entityType: 'import',
    entityId: input.clientId,
    action: 'import_json',
    actor,
    summary: `Import JSON : ${createdCount} contrat(s) ajouté(s), ${skippedDuplicates} doublon(s) ignoré(s)`,
    diff: { createdCount, skippedDuplicates, createdCategories, createdProviders, createdFields },
  });

  return {
    ok: true,
    createdCount,
    skippedDuplicates,
    createdCategories,
    createdProviders,
    createdFields,
  };
}

export async function exportClientReferencesJson(
  database: D1Database,
  clientId: string,
): Promise<SoraLinkReferencesDocument> {
  const client = await database
    .prepare('SELECT * FROM ref_clients WHERE id=?')
    .bind(clientId)
    .first<RefClient>();
  if (!client) throw new ApiInputError('Dossier client introuvable.', 404);

  const contracts = await database
    .prepare(
      "SELECT * FROM ref_contracts WHERE client_id=? AND status='active' ORDER BY category_label ASC, contract_name ASC",
    )
    .bind(clientId)
    .all<RefContract>();

  return {
    format: 'soralink_references',
    version: '1.0',
    exported_at: new Date().toISOString(),
    client: {
      full_name: client.full_name,
      phone: client.phone,
      account_email: client.account_email,
    },
    records: (contracts.results || []).map((c) => ({
      category: c.category_label,
      ...(c.subcategory_label ? { subcategory: c.subcategory_label } : {}),
      provider: c.provider_label || '',
      ...(c.contract_type_label ? { contract_type: c.contract_type_label } : {}),
      contract_name: c.contract_name,
      fields: parseJsonRecord(c.fields_json),
      field_labels: parseJsonRecord(c.field_labels_json),
      ...(c.notes ? { notes: c.notes } : {}),
      source: c.source,
      validation_status: c.validation_status,
    })),
  };
}

export async function readReferencesByQrToken(database: D1Database, token: string) {
  if (!isValidQrTokenFormat(token)) return null;
  const row = await database
    .prepare(
      `SELECT t.id AS qr_id, t.token, c.id AS client_id, c.client_type, c.full_name, c.company_name, c.city
       FROM ref_qr_tokens t
       JOIN ref_clients c ON c.id=t.client_id
       WHERE t.token=? AND t.status='active' AND c.status='active'
       LIMIT 1`,
    )
    .bind(token.trim())
    .first<{
      qr_id: string;
      token: string;
      client_id: string;
      client_type: RefClientType;
      full_name: string;
      company_name: string;
      city: string;
    }>();
  if (!row) return null;

  await database
    .prepare('UPDATE ref_qr_tokens SET last_used_at=? WHERE id=?')
    .bind(new Date().toISOString(), row.qr_id)
    .run();

  const [contracts, taxonomy] = await Promise.all([
    database
      .prepare(
        "SELECT id, category_id, category_label, subcategory_label, provider_label, contract_type_label, contract_name, fields_json, field_labels_json, notes, validation_status, updated FROM ref_contracts WHERE client_id=? AND status='active' ORDER BY category_label ASC, contract_name ASC",
      )
      .bind(row.client_id)
      .all<RefContract>(),
    getTaxonomy(database, false),
  ]);

  return {
    client: {
      fullName: row.full_name,
      companyName: row.company_name,
      clientType: row.client_type,
      city: row.city,
    },
    contracts: contracts.results || [],
    fieldDefinitions: taxonomy.fieldDefinitions,
    categories: taxonomy.categories,
  };
}
