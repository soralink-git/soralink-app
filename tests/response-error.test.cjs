const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { load } = require('./ts-loader.cjs');
const { failureMessage, responseErrorMessage } = load(path.resolve('app/lib/response-error.ts'));

const fallback = { fr: 'Action impossible.', ar: 'ما قدرناش ندير هاد الشي.' };

test('failure message uses the server reason in the active language', () => {
  assert.equal(failureMessage({ error: 'taken', errorAr: 'خداوه' }, true, fallback), 'خداوه');
  assert.equal(
    failureMessage({ error: 'Adresse déjà prise' }, false, fallback),
    'Adresse déjà prise',
  );
  assert.equal(failureMessage({ error: 'taken' }, true, fallback), 'taken');
});

test('failure message falls back to a localized text when the server gives no reason', () => {
  assert.equal(failureMessage({}, false, fallback), 'Action impossible.');
  assert.equal(failureMessage({ error: '   ' }, false, fallback), 'Action impossible.');
  assert.equal(failureMessage(null, true, fallback), fallback.ar);
  assert.equal(failureMessage('texte brut', false, fallback), 'Action impossible.');
});

test('response error reads the JSON body and survives a non-JSON body', async () => {
  const json = new Response(JSON.stringify({ error: 'Fichier trop lourd' }), { status: 413 });
  assert.equal(await responseErrorMessage(json, false, fallback), 'Fichier trop lourd');
  const html = new Response('<html>413</html>', { status: 413 });
  assert.equal(await responseErrorMessage(html, false, fallback), 'Action impossible.');
});

test('thrown errors keep application messages and hide network failures', () => {
  const { thrownMessage } = load(path.resolve('app/lib/response-error.ts'));
  assert.equal(thrownMessage(new Error('Limite atteinte'), false, fallback), 'Limite atteinte');
  assert.equal(
    thrownMessage(new TypeError('Failed to fetch'), false, fallback),
    'Action impossible.',
  );
  assert.equal(thrownMessage(Error(), true, fallback), fallback.ar);
  assert.equal(thrownMessage(undefined, false, fallback), 'Action impossible.');
});
