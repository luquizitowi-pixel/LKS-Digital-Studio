'use strict';
/**
 * Utilitários de segurança compartilhados pelas funções serverless.
 * rateLimit() vale só para uma instância: é a primeira peneira, barata, que poupa o banco de rajadas.
 * O limite de verdade da IA está no banco: veja controle.js.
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
 * Quem está na frente deste servidor. É escolha de quem instala, nunca do pedido: só o cabeçalho que a própria
 * borda escreve (e sobrescreve, se o visitante mandar um igual) diz o endereço dele.
 *   vercel      a borda da Vercel escreve estes três; em X-Forwarded-For vale o ÚLTIMO endereço
 *   cloudflare  a borda da Cloudflare escreve CF-Connecting-IP; os da Vercel ali seriam forjados e são ignorados
 *   nenhum      sem borda conhecida: vale o endereço da conexão
 */
const PROXIES = { vercel: ['x-vercel-forwarded-for', 'x-real-ip', 'x-forwarded-for'], cloudflare: ['cf-connecting-ip'], nenhum: [] };
function proxy() {
  const name = String(process.env.LKS_PROXY || 'vercel').trim();
  return Object.prototype.hasOwnProperty.call(PROXIES, name) ? name : 'nenhum';
}
function clientIp(req) {
  const name = proxy(), candidates = PROXIES[name].map((h) => req.headers[h]);
  /* na Cloudflare não existe conexão direta: sem o cabeçalho dela, todos dividem o mesmo limite */
  if (name !== 'cloudflare') candidates.push(req.socket && req.socket.remoteAddress);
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

/** O tamanho declarado é conferido pelo servidor HTTP. Sem ele (envio em pedaços), mede o que chegou. */
function bodyTooLarge(req, max = MAX_BODY_BYTES) {
  const declared = req.headers['content-length'];
  if (declared !== undefined) return !(Number(declared) <= max);
  try { return req.body !== undefined && Buffer.byteLength(typeof req.body === 'string' ? req.body : JSON.stringify(req.body)) > max; } catch (_) { return false; }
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

/** Segredo das assinaturas; sem um próprio, deriva de uma chave que já é secreta (HMAC é irreversível). */
let processSecret = ''; /* sorteado no primeiro uso: a Cloudflare não deixa sortear enquanto o código carrega */
const drawn = () => processSecret || (processSecret = crypto.randomBytes(32).toString('hex'));
const signingSecret = () => process.env.CHAT_SIGNING_SECRET || process.env.ANTHROPIC_API_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || drawn();
const signingKey = () => crypto.createHmac('sha256', signingSecret()).update('lks-chat-historico-v1').digest();
/** Assinatura para um uso só: a de um assunto nunca vale para outro. */
function sign(subject, value) {
  const key = crypto.createHmac('sha256', signingSecret()).update(`lks-${subject}-v1`).digest();
  return crypto.createHmac('sha256', key).update(value).digest('base64url');
}
function sameSign(sent, subject, value) {
  const a = Buffer.from(String(sent)), b = Buffer.from(sign(subject, value));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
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
  proxy, clientIp, sign, sameSign, rateLimit, resetRateLimits, setCommonHeaders, sendError,
  originAllowed, isJson, bodyTooLarge, readJsonBody, clean, signReply, validReply,
};
