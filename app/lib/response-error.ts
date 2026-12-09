type LocalizedMessage = { fr: string; ar: string };

function serverText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

// Motif renvoyé par le serveur (`errorAr` en darija, `error` sinon), avec repli localisé.
export function failureMessage(body: unknown, ar: boolean, fallback: LocalizedMessage): string {
  const data = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const message = ar ? serverText(data.errorAr) || serverText(data.error) : serverText(data.error);
  return message || (ar ? fallback.ar : fallback.fr);
}

export async function responseErrorMessage(
  response: Response,
  ar: boolean,
  fallback: LocalizedMessage,
): Promise<string> {
  const body = await response.json().catch(() => null);
  return failureMessage(body, ar, fallback);
}

// Message d'une erreur levée par l'application ; un échec réseau (TypeError) ou une erreur vide reçoit le repli.
export function thrownMessage(error: unknown, ar: boolean, fallback: LocalizedMessage): string {
  const failure = error && typeof error === 'object' ? (error as Record<string, unknown>) : {};
  const message = failure.name === 'Error' ? serverText(failure.message) : '';
  return message || (ar ? fallback.ar : fallback.fr);
}
