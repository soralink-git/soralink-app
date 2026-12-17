import { inputErrorResponse, readValidatedJSON, validateInput } from '../../../lib/api-validation';
import {
  adminReferencesActionSchema,
  adminReferencesQuerySchema,
} from '../../../lib/references-schema';
import {
  archiveOrDeleteContract,
  associateClientAccount,
  commitCatalogImport,
  commitJsonImport,
  createClientDossier,
  ensureClientQr,
  exportClientReferencesJson,
  exportProviderCatalogJson,
  getClientDossierDetail,
  getTaxonomy,
  listCatalogImports,
  listClientsForAdmin,
  previewCatalogImport,
  previewJsonImport,
  revokeClientQr,
  toggleProviderFavorite,
  updateClientDossier,
  upsertCategory,
  upsertContract,
  upsertContractType,
  upsertFieldDefinition,
  upsertProvider,
  type RefActor,
} from '../../../lib/references-service';
import { db, identity, json, log } from '../../../lib/server';

export async function GET(req: Request) {
  try {
    const { user, admin } = await identity();
    if (!user) return json({ error: 'Connexion requise', errorAr: 'خاصك تدخل للحساب.' }, 401);
    if (!admin) return json({ error: 'Accès refusé', errorAr: 'الولوج مرفوض.' }, 403);

    const url = new URL(req.url);
    const query = validateInput(adminReferencesQuerySchema, Object.fromEntries(url.searchParams));
    const database = db();

    if (query.view === 'export') {
      if (!query.clientId) return json({ error: 'Client requis.' }, 400);
      const doc = await exportClientReferencesJson(database, query.clientId);
      if (url.searchParams.get('download') === '1') {
        return new Response(JSON.stringify(doc, null, 2), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': `attachment; filename="soralink-references-${query.clientId.slice(0, 8)}.json"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      return json(doc);
    }

    if (query.view === 'client') {
      if (!query.clientId) return json({ error: 'Client requis.' }, 400);
      const [detail, taxonomy] = await Promise.all([
        getClientDossierDetail(database, query.clientId),
        getTaxonomy(database, true),
      ]);
      if (!detail) return json({ error: 'Dossier introuvable.' }, 404);
      return json({ ...detail, taxonomy });
    }

    if (query.view === 'catalog_export') {
      const catalog = await exportProviderCatalogJson(database);
      if (url.searchParams.get('download') === '1') {
        return new Response(JSON.stringify(catalog, null, 2), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': 'attachment; filename="soralink-catalogue-fournisseurs.json"',
            'Cache-Control': 'no-store',
          },
        });
      }
      return json(catalog);
    }

    if (query.view === 'taxonomy') {
      const [taxonomy, catalogImports] = await Promise.all([
        getTaxonomy(database, true),
        listCatalogImports(database, 20),
      ]);
      return json({ taxonomy, catalogImports });
    }

    if (query.view === 'history') {
      const rows = query.clientId
        ? await database
            .prepare('SELECT * FROM ref_history WHERE client_id=? ORDER BY created DESC LIMIT 150')
            .bind(query.clientId)
            .all()
        : await database
            .prepare(
              `SELECT h.*, c.full_name AS client_name
               FROM ref_history h
               LEFT JOIN ref_clients c ON c.id=h.client_id
               ORDER BY h.created DESC LIMIT 150`,
            )
            .all();
      return json({ history: rows.results || [] });
    }

    const [clients, taxonomy, catalogImports] = await Promise.all([
      listClientsForAdmin(database, query.search, query.includeArchived === '1'),
      getTaxonomy(database, true),
      listCatalogImports(database, 20),
    ]);
    return json({ clients, taxonomy, catalogImports });
  } catch (error) {
    const invalid = inputErrorResponse(error);
    if (invalid) return invalid;
    return json({ error: 'Service Mes Références indisponible.' }, 503);
  }
}

