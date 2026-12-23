'use strict';
/**
 * O que muda de um servidor para outro: DNS e visita a um endereço público. O resto do código não sabe onde está rodando.
 * Na Vercel e no computador usa o Node. Na Cloudflare o Node não deixa escolher o servidor de DNS nem o endereço da conexão,
 * então a consulta é feita por HTTPS e a visita por fetch.
 */
const net = require('net');
const env = (name) => String(process.env[name] || '').trim();
const workers = () => typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';

/* Duas listas: em uma só, o Node trata todo IPv4 como se estivesse em ::ffff:0:0/96. */
const blocked4 = new net.BlockList(), blocked6 = new net.BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]
  .forEach(([a, n]) => blocked4.addSubnet(a, n, 'ipv4'));
[['::', 96], ['::ffff:0:0', 96], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['2002::', 16]].forEach(([a, n]) => blocked6.addSubnet(a, n, 'ipv6'));
const isPublic = (ip) => (net.isIPv4(ip) ? !blocked4.check(ip, 'ipv4') : net.isIPv6(ip) && !blocked6.check(ip, 'ipv6'));

/* Destino que não respondeu: o Node lança erro, a Cloudflare devolve uma página com um destes números. Aqui os dois viram o mesmo motivo. */
const EDGE = { 520: 'ECONNRESET', 521: 'ECONNREFUSED', 522: 'TIMEOUT', 523: 'EHOSTUNREACH', 524: 'TIMEOUT', 525: 'EPROTO', 526: 'CERT', 530: 'ENOTFOUND' };
const unreachable = (response) => EDGE[response.status] || '';

/* ---------- DNS ---------- */
const TYPES = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28 };
/** Lista vazia quer dizer "não existe". DNS com defeito é erro: os dois casos nunca se confundem. */
async function dnsOverHttps(host, type) {
  let data;
  try {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, { headers: { Accept: 'application/dns-json' }, signal: AbortSignal.timeout(8000) });
    data = r.ok ? await r.json() : null;
  } catch (_) { data = null; }
  if (!data || ![0, 3].includes(data.Status)) throw Object.assign(new Error('dns'), { code: 'ESERVFAIL' });
  return (data.Status === 3 ? [] : data.Answer || []).filter((a) => a.type === TYPES[type]).map((a) => String(a.data));
}
const pieces = (v) => (v.match(/"((?:[^"\\]|\\.)*)"/g) || [`"${v}"`]).map((p) => p.slice(1, -1).replace(/\\(.)/g, '$1'));
function resolver() {
  if (workers()) return { resolveTxt: async (h) => (await dnsOverHttps(h, 'TXT')).map(pieces), resolveCname: (h) => dnsOverHttps(h, 'CNAME'), resolveNs: (h) => dnsOverHttps(h, 'NS'), resolveMx: (h) => dnsOverHttps(h, 'MX') };
  const r = new (require('dns').promises.Resolver)({ timeout: 4000, tries: 2 });
  if (env('LKS_DNS_SERVER')) r.setServers([env('LKS_DNS_SERVER')]);
  return r;
}

/* ---------- Visita ---------- */
const HEADERS = { 'User-Agent': 'LKS-Verificador/1.0', 'Cache-Control': 'no-cache' }, MAX = 3e6;
const literal = (url) => net.isIP(new URL(url).hostname.replace(/^\[|\]$/g, '')) && !env('LKS_SITES_RESOLVE');

/* A conferência é feita na hora de conectar: trocar o DNS no meio do caminho não adianta. */
function lookup(host, options, done) {
  const fixed = env('LKS_SITES_RESOLVE'); /* só para testes e desenvolvimento local */
  if (fixed) return options.all ? done(null, [{ address: fixed, family: 4 }]) : done(null, fixed, 4);
  return require('dns').lookup(host, { all: true }, (error, list) => {
    if (error) return done(error);
    if (!list.length || !list.every((a) => isPublic(a.address))) return done(Object.assign(new Error('endereço interno'), { code: 'EPRIVATE' }));
    return options.all ? done(null, list) : done(null, list[0].address, list[0].family);
  });
}
function visitNode(url, timeout) {
  return new Promise((resolve) => {
    const req = require(new URL(url).protocol === 'https:' ? 'https' : 'http').get(url, { lookup, agent: false, timeout, headers: HEADERS }, (res) => {
      const parts = [];
      let size = 0;
      res.on('data', (c) => { size += c.length; if (size > MAX) { req.destroy(); resolve({ error: 'TOO_BIG' }); } else parts.push(c); });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(parts) }));
    });
    const limit = setTimeout(() => { req.destroy(); resolve({ error: 'TIMEOUT' }); }, timeout + 2000);
    req.on('timeout', () => { req.destroy(); resolve({ error: 'TIMEOUT' }); });
    req.on('error', (e) => resolve({ error: e.code || 'ERROR' }));
    req.on('close', () => clearTimeout(limit));
  });
}
/* Não existe rede interna em um Worker, e a borda da Cloudflare ainda recusa endereços internos na hora de conectar.
   A consulta antes serve para dar o mesmo motivo que o Node daria. */
async function visitWorkers(url, timeout) {
  const host = new URL(url).hostname;
  try {
    /* Nos endereços da própria LKS não há o que conferir, e cada consulta gasta uma das 50 chamadas do plano grátis. */
    if (!env('LKS_SITES_RESOLVE') && !(env('LKS_SITES_DOMAIN') && host.endsWith(`.${env('LKS_SITES_DOMAIN')}`))) {
      const list = (await Promise.all([dnsOverHttps(host, 'A'), dnsOverHttps(host, 'AAAA')])).flat();
      if (!list.length) return { error: 'ENOTFOUND' };
      if (!list.every(isPublic)) return { error: 'EPRIVATE' };
    }
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(timeout + 2000), headers: HEADERS }), parts = [], gone = unreachable(res);
    if (gone) return { error: gone };
    let size = 0;
    if (res.body) for await (const c of res.body) { size += c.length; if (size > MAX) return { error: 'TOO_BIG' }; parts.push(c); }
    return { status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.concat(parts) };
  } catch (e) { return { error: e.name === 'TimeoutError' ? 'TIMEOUT' : typeof e.code === 'string' ? e.code : 'ERROR' }; }
}
/** Abre um endereço como um visitante. Só vale IP público; não segue redirecionamentos; lê no máximo 3 MB. Devolve { status, headers, body } ou { error }. */
async function visit(url, timeout = 8000) {
  if (literal(url)) return { error: 'EPRIVATE' };
  return workers() ? visitWorkers(url, timeout) : visitNode(url, timeout);
}
module.exports = { visit, isPublic, resolver, workers, unreachable };
