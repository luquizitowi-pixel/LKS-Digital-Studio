'use strict';
/**
 * Domínio próprio. A posse é provada por um registro TXT exclusivo do pedido, e o endereço precisa apontar para a LKS.
 * O certificado é emitido pela Cloudflare (Cloudflare for SaaS). Nada vai ao ar antes das duas conferências.
 */
const dns = require('dns').promises;
const net = require('net');
const { domainToASCII } = require('url');
const D = require('./plataforma');
const { visit } = require('./visita');

const configured = () => Boolean(D.env('LKS_CF_API_TOKEN') && D.env('LKS_CF_ZONE_ID') && D.env('LKS_SITES_DOMAIN'));
const target = () => D.env('LKS_DOMAIN_TARGET') || `dominios.${D.env('LKS_SITES_DOMAIN')}`;
const txtName = (host) => `_lks-verificacao.${host}`;

/* Terminações com duas partes: em "loja.com.br" o domínio registrado tem três nomes. */
const DOUBLE = new Set(('adm adv agr app arq art ato bio blog bmd cim cng cnt com coop des det dev ecn eco emp enf eng esp etc eti far flog fnd fot fst geo ggf gov imb ind inf jor jus lel log mat med mil mus net nom not ntr odo '
  + 'ong org ppg pro psc psi qsl rec rep seg slg social srv taxi tec teo tmp trd tur tv vet vlog wiki zlg').split(' '));
function normalize(raw) {
  let host = String(raw || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '');
  host = domainToASCII(host);
  const parts = host.split('.');
  if (!host || host.length > 240 || net.isIP(host) || parts.length < 2 || !parts.every((p) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(p)) || !/^[a-z]|^xn--/.test(parts.at(-1))) throw new D.AppError('domain_invalid');
  const lks = D.env('LKS_SITES_DOMAIN'), own = lks.split('.').slice(DOUBLE.has(lks.split('.').at(-2)) && lks.endsWith('.br') ? -3 : -2).join('.');
  if ([own, lks].some((d) => host === d || host.endsWith(`.${d}`)) || /(^|\.)(localhost|local|internal|test|example|invalid|onion|arpa)$/.test(host)) throw new D.AppError('domain_invalid');
  const suffix = parts.at(-1).length === 2 && parts.length > 2 && (parts.at(-1) === 'br' ? DOUBLE.has(parts.at(-2)) : ['com', 'co', 'net', 'org', 'gov', 'edu', 'ac'].includes(parts.at(-2))) ? 2 : 1;
  if (parts.length <= suffix || (parts.length === 2 && parts[1] === 'br' && DOUBLE.has(parts[0]))) throw new D.AppError('domain_invalid');
  /* O domínio "puro" não aceita CNAME na maioria dos provedores: o site fica no www. */
  return parts.length === suffix + 1 ? { host: `www.${host}`, root: host, www: true } : { host, root: parts.slice(-(suffix + 1)).join('.'), www: false };
}

function resolver() {
  const r = new dns.Resolver({ timeout: 4000, tries: 2 });
  if (D.env('LKS_DNS_SERVER')) r.setServers([D.env('LKS_DNS_SERVER')]);
  return r;
}
/* "não existe" é resposta; falha de rede não é */
const lookup = (work) => work.catch((e) => { if (e.code === 'ENODATA' || e.code === 'ENOTFOUND') return []; throw new D.AppError('dns_down'); });
const readTxt = async (host) => (await lookup(resolver().resolveTxt(txtName(host)))).map((v) => v.join('').trim());
const readCname = async (host) => (await lookup(resolver().resolveCname(host))).map((v) => v.toLowerCase().replace(/\.$/, ''));
/** "registrado" tem servidores de DNS. Sem eles, só parece livre: a palavra final é de quem registra. */
async function availability(raw) {
  const name = normalize(raw);
  const found = await lookup(resolver().resolveNs(name.root));
  return { host: name.host, root: name.root, www: name.www, registered: found.length > 0 };
}

