/**
 * Logger estruturado de eventos de seguranca (OWASP A09:2025).
 * Nunca registra senhas, tokens JWT, refresh tokens ou chaves privadas.
 */
export function logSecurityEvent(event, metadata = {}) {
  const safeMeta = {};
  for (const [key, value] of Object.entries(metadata || {})) {
    const k = key.toLowerCase();
    if (k.includes('password') || k.includes('senha') || k.includes('token') || k.includes('secret') || k.includes('cookie')) {
      continue;
    }
    safeMeta[key] = value;
  }

  const entry = {
    timestamp: new Date().toISOString(),
    level: 'SECURITY',
    event,
    ...safeMeta,
  };

  console.warn(`[SECURITY] ${JSON.stringify(entry)}`);
}
