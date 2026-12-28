'use strict';
/**
 * POST /api/photos { queries: ["fresh bread", ...] } -> { photos: [{src, alt, author, link} | null, ...] }
 * Busca fotografias licenciadas no Pexels, uma por termo e sem repetir. Sem PEXELS_API_KEY
 * ou em caso de falha devolve null: o site continua com as ilustrações.
 */
const S = require('./_lib/security');
const control = require('./_lib/controle');

const MAX_QUERIES = 24;
const TIMEOUT_MS = 8000;
const CACHE_MS = 24 * 60 * 60 * 1000;
const QUERY = /^[\p{L}\d][\p{L}\d ,'&-]{1,79}$/u;
const cache = new Map();

/** Só endereços do próprio Pexels chegam ao navegador. */
function onHost(value, host) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === host ? url : null;
  } catch (_) { return null; }
}

function readPhoto(raw) {
  const src = raw && raw.src && onHost(raw.src.original, 'images.pexels.com');
  const link = raw && onHost(raw.url, 'www.pexels.com');
  if (!src || !link) return null;
  /* Até 2400 px, sem passar do original: o site pede o tamanho certo para cada tela (js/site-renderer.js). */
  const width = Math.floor(Math.min(2400, raw.width || 1200, ((raw.height || 900) * 4) / 3));
  src.search = `?auto=compress&cs=tinysrgb&fit=crop&w=${width}&h=${Math.round(width * 0.75)}`;
  return {
    src: src.href, link: link.href,
    alt: S.clean(typeof raw.alt === 'string' ? raw.alt : '').slice(0, 160),
    author: S.clean(typeof raw.photographer === 'string' ? raw.photographer : '').slice(0, 80) || 'Pexels',
  };
}

async function search(query, key) {
  const saved = cache.get(query);
  if (saved && saved.until > Date.now()) return saved.list;
  const base = process.env.PEXELS_API_URL || 'https://api.pexels.com/v1/search';
  const response = await fetch(`${base}?per_page=8&orientation=landscape&query=${encodeURIComponent(query)}`, {
    headers: { Authorization: key }, signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`status ${response.status}`);
  const data = await response.json();
  const list = (Array.isArray(data.photos) ? data.photos : []).map(readPhoto).filter(Boolean);
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(query, { list, until: Date.now() + CACHE_MS });
  return list;
}

module.exports = async function handler(req, res) {
  S.setCommonHeaders(res);
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return S.sendError(res, 405, 'method_not_allowed', 'Método não permitido.');
  }
  if (!S.originAllowed(req)) return S.sendError(res, 403, 'forbidden_origin', 'Origem não autorizada.');
  if (!S.isJson(req)) return S.sendError(res, 415, 'unsupported_media_type', 'Envie os dados em JSON.');
  if (S.bodyTooLarge(req)) return S.sendError(res, 413, 'payload_too_large', 'Requisição grande demais.');

  const ip = S.clientIp(req);
  const burst = S.rateLimit(`photos:burst:${ip}`, { max: 4, windowMs: 60 * 1000 });
  const hourly = S.rateLimit(`photos:hour:${ip}`, { max: 20, windowMs: 60 * 60 * 1000 });
  if (!burst.ok || !hourly.ok) {
    return S.sendError(res, 429, 'rate_limited', 'Muitas buscas em pouco tempo.', { retryAfter: Math.max(burst.retryAfter, hourly.retryAfter) });
  }

  const body = S.readJsonBody(req);
  const queries = body && body.queries;
  if (!Array.isArray(queries) || !queries.length || queries.length > MAX_QUERIES || !queries.every((q) => typeof q === 'string' && QUERY.test(q))) {
    return S.sendError(res, 400, 'invalid_queries', 'Termos de busca inválidos.');
  }

  const key = process.env.PEXELS_API_KEY;
  if (key && !(await control.allowed(req, 'fotos', [{ max: 20, seconds: 3600 }, { max: 80, seconds: 86400 }]))) {
    return S.sendError(res, 429, 'rate_limited', 'Muitas buscas em pouco tempo.', { retryAfter: 3600 });
  }
  if (!key) return res.status(200).json({ photos: queries.map(() => null) });

  const terms = queries.map((q) => q.toLowerCase().trim());
  const lists = new Map();
  await Promise.all([...new Set(terms)].map(async (term) => {
    try {
      let list = await search(term, key);
      const words = term.split(' ');
      if (!list.length && words.length > 2) list = await search(words.slice(-2).join(' '), key); // termo específico demais
      lists.set(term, list);
    }
    catch (err) { console.error('[photos] falha na busca:', err && (err.name === 'Error' ? err.message : err.name)); lists.set(term, []); }
  }));
  const used = new Set();
  const photos = terms.map((term) => {
    const photo = lists.get(term).find((p) => !used.has(p.link)) || null;
    if (photo) used.add(photo.link);
    return photo;
  });
  return res.status(200).json({ photos });
};