async function cf(method, path, body) {
  let response, data;
  try {
    response = await fetch(`${(D.env('LKS_CF_API_URL') || 'https://api.cloudflare.com/client/v4').replace(/\/$/, '')}/zones/${D.env('LKS_CF_ZONE_ID')}/custom_hostnames${path}`, {
      method, signal: AbortSignal.timeout(12000), headers: { Authorization: `Bearer ${D.env('LKS_CF_API_TOKEN')}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
    });
    data = await response.json();
  } catch (_) { throw new D.AppError('certificate_down'); }
  if (response.status === 404) return null;
  if (!response.ok || !data.success) { console.error('cloudflare', response.status, ((data.errors || [])[0] || {}).code); throw new D.AppError('certificate_down'); }
  return data.result;
}
async function hostname(row) {
  if (row.cf_id) { const found = await cf('GET', `/${row.cf_id}`); if (found) return found; }
  const list = await cf('GET', `?hostname=${encodeURIComponent(row.host)}`);
  const same = (list || []).find((h) => h.hostname === row.host);
  return same || cf('POST', '', { hostname: row.host, ssl: { method: 'http', type: 'dv', settings: { min_tls_version: '1.2' } } });
}

const note = (row, status, error, id, wait) => D.rpc('lks_domain_note', { p_domain: row.id, p_status: status, p_error: error, p_cf: id, p_wait_seconds: wait });
const drop = (row, reason) => D.rpc('lks_remove_domain', { p_domain: row.id, p_project: row.project_id, p_actor: null, p_kind: 'sistema', p_reason: reason });
const DAY = 86400;

/** Uma conferência. Pode ser repetida quantas vezes for preciso. */
async function check(row) {
  const { syncSite, publicUrl } = require('./publicacao');
  const points = (await readCname(row.host)).includes(target());
  if (row.status === 'aguardando_dns') {
    const proven = (await readTxt(row.host)).includes(`lks=${row.token}`);
    if (!proven || !points) return note(row, null, !proven ? 'txt_missing' : 'cname_missing', null, 600);
    let other = await D.rpc('lks_domain_verified', { p_domain: row.id });
    if (other) {
      /* O domínio mudou de dono de verdade se o registro do cliente anterior sumiu do DNS. */
      const old = (await D.select(`lks_domains?id=eq.${other}&select=*`))[0];
      if (old && (await readTxt(row.host)).includes(`lks=${old.token}`)) return note(row, null, 'domain_taken', null, 3600);
      if (old) { await drop(old, 'o domínio passou a ser de outra conta'); await require('./publicacao').cleanup(); }
      other = await D.rpc('lks_domain_verified', { p_domain: row.id });
      if (other) return note(row, null, 'domain_taken', null, 3600);
    }
    row.status = 'emitindo_certificado';
    await syncSite(row.project_id);
  }
  if (row.status === 'ativo' && points) return note(row, null, null, null, DAY);
  if (!points) {
    /* Deixou de apontar por 3 conferências: é desligado, para não ficar abandonado. */
    if (row.status === 'ativo' && row.fails >= 2) { await drop(row, 'parou de apontar para a LKS'); return undefined; }
    return note(row, null, 'cname_missing', null, row.status === 'ativo' ? DAY : 600);
  }
  const found = await hostname(row);
  const problem = found.ssl && (found.ssl.validation_errors || [])[0];
  if (found.status !== 'active' || !found.ssl || found.ssl.status !== 'active') return note(row, null, problem || found.status === 'blocked' ? 'certificate_failed' : 'certificate_pending', found.id, 60);
  const site = (await D.select(`lks_sites?project_id=eq.${row.project_id}&select=live_release,status`))[0];
  if (site.live_release && site.status === 'publicado') {
    await syncSite(row.project_id);
    const page = await visit(publicUrl(row.host));
    if (page.status !== 200 || page.headers['x-lks-release'] !== site.live_release) return note(row, null, 'not_answering', found.id, 60);
  }
  return note(row, 'ativo', null, found.id, DAY);
}
async function checkDue() {
  for (const row of await D.rpc('lks_domains_due')) {
    try { await check(row); } catch (e) { await note(row, null, e.code || 'internal', null, 600); }
  }
}
/** Consulta sem efeito, que prova que o token e a zona estão certos. */
const ping = async () => { if (!Array.isArray(await cf('GET', '?per_page=5'))) throw new D.AppError('certificate_down'); };
/** Limpeza: apaga o certificado, a não ser que o mesmo domínio já esteja em uso de novo. */
async function removeHostname({ host, cf_id: id }) {
  if (!configured()) throw new D.AppError('certificate_down');
  if ((await D.select(`lks_domains?host=eq.${host}&status=neq.aguardando_dns&select=id`)).length) return;
  const all = id ? [{ id }] : ((await cf('GET', `?hostname=${encodeURIComponent(host)}`)) || []).filter((h) => h.hostname === host);
  for (const h of all) await cf('DELETE', `/${h.id}`);
}
module.exports = { configured, ping, target, txtName, normalize, availability, check, checkDue, removeHostname };
