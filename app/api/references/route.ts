import { inputErrorResponse, readValidatedJSON } from '../../lib/api-validation';
import { REFERENCE_IMPORT_BYTES, referenceActionSchema } from '../../lib/references/model';
import {
  addCatalog,
  createEntry,
  deleteEntry,
  ensureAccessToken,
  exportReferences,
  importReferences,
  listEntries,
  readSettings,
  saveSettings,
  updateEntry,
} from '../../lib/references/store';
import { db, identity, json } from '../../lib/server';

export async function GET(req: Request) {
  try {
    const { user } = await identity();
    if (!user) return json({ error: 'Connexion requise' }, 401);
    const database = db();
    if (new URL(req.url).searchParams.get('export') === '1') {
      const document = await exportReferences(database, user.userId);
      return new Response(JSON.stringify(document, null, 2), {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="soralink-references.json"',
          'Cache-Control': 'no-store',
        },
      });
    }
    const now = new Date().toISOString();
    const [settings, entries, token] = await Promise.all([
      readSettings(database, user.userId),
      listEntries(database, user.userId),
      ensureAccessToken(database, user.userId, now),
    ]);
    return json({ settings, entries, token });
  } catch (error) {
    const invalid = inputErrorResponse(error);
    if (invalid) return invalid;
    return json({ error: 'Service temporairement indisponible' }, 503);
  }
}

export async function POST(req: Request) {
  try {
    if (req.headers.get('origin') !== new URL(req.url).origin)
      return json({ error: 'Accès refusé' }, 403);
    const { user } = await identity();
    if (!user) return json({ error: 'Connexion requise' }, 401);
    const body = await readValidatedJSON(req, referenceActionSchema, REFERENCE_IMPORT_BYTES);
    const database = db();
    const owner = user.userId;
    const now = new Date().toISOString();
    switch (body.action) {
      case 'saveSettings':
        return json({ settings: await saveSettings(database, owner, body.settings, now) });
      case 'createEntry':
        return json({ entry: await createEntry(database, owner, body.entry, now) }, 201);
      case 'updateEntry':
        return json({ entry: await updateEntry(database, owner, body.id, body.entry, now) });
      case 'deleteEntry':
        await deleteEntry(database, owner, body.id);
        return json({ ok: true });
      case 'addCatalog':
        return json({ settings: await addCatalog(database, owner, now) });
      case 'import':
        return json(
          await importReferences(database, owner, body.document, now, body.acceptToReview),
        );
    }
  } catch (error) {
    const invalid = inputErrorResponse(error);
    if (invalid) return invalid;
    return json({ error: 'Service temporairement indisponible' }, 503);
  }
}
