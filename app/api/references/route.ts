import { inputErrorResponse, readValidatedJSON } from '../../lib/api-validation';
import { clientReferencesActionSchema } from '../../lib/references-schema';
import {
  archiveOrDeleteContract,
  createClientDossier,
  ensureClientQr,
  exportClientReferencesJson,
  getTaxonomy,
  resolveClientForUser,
  upsertContract,
  type RefActor,
} from '../../lib/references-service';
import type { RefContract, RefHistoryEntry } from '../../lib/references-types';
import { db, identity, json } from '../../lib/server';

export async function GET(req: Request) {
  try {
    const { user } = await identity();
    if (!user) {
      return json({ error: 'Connexion requise', errorAr: 'خاصك تدخل للحساب.' }, 401);
    }
    const database = db();
    const client = await resolveClientForUser(database, user);
    if (!client) {
      return json({
        client: null,
        qr: null,
        contracts: [],
        history: [],
        taxonomy: await getTaxonomy(database, false),
      });
    }

    const url = new URL(req.url);
    if (url.searchParams.get('export') === '1') {
      const doc = await exportClientReferencesJson(database, client.id);
      return new Response(JSON.stringify(doc, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="mes-references-soralink.json"',
          'Cache-Control': 'no-store',
        },
      });
    }

    const actor: RefActor = { id: user.userId, role: 'client' };
    const [qr, contracts, history, taxonomy] = await Promise.all([
      ensureClientQr(database, client.id, actor),
      database
        .prepare(
          'SELECT id, client_id, category_id, category_label, subcategory_label, provider_id, provider_label, contract_type_label, contract_name, fields_json, field_labels_json, notes, source, validation_status, client_editable, status, created, updated FROM ref_contracts WHERE client_id=? ORDER BY status ASC, category_label ASC, updated DESC',
        )
        .bind(client.id)
        .all<RefContract>(),
      database
        .prepare(
          'SELECT id, entity_type, action, summary, created FROM ref_history WHERE client_id=? ORDER BY created DESC LIMIT 40',
        )
        .bind(client.id)
        .all<RefHistoryEntry>(),
      getTaxonomy(database, false),
    ]);

    return json({
      client: {
        id: client.id,
        client_type: client.client_type,
        full_name: client.full_name,
        company_name: client.company_name,
        phone: client.phone,
        city: client.city,
        account_email: client.account_email,
        status: client.status,
      },
      qr: { token: qr.token, created_at: qr.created_at },
      contracts: contracts.results || [],
      history: history.results || [],
      taxonomy,
    });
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
    const { user } = await identity();
    if (!user) {
      return json({ error: 'Connexion requise', errorAr: 'خاصك تدخل للحساب.' }, 401);
    }

    const body = await readValidatedJSON(req, clientReferencesActionSchema, 100_000);
    const database = db();
    const actor: RefActor = { id: user.userId, role: 'client' };

    if (body.action === 'init_self') {
      const existing = await resolveClientForUser(database, user);
      if (existing) {
        const qr = await ensureClientQr(database, existing.id, actor);
        return json({ ok: true, client: existing, qr });
      }
      const created = await createClientDossier(
        database,
        {
          clientType: body.clientType,
          fullName: body.fullName,
          companyName: body.companyName,
          phone: body.phone,
          city: body.city,
          accountEmail: user.email,
          owner: user.userId,
        },
        actor,
      );
      return json({ ok: true, ...created }, 201);
    }

    const client = await resolveClientForUser(database, user);
    if (!client) {
      return json({ error: 'Aucun dossier Mes Références associé à ce compte.' }, 404);
    }

    if (body.action === 'update_contract') {
      const contract = await upsertContract(
        database,
        {
          id: body.id,
          clientId: client.id,
          contractName: body.contractName,
          fields: body.fields,
          fieldLabels: body.fieldLabels,
          notes: body.notes,
        },
        actor,
      );
      return json({ ok: true, contract });
    }

    if (body.action === 'archive_contract') {
      const contract = await archiveOrDeleteContract(
        database,
        body.id,
        body.archived ? 'archive' : 'restore',
        actor,
        client.id,
      );
      return json({ ok: true, contract });
    }

    if (body.action === 'delete_contract') {
      await archiveOrDeleteContract(database, body.id, 'delete', actor, client.id);
      return json({ ok: true });
    }

    return json({ error: 'Action inconnue.' }, 400);
  } catch (error) {
    const invalid = inputErrorResponse(error);
    if (invalid) return invalid;
    return json({ error: 'Opération impossible. Réessayez.' }, 503);
  }
}
