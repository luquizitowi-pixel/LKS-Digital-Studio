/**
 * Hospedagem dos sites dos clientes da LKS: um Worker da Cloudflare e um bucket R2.
 *
 * Chaves no bucket
 *   hosts/<endereço>.json              para onde cada endereço aponta: { state, site, release, rev }
 *   sites/<site>/releases/<id>.json    lista conferida dos arquivos de uma publicação
 *   sites/<site>/files/<sha256>.<ext>  arquivos, com o nome tirado do próprio conteúdo
 *   assets/<site>/<sha256>.<ext>       fotos enviadas pelo cliente, ainda não publicadas
 *   usage/<dia>/<site>/<parte>.json    acessos e bytes medidos
 *
 * Publicar é gravar arquivos novos e só depois trocar o ponteiro: uma falha no meio não toca no site que está no ar.
 * Nada enviado por cliente é executado aqui: o Worker só lê e devolve arquivos.
 */
const TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp',
  woff: 'font/woff', woff2: 'font/woff2', otf: 'font/otf',
};
const SAFE = {
  'X-LKS': 'sites', /* é assim que o servidor da LKS confere se um endereço chega até aqui */
  'Content-Security-Policy': "default-src 'none'; img-src 'self' https://images.pexels.com; style-src 'self'; script-src 'self'; font-src 'self'; frame-src https://www.youtube-nocookie.com; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Strict-Transport-Security': 'max-age=31536000',
};
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FILE = /^[0-9a-f]{64}\.(?:html|css|js|svg|png|jpg|webp|woff2?|otf)$/;
const HOST = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/;
const MAX_FILE = 8 * 1024 * 1024;
const POINTER_MS = 5000;

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': TYPES.js.replace('text/javascript', 'application/json'), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const fail = (status, code) => json({ error: code }, status);

async function sameSecret(a, b) {
  if (!a || !b) return false;
  const hash = async (v) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
async function readJson(bucket, key) {
  const object = await bucket.get(key);
  return object ? object.json() : null;
}
async function listAll(bucket, prefix) {
  const out = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor });
    out.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return out;
}
async function removeAll(bucket, keys) {
  for (let i = 0; i < keys.length; i += 500) await bucket.delete(keys.slice(i, i + 500));
  return keys.length;
}