export async function POST(req: Request) {
  try {
    if (req.headers.get('origin') !== new URL(req.url).origin) {
      return json({ error: 'Accès refusé', errorAr: 'الولوج مرفوض.' }, 403);
    }
    const { user, admin } = await identity();
    if (!user || !admin) {
      return json({ error: 'Accès refusé', errorAr: 'الولوج مرفوض.' }, 403);
    }

    const body = await readValidatedJSON(req, adminReferencesActionSchema, 2_000_000);
    const database = db();
    const actor: RefActor = { id: user.userId, role: 'admin' };

    switch (body.action) {
      case 'create_client': {
        const res = await createClientDossier(database, body, actor);
        await log(user.email, 'ref_create_client', res.client.id);
        return json({ ok: true, ...res }, 201);
      }
      case 'update_client': {
        const client = await updateClientDossier(database, body, actor);
        await log(user.email, 'ref_update_client', body.clientId);
        return json({ ok: true, client });
      }
      case 'associate_account': {
        const client = await associateClientAccount(
          database,
          body.clientId,
          body.accountEmail,
          actor,
        );
        await log(user.email, 'ref_associate_account', body.clientId);
        return json({ ok: true, client });
      }
      case 'ensure_qr': {
        const qr = await ensureClientQr(database, body.clientId, actor);
        return json({ ok: true, qr });
      }
      case 'revoke_qr': {
        const qr = await revokeClientQr(
          database,
          body.clientId,
          actor,
          body.reason,
          body.regenerate,
        );
        await log(user.email, 'ref_revoke_qr', body.clientId);
        return json({ ok: true, qr });
      }
      case 'upsert_category': {
        const category = await upsertCategory(database, body);
        return json({ ok: true, category });
      }
      case 'toggle_category': {
        await database
          .prepare('UPDATE ref_categories SET is_active=?, updated=? WHERE id=?')
          .bind(body.isActive ? 1 : 0, new Date().toISOString(), body.id)
          .run();
        return json({ ok: true });
      }
      case 'upsert_provider': {
        const provider = await upsertProvider(database, body);
        return json({ ok: true, provider });
      }
      case 'toggle_provider': {
        await database
          .prepare('UPDATE ref_providers SET is_active=?, updated=? WHERE id=?')
          .bind(body.isActive ? 1 : 0, new Date().toISOString(), body.id)
          .run();
        return json({ ok: true });
      }
      case 'toggle_provider_favorite': {
        const provider = await toggleProviderFavorite(database, body.id, body.isFavorite);
        return json({ ok: true, provider });
      }
      case 'preview_catalog_import': {
        const preview = await previewCatalogImport(database, { entries: body.entries });
        return json({ ok: true, preview });
      }
      case 'commit_catalog_import': {
        const report = await commitCatalogImport(
          database,
          {
            source: body.source,
            filename: body.filename,
            fileFormat: body.fileFormat,
            createUnknownCategories: body.createUnknownCategories,
            updateExisting: body.updateExisting,
            markMissingInactive: body.markMissingInactive,
            entries: body.verifiedAt
              ? body.entries.map((entry) => ({
                  ...entry,
                  verified_at: entry.verified_at || body.verifiedAt,
                }))
              : body.entries,
          },
          actor,
        );
        await log(user.email, 'ref_commit_catalog', `${body.source}:${body.filename}`);
        return json(report);
      }
      case 'upsert_contract_type': {
        const contractType = await upsertContractType(database, body);
        return json({ ok: true, contractType });
      }
      case 'upsert_field_def': {
        const fieldDef = await upsertFieldDefinition(database, body);
        return json({ ok: true, fieldDef });
      }
      case 'toggle_field_def': {
        await database
          .prepare('UPDATE ref_field_definitions SET is_active=? WHERE id=?')
          .bind(body.isActive ? 1 : 0, body.id)
          .run();
        return json({ ok: true });
      }
      case 'upsert_contract': {
        const contract = await upsertContract(database, body, actor);
        return json({ ok: true, contract });
      }
      case 'archive_contract': {
        const contract = await archiveOrDeleteContract(
          database,
          body.id,
          body.archived ? 'archive' : 'restore',
          actor,
        );
        return json({ ok: true, contract });
      }
      case 'delete_contract': {
        await archiveOrDeleteContract(database, body.id, 'delete', actor);
        return json({ ok: true });
      }
      case 'preview_json_import': {
        const preview = await previewJsonImport(database, body.clientId, body.payload);
        return json({ ok: true, preview });
      }
      case 'commit_json_import': {
        const report = await commitJsonImport(database, body, actor);
        await log(user.email, 'ref_import_json', body.clientId);
        return json(report);
      }
    }
    return json({ error: 'Action inconnue.' }, 400);
  } catch (error) {
    const invalid = inputErrorResponse(error);
    if (invalid) return invalid;
    return json({ error: 'Enregistrement impossible. Réessayez.' }, 503);
  }
}
