'use strict';
/**
 * Utilitários de segurança compartilhados pelas funções serverless.
 * Observação: o controle de requisições em memória é "melhor esforço" em
 * ambientes serverless (cada instância tem sua própria memória). Para limites
 * rígidos, use também o firewall/rate limiting da hospedagem.
 */

const crypto = require('crypto');
const net = require('net');

const MAX_BUCKETS = 5000;
const MAX_BODY_BYTES = 64 * 1024;
const buckets = new Map();

/** Agrupa IPv6 por /64: um único cliente costuma controlar a faixa inteira. */
function normalizeIp(value) {
  const ip = String(value || '').trim();
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1];
  if (!net.isIPv6(ip)) return net.isIPv4(ip) ? ip : '';
  const [head, tail] = ip.split('%')[0].split('::');
  const a = head ? head.split(':') : [];
  const b = tail ? tail.split(':') : [];
  const groups = tail === undefined ? a : [...a, ...Array(Math.max(8 - a.length - b.length, 0)).fill('0'), ...b];
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')}::/64`;
}

/**
 * IP do visitante. Os dois primeiros cabeçalhos são definidos pela borda da
 * Vercel. Em X-Forwarded-For vale o ÚLTIMO endereço (o que o proxy anexou);
 * os anteriores podem ser forjados pelo cliente.
 */
function clientIp(req) {
  const h = req.headers;
  const candidates = [
    h['x-vercel-forwarded-for'], h['x-real-ip'], h['x-forwarded-for'],
    req.socket && req.socket.remoteAddress,
  ];
  for (const c of candidates) {
    const ip = normalizeIp(String(c || '').split(',').pop());
    if (ip) return ip;
  }
  return 'desconhecido';
}

/** Retorna { ok, retryAfter } — janela deslizante simples por chave. */
function rateLimit(key, { max, windowMs }) {
  const now = Date.now();
  const previous = buckets.get(key);
  const arr = (previous ? previous.hits : []).filter((t) => now - t < windowMs);
  if (arr.length >= max) {
    buckets.set(key, { hits: arr, windowMs });
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - arr[0])) / 1000) };
  }
  arr.push(now);
  buckets.set(key, { hits: arr, windowMs });
  if (buckets.size > MAX_BUCKETS) {
    // Cada chave expira pela própria janela; se ainda sobrar, descarta as mais antigas.
    for (const [k, v] of buckets) if (!v.hits.some((t) => now - t < v.windowMs)) buckets.delete(k);
    for (const k of buckets.keys()) {
      if (buckets.size <= MAX_BUCKETS * 0.8) break;
      if (k !== key) buckets.delete(k);
    }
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

/**
 * Com ALLOWED_ORIGINS definida, exige Origin correspondente. Sem ela, recusa
 * chamadas de navegador vindas de outro site (Origin diferente do próprio host).
 */
function originAllowed(req) {
  const list = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
  const origin = String(req.headers.origin || '');
  if (list.length) return list.includes(origin);
  if (!origin) return true;
  let host;
  try { host = new URL(origin).host; } catch (_) { return false; }
  return Boolean(host) && [req.headers.host, req.headers['x-forwarded-host']].includes(host);
}

/**
 * Compara o tipo exato. Procurar "application/json" em qualquer posição aceitaria
 * "text/plain; x=application/json", que o navegador envia a outro site sem preflight.
 */
function isJson(req) {
  return String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() === 'application/json';
}

function bodyTooLarge(req, max = MAX_BODY_BYTES) {
  return Number(req.headers['content-length']) > max;
}

function readJsonBody(req) {
  let body;
  try {
    body = req.body; // na Vercel, ler um JSON inválido lança exceção
    if (typeof body === 'string') body = JSON.parse(body);
  } catch (_) { return null; }
  return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
}

/** Remove caracteres de controle e normaliza espaços. */
function clean(text) {
  return String(text)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\r+\n/g, '\n')
    .trim();
}

/** Chave de assinatura do chat; sem segredo próprio, deriva da chave da API (HMAC é irreversível). */
function signingKey() {
  const secret = process.env.CHAT_SIGNING_SECRET || process.env.ANTHROPIC_API_KEY || '';
  return crypto.createHmac('sha256', secret).update('lks-chat-historico-v1').digest();
}

/** Assina a resposta da IA junto com o assistente e a pergunta que a originou. */
function signReply(assistant, question, reply) {
  return crypto.createHmac('sha256', signingKey())
    .update(JSON.stringify([assistant, question, reply])).digest('base64url');
}

function validReply(assistant, question, reply, sig) {
  if (typeof sig !== 'string') return false;
  const expected = Buffer.from(signReply(assistant, question, reply));
  const received = Buffer.from(sig);
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

module.exports = {
  clientIp, rateLimit, resetRateLimits, setCommonHeaders, sendError,
  originAllowed, isJson, bodyTooLarge, readJsonBody, clean, signReply, validReply,
};
