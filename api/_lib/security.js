'use strict';
/**
 * Utilitários de segurança compartilhados pelas funções serverless.
 * Observação: o controle de requisições em memória é "melhor esforço" em
 * ambientes serverless (cada instância tem sua própria memória). Para limites
 * rígidos, use também o firewall/rate limiting da hospedagem.
 */

const buckets = new Map();

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || (req.socket && req.socket.remoteAddress) || 'desconhecido';
}

/** Retorna { ok, retryAfter } — janela deslizante simples por chave. */
function rateLimit(key, { max, windowMs }) {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) {
    buckets.set(key, arr);
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - arr[0])) / 1000) };
  }
  arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  }
  return { ok: true, retryAfter: 0 };
}

function resetRateLimits() { buckets.clear(); }

function setCommonHeaders(res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
}

function sendError(res, status, code, message, extra) {
  if (extra && extra.retryAfter) res.setHeader('Retry-After', String(extra.retryAfter));
  return res.status(status).json({ error: { code, message } });
}

/** Se ALLOWED_ORIGINS estiver definida, exige Origin correspondente. */
function originAllowed(req) {
  const list = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!list.length) return true;
  const origin = String(req.headers.origin || '');
  return list.includes(origin);
}

function readJsonBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (_) { return null; }
  }
  return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
}

/** Remove caracteres de controle e normaliza espaços. */
function clean(text) {
  return String(text)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r\n/g, '\n')
    .trim();
}

module.exports = {
  clientIp, rateLimit, resetRateLimits, setCommonHeaders, sendError,
  originAllowed, readJsonBody, clean,
};
