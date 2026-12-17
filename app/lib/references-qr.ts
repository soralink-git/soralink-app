const QR_TOKEN_RE = /^[a-zA-Z0-9_-]{32,128}$/;

export function generateOpaqueQrToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function isValidQrTokenFormat(token: unknown): token is string {
  return typeof token === 'string' && QR_TOKEN_RE.test(token.trim());
}

export function referencesQrPath(token: string): string {
  return '/r/' + encodeURIComponent(token.trim());
}

export function referencesQrUrl(origin: string, token: string): string {
  return new URL(referencesQrPath(token), origin).href;
}
