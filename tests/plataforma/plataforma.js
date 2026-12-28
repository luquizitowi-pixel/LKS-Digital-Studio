'use strict';
/** Plataforma completa para os testes: banco e login reais, hospedagem no motor da Cloudflare e a API da LKS em um servidor local. */
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const zlib = require('zlib');
const { start: startDb, freePort, totp } = require('./ambiente');
const mercado = require('./mercadopago-simulado');
const rede = require('./rede-simulada');
const ROOT = path.join(__dirname, '../..');
const TOKEN = 'token-da-hospedagem-de-teste', CRON = 'segredo-da-fila-de-teste', DOMAIN = 'sites.localhost';

/** PNG válido e diferente para cada cor */
function png(r, g, b, side = 8) {
  const crc = (d) => { let c = ~0; for (const x of d) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
  const part = (type, d) => { const body = Buffer.concat([Buffer.from(type), d]), out = Buffer.alloc(8); out.writeUInt32BE(d.length); out.writeUInt32BE(crc(body), 4); return Buffer.concat([out.subarray(0, 4), body, out.subarray(4)]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(side); head.writeUInt32BE(side, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.concat(Array(side).fill(Buffer.concat([Buffer.from([0]), ...Array(side).fill(Buffer.from([r, g, b]))])));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', zlib.deflateSync(rows)), part('IEND', Buffer.alloc(0))]);
}
const project = (title = 'Padaria Sol', extra = {}) => ({
  title, tagline: 'Pão quente todo dia', design: { style: 'organic', seed: 7, colors: { primary: '#7a3b12', secondary: '#a65e2e', accent: '#d79a2b', background: '#fffaf2', surface: '#f4e6cf' } },
  contact: { whatsapp: '14999998888' }, pages: [], logo: null, icon: null,
  sections: [{ type: 'hero', heading: 'Pão fresco em Bauru', body: 'Feito na hora.' }, { type: 'about', heading: 'Sobre nós', body: 'Desde 1990.' }], ...extra,
});

async function start({ env = {} } = {}) {
  const port = await freePort(), github = await rede.startGithub(), db = await startDb({ github: github.url }), hosting = await freePort(), stops = [github.stop];
  /* Porta na frente do motor da Cloudflare, para simular queda, lentidão e recusa da hospedagem */
  const { Miniflare, convertV4MiniflareOptions } = require(path.join(ROOT, 'hospedagem/node_modules/miniflare'));
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: [{ type: 'ESModule', path: 'worker.mjs', contents: fs.readFileSync(path.join(ROOT, 'hospedagem/worker.mjs'), 'utf8') }], compatibilityDate: '2026-08-01', d1Databases: ['BANCO'], bindings: { ADMIN_TOKEN: TOKEN, BACKUP_TOKEN: 'chave-que-so-le', ADMIN_HOST: '127.0.0.1', USAGE_FLUSH_MS: '300', LKS_API: `http://127.0.0.1:${port}` }, port: 0, host: '127.0.0.1' }));
  const inner = Number((await mf.ready).port), fault = { on: null, calls: 0, log: [] };
  const front = http.createServer((req, res) => {
    fault.log.push(`${req.method} ${req.url}`);
    const act = fault.on && fault.on(req);
    if (act) { fault.calls++; if (act === 'reset') return req.socket.destroy(); res.writeHead(act); return res.end('{"error":"teste"}'); }
    const out = http.request({ host: '127.0.0.1', port: inner, method: req.method, path: req.url, headers: req.headers, agent: false }, (up) => { res.writeHead(up.statusCode, up.headers); up.pipe(res); });
    out.on('error', () => res.destroy());
    req.pipe(out);
    return undefined;
  });
  await new Promise((r) => { front.listen(hosting, '127.0.0.1', r); });
  stops.push(async () => { front.closeAllConnections(); front.close(); await mf.dispose(); });
  const mp = await mercado.start(), dns = await rede.startDns(), cf = await rede.startCertificates(dns), mail = await rede.startEmail();
  stops.push(mp.stop, dns.stop, cf.stop, mail.stop);
  Object.assign(process.env, {
    SUPABASE_URL: db.url, SUPABASE_ANON_KEY: db.anon, SUPABASE_SERVICE_ROLE_KEY: db.service, LKS_HOSTING_URL: `http://127.0.0.1:${hosting}`, LKS_HOSTING_TOKEN: TOKEN,
    LKS_SITES_DOMAIN: DOMAIN, LKS_SITES_URL: `http://{host}:${hosting}`, LKS_SITES_RESOLVE: '127.0.0.1', LKS_CRON_SECRET: CRON, LKS_PUBLIC_URL: `http://localhost:${port}`, LKS_CHECK_MS: '9000',
    MP_API_URL: mp.url, MP_ACCESS_TOKEN: mp.TOKEN, MP_WEBHOOK_SECRET: mp.SECRET, LKS_DNS_SERVER: dns.address, LKS_CF_API_URL: cf.url, LKS_CF_API_TOKEN: cf.TOKEN, LKS_CF_ACCOUNT_ID: cf.ACCOUNT,
    RESEND_API_URL: mail.url, RESEND_API_KEY: mail.TOKEN, LKS_EMAIL_FROM: 'LKS Digital Studio <avisos@lks.teste>', ...env,
  });
  const server = await require('../../scripts/dev-server').start(port);
  stops.push(() => new Promise((r) => { server.closeAllConnections(); server.close(r); }));
  await require('../../api/_lib/publicacao').beat(); /* como se o Worker já tivesse acordado a fila */

  async function api(user, method, route, data) {
    const get = method === 'GET', r = await fetch(`http://localhost:${port}/api/${route}${get ? `?${new URLSearchParams(data)}` : ''}`, {
      method, headers: { ...(user ? { Authorization: `Bearer ${user.token}` } : {}), ...(get ? {} : { 'Content-Type': 'application/json' }) }, body: get ? undefined : JSON.stringify(data),
    });
    const body = Buffer.from(await r.arrayBuffer());
    let json = null;
    try { json = JSON.parse(body.toString()); } catch (_) { /* foto */ }
    return { status: r.status, json, body, headers: r.headers, code: json && json.error && json.error.code };
  }
  const visit = (host, where = '/') => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: hosting, path: where, agent: false, headers: { Host: `${host}:${hosting}` } }, (res) => { const p = []; res.on('data', (c) => p.push(c)).on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(p).toString() })); }).on('error', reject);
  });
  return {
    db, github, api, visit, fault, mp, dns, cf, mail, port, hosting, DOMAIN, CRON, mf,
    /* Abre o painel como a pessoa faria: cadastra o celular na primeira vez e digita o código. */
    async panel(who) {
      if (!who.secret) { const made = await api(who, 'POST', 'admin', { acao: 'codigo_novo' }); if (made.status !== 200) throw new Error(made.body.toString()); Object.assign(who, { secret: made.json.chave, factor: made.json.fator }); }
      db.sql("delete from public.lks_rate where key like 'codigo:%'"); /* o mesmo código serviria duas vezes em 30 segundos; quem testa isso é painel.test.js */
      const r = await api(who, 'POST', 'admin', { acao: 'codigo', codigo: totp(who.secret), fator: who.factor });
      if (r.status !== 200) throw new Error(r.body.toString());
      return Object.assign(who, { token: r.json.sessao.access_token, refresh: r.json.sessao.refresh_token });
    },
    host: (slug) => `${slug}.${DOMAIN}`,
    queue: async (secret = CRON) => { const r = await fetch(`http://localhost:${port}/api/processar`, { method: 'POST', headers: { Authorization: `Bearer ${secret}` } }); return { status: r.status, json: await r.json() }; },
    notify: async (id, options = {}) => {
      const r = await fetch(`http://localhost:${port}/api/pagamentos?origem=mercadopago&data.id=${id}&type=${options.type || 'payment'}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...mp.headers(id, options), ...(options.headers || {}) }, body: JSON.stringify({ type: 'payment', data: { id } }) });
      return { status: r.status, json: await r.json() };
    },
    /* Atalho só dos testes do motor: marca o plano como pago direto no banco */
    pay: (id, plan = 'mensal') => db.sql(`update public.lks_sites set status = case when status in ('nao_publicado','aguardando_pagamento') then 'pago' else status end, plan='mensal', setup_paid_at=now(), paid_until=now()+interval '1 month', domain_off=false, domain_until=${plan === 'dominio' ? "now()+interval '1 year'" : 'null'} where project_id='${id}'`),
    site: (id) => db.one(`select * from public.lks_sites where project_id='${id}'`),
    /* O dono troca os servidores DNS no serviço de registro. on = false: volta para os de lá. */
    point: (root, on = true) => { dns.zone[root] = { ...dns.zone[root], NS: on ? cf.NS : ['a.auto.dns.br', 'b.auto.dns.br'] }; },
    async stop() { for (const s of stops.reverse()) await s(); await db.stop(); },
  };
}
module.exports = { start, project, png, dataUrl: (b) => `data:image/png;base64,${b.toString('base64')}`, sha: (b) => crypto.createHash('sha256').update(b).digest('hex'), ROOT, fs };
