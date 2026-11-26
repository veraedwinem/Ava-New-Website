export async function verifyTurnstile(token: unknown, secret: string | undefined, hostname: string, request = fetch, action = 'event_registration'): Promise<'valid' | 'invalid' | 'unavailable'> {
  if (!secret) return 'unavailable';
  if (typeof token !== 'string' || !token.trim() || token.length > 2048) return 'invalid';
  try {
    const response = await request('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return 'unavailable';
    const result = await response.json();
    if (result?.['error-codes']?.some((code: string) => ['missing-input-secret', 'invalid-input-secret', 'internal-error'].includes(code))) return 'unavailable';
    return result?.success === true && result.action === action && result.hostname === hostname ? 'valid' : 'invalid';
  } catch { return 'unavailable'; }
}