/* ---------- Endereços públicos ---------- */
const pointers = new Map();
async function pointer(env, host) {
  const known = pointers.get(host);
  if (known && Date.now() - known.at < POINTER_MS) return known.value;
  const value = HOST.test(host) ? await readJson(env.BUCKET, `hosts/${host}.json`) : null;
  if (pointers.size > 2000) pointers.clear();
  pointers.set(host, { at: Date.now(), value });
  return value;
}
function notice(status, title, text) {
  const body = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head><body><main><h1>${title}</h1><p>${text}</p></main></body></html>`;
  return new Response(body, { status, headers: { ...SAFE, 'Content-Type': TYPES.html, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
/** Entrega um arquivo de uma publicação. Só sai o que está na lista conferida dela. */
async function serve(env, request, site, release, path) {
  const index = path === '/' || path === '/index.html';
  let name = null;
  if (index) {
    const manifest = await readJson(env.BUCKET, `sites/${site}/releases/${release}.json`);
    name = manifest && manifest.index;
  } else {
    const match = /^\/a\/([^/]+)$/.exec(path);
    name = match && FILE.test(match[1]) && !match[1].endsWith('.html') ? match[1] : null;
  }
  if (!name) return notice(404, 'Página não encontrada', 'Confira o endereço e tente de novo.');
  const etag = `"${name.slice(0, 32)}"`;
  const headers = {
    ...SAFE, ETag: etag, 'Content-Type': TYPES[name.split('.').pop()],
    /* o nome muda quando o conteúdo muda: os arquivos podem ficar guardados, a página nunca */
    'Cache-Control': index ? 'no-cache' : 'public, max-age=31536000, immutable',
  };
  if (index) headers['X-LKS-Release'] = release;
  if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers });
  const object = await env.BUCKET.get(`sites/${site}/files/${name}`);
  if (!object) return notice(404, 'Página não encontrada', 'Confira o endereço e tente de novo.');
  headers['Content-Length'] = String(object.size);
  return new Response(request.method === 'HEAD' ? null : object.body, { headers });
}

/* ---------- Medição de uso ---------- */
/* Soma na memória e grava em blocos: no máximo uma gravação a cada 20 s por site. */
const usage = new Map();
function measure(env, ctx, site, bytes) {
  const entry = usage.get(site);
  if (entry) { entry.requests += 1; entry.bytes += bytes; return; }
  usage.set(site, { requests: 1, bytes });
  ctx.waitUntil((async () => {
    await new Promise((resolve) => { setTimeout(resolve, Number(env.USAGE_FLUSH_MS) || 20000); });
    const total = usage.get(site);
    usage.delete(site);
    await env.BUCKET.put(`usage/${new Date().toISOString().slice(0, 10)}/${site}/${crypto.randomUUID()}.json`, JSON.stringify(total));
  })());
}

async function visit(request, env, ctx, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Método não permitido', { status: 405, headers: { ...SAFE, Allow: 'GET, HEAD' } });
  const target = await pointer(env, url.hostname);
  if (!target || target.state === 'off') return notice(404, 'Site não encontrado', 'Não há nenhum site publicado neste endereço.');
  if (target.state === 'suspended') return notice(503, 'Site temporariamente indisponível', 'Se este site é seu, entre na sua conta da LKS Digital Studio para ver o motivo.');
  if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { headers: { ...SAFE, 'Content-Type': 'text/plain; charset=utf-8' } });
  const response = await serve(env, request, target.site, target.release, url.pathname);
  measure(env, ctx, target.site, request.method === 'HEAD' || response.status !== 200 ? 0 : Number(response.headers.get('Content-Length')) || 0);
  return response;
}

/* ---------- Administração, só para o servidor da LKS ---------- */
async function admin(request, env, url) {
  const sent = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  if (!(await sameSecret(sent, env.ADMIN_TOKEN))) return fail(401, 'unauthorized');
  const bucket = env.BUCKET, method = request.method;
  const [area, a, b, c] = url.pathname.slice('/_lks/'.length).split('/').map(decodeURIComponent);

  if (area === 'health') return json({ ok: true });

  if (area === 'host' && HOST.test(a || '')) {
    const key = `hosts/${a}.json`;
    if (method === 'GET') return json(await readJson(bucket, key));
    if (method !== 'PUT') return fail(405, 'method');
    const next = await request.json().catch(() => null);
    if (!next || !['live', 'suspended', 'off'].includes(next.state) || !Number.isSafeInteger(next.rev) || !ID.test(next.site || '')) return fail(400, 'invalid');
    if (next.state === 'live' && !(ID.test(next.release || '') && await bucket.head(`sites/${next.site}/releases/${next.release}.json`))) return fail(409, 'release_missing');
    const value = { state: next.state, site: next.site, release: next.release || null, rev: next.rev };
    /* rev só cresce: uma ordem atrasada nunca desfaz uma mais nova. */
    for (let i = 0; i < 4; i++) {
      const old = await bucket.get(key);
      const before = old ? await old.json() : null;
      /* Endereço de outro site só muda de dono depois de desligado. */
      if (before && before.site !== next.site && before.state !== 'off') return fail(409, 'host_taken');
      if (before && before.site === next.site && before.rev > next.rev) return json({ ok: true, stale: true, current: before });
      const saved = await bucket.put(key, JSON.stringify(value), { onlyIf: old ? { etagMatches: old.etag } : { etagDoesNotMatch: '*' } });
      if (saved) { pointers.delete(a); return json({ ok: true, current: value }); }
    }
    return fail(409, 'busy');
  }

  if (area === 'asset' && ID.test(a || '') && FILE.test(b || '')) {
    const key = `assets/${a}/${b}`;
    if (method === 'PUT') return store(request, bucket, key, b);
    if (method === 'DELETE') { await bucket.delete(key); return json({ ok: true }); }
    const object = await bucket.get(key);
    return object ? new Response(object.body, { headers: { 'Content-Type': TYPES[b.split('.').pop()], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } }) : fail(404, 'missing');
  }

  if (area === 'site' && ID.test(a || '')) {
    if (b === 'file' && FILE.test(c || '') && method === 'PUT') return store(request, bucket, `sites/${a}/files/${c}`, c);
    if (b === 'use-asset' && FILE.test(c || '') && method === 'POST') {
      const from = await bucket.get(`assets/${a}/${c}`);
      if (!from) return fail(404, 'asset_missing');
      const saved = await bucket.put(`sites/${a}/files/${c}`, from.body, { sha256: c.slice(0, 64) });
      return json({ ok: true, bytes: saved.size });
    }
    if (b === 'release' && ID.test(c || '')) {
      if (method === 'PUT') {
        const body = await request.json().catch(() => null);
        const files = body && Array.isArray(body.files) ? body.files : [];
        if (!files.length || files.length > 200 || !files.every((f) => FILE.test(f)) || !files.includes(body.index) || !body.index.endsWith('.html')) return fail(400, 'invalid');
        const found = await Promise.all(files.map((f) => bucket.head(`sites/${a}/files/${f}`)));
        const missing = files.filter((_, i) => !found[i]);
        if (missing.length) return json({ error: 'files_missing', missing }, 409);
        const manifest = { index: body.index, files, bytes: found.reduce((n, f) => n + f.size, 0), at: new Date().toISOString() };
        await bucket.put(`sites/${a}/releases/${c}.json`, JSON.stringify(manifest));
        return json({ ok: true, release: c, files: files.length, bytes: manifest.bytes });
      }
      /* Vê a publicação pelo mesmo caminho dos visitantes, antes de trocar o endereço. */
      if (method === 'GET') return serve(env, request, a, c, url.searchParams.get('path') || '/');
    }
    if (b === 'clean' && method === 'POST') {
      const body = await request.json().catch(() => null);
      const keep = new Set(body && Array.isArray(body.keep) ? body.keep : []);
      const releases = await listAll(bucket, `sites/${a}/releases/`), used = new Set(), drop = [];
      for (const r of releases) {
        const id = r.key.split('/').pop().slice(0, -5);
        if (keep.has(id)) (await readJson(bucket, r.key)).files.forEach((f) => used.add(f));
        else drop.push(r.key);
      }
      const files = await listAll(bucket, `sites/${a}/files/`);
      /* Arquivo recente sem lista pode ser de uma publicação em andamento. */
      const old = Date.now() - (Number.isFinite(body && body.graceMs) ? body.graceMs : 3600e3);
      drop.push(...files.filter((f) => !used.has(f.key.split('/').pop()) && f.uploaded.getTime() <= old).map((f) => f.key));
      return json({ ok: true, removed: await removeAll(bucket, drop) });
    }
    if (b === 'storage' && method === 'GET') {
      const all = [...await listAll(bucket, `sites/${a}/`), ...await listAll(bucket, `assets/${a}/`)];
      return json({ bytes: all.reduce((n, o) => n + o.size, 0), objects: all.length });
    }
    if (!b && method === 'DELETE') {
      const all = [...await listAll(bucket, `sites/${a}/`), ...await listAll(bucket, `assets/${a}/`)];
      return json({ ok: true, removed: await removeAll(bucket, all.map((o) => o.key)) });
    }
  }

  /* Soma as medições de um dia. O dia pode ser lido de novo: os blocos viram um só por site. */
  if (area === 'usage' && /^\d{4}-\d\d-\d\d$/.test(a || '') && method === 'GET') {
    const sites = {}, groups = {};
    for (const o of await listAll(bucket, `usage/${a}/`)) (groups[o.key.split('/')[2]] ||= []).push(o.key);
    for (const [site, keys] of Object.entries(groups)) {
      const parts = await Promise.all(keys.map((k) => readJson(bucket, k)));
      sites[site] = parts.filter(Boolean).reduce((t, p) => ({ requests: t.requests + p.requests, bytes: t.bytes + p.bytes }), { requests: 0, bytes: 0 });
      if (keys.length > 50 && a < new Date().toISOString().slice(0, 10)) {
        await bucket.put(`usage/${a}/${site}/total.json`, JSON.stringify(sites[site]));
        await removeAll(bucket, keys.filter((k) => !k.endsWith('/total.json')));
      }
    }
    return json({ day: a, sites });
  }
  return fail(404, 'unknown');
}
/** O R2 confere o sha256 ao gravar: arquivo corrompido no caminho é recusado. */
async function store(request, bucket, key, name) {
  if (Number(request.headers.get('Content-Length')) > MAX_FILE) return fail(413, 'too_large');
  const body = await request.arrayBuffer();
  if (!body.byteLength || body.byteLength > MAX_FILE) return fail(413, 'too_large');
  try { await bucket.put(key, body, { sha256: name.slice(0, 64) }); } catch (e) { return fail(422, 'checksum'); }
  return json({ ok: true, bytes: body.byteLength });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      /* A administração só existe no endereço próprio dela, nunca nos sites dos clientes. */
      if (url.hostname === env.ADMIN_HOST) return url.pathname.startsWith('/_lks/') ? await admin(request, env, url) : fail(404, 'unknown');
      return await visit(request, env, ctx, url);
    } catch (e) {
      console.error('hospedagem', e && e.message);
      return url.hostname === env.ADMIN_HOST ? fail(500, 'internal') : notice(500, 'Erro temporário', 'Tente de novo em alguns instantes.');
    }
  },
  /* A cada minuto acorda a fila da LKS: publicações, pagamentos, domínios e vencimentos. */
  async scheduled(event, env) {
    if (!env.LKS_URL || !env.CRON_SECRET) return;
    const response = await fetch(`${env.LKS_URL.replace(/\/$/, '')}/api/processar`, { method: 'POST', headers: { Authorization: `Bearer ${env.CRON_SECRET}` } });
    if (!response.ok) console.error('fila', response.status);
  },
};
