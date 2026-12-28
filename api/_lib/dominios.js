'use strict';
/**
 * Domínio próprio, sem serviço pago: o domínio do cliente entra no plano grátis da conta da LKS na Cloudflare, que emite o certificado.
 * O cliente só troca os dois servidores DNS onde registrou o domínio. É essa troca, feita depois do pedido, que prova a posse.
 * Se duas contas pedem o mesmo domínio, vale quem pediu primeiro, a não ser que a outra crie um registro TXT exclusivo do pedido dela.
 */
const net = require('net');
const { domainToASCII } = require('url');
const D = require('./plataforma');
const { visit, resolver } = require('./rede');

const configured = () => Boolean(D.env('LKS_CF_API_TOKEN') && D.env('LKS_CF_ACCOUNT_ID') && D.env('LKS_SITES_DOMAIN'));
const SCRIPT = 'lks-sites'; /* o Worker que entrega os sites */
const txtName = (root) => `_lks-verificacao.${root}`;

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

/* O preço do domínio próprio só cobre o registro das terminações de custo compatível: todas as do Registro.br e estas.
   As outras custam mais, e o valor precisa ser calculado à parte: a LKS não promete registrar por este preço. */
const BASE = ['br', 'com', 'net', 'org'];
const covered = (root) => BASE.includes(root.split('.').at(-1));

/* Titular do registro: quem é o dono do domínio. São os dados que o serviço de registro exige.
   O CNPJ novo pode ter letras, com a mesma conta: cada caractere vale o código dele menos 48. */
function validDocument(d) {
  if (!/^(\d{11}|[0-9A-Z]{12}\d{2})$/.test(d) || /^(.)\1+$/.test(d)) return false;
  const cpf = d.length === 11, digit = (n) => { let sum = 0; for (let i = 0; i < n; i++) sum += (d.charCodeAt(i) - 48) * (cpf ? n + 1 - i : ((n - 1 - i) % 8) + 2); const r = sum % 11; return r < 2 ? 0 : 11 - r; };
  return digit(d.length - 2) === Number(d.at(-2)) && digit(d.length - 1) === Number(d.at(-1));
}
function holder(input) {
  const h = input && typeof input === 'object' ? input : {}, text = (v) => String(v || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim(), digits = (v) => String(v || '').replace(/\D/g, '');
  const out = { nome: text(h.nome), documento: String(h.documento || '').toUpperCase().replace(/[.\-/\s]/g, ''), responsavel: text(h.responsavel) || null, telefone: digits(h.telefone).replace(/^55(?=\d{10,11}$)/, ''), endereco: text(h.endereco), cep: digits(h.cep) };
  const bad = (code) => { throw new D.AppError(code); }, size = (v, a, b) => v && v.length >= a && v.length <= b;
  if (!size(out.nome, 5, 120)) bad('holder_name');
  if (!validDocument(out.documento)) bad('holder_document');
  if (out.documento.length === 11) out.responsavel = null; else if (!size(out.responsavel, 5, 120)) bad('holder_responsible');
  if (!/^\d{10,11}$/.test(out.telefone)) bad('holder_phone');
  if (!size(out.endereco, 10, 200)) bad('holder_address');
  if (!/^\d{8}$/.test(out.cep)) bad('holder_zip');
  return out;
}

/* "não existe" é resposta; falha de rede não é */
const lookup = (work) => work.catch((e) => { if (e.code === 'ENODATA' || e.code === 'ENOTFOUND') return []; throw new D.AppError('dns_down'); });
const readTxt = async (root) => (await lookup(resolver().resolveTxt(txtName(root)))).map((v) => v.join('').trim());
const readNs = async (root) => (await lookup(resolver().resolveNs(root))).map((v) => v.toLowerCase().replace(/\.$/, ''));
/** "registrado" tem servidores de DNS. Sem eles, só parece livre: a palavra final é de quem registra. */
async function availability(raw) {
  const name = normalize(raw);
  const [found, mail] = await Promise.all([readNs(name.root), lookup(resolver().resolveMx(name.root))]);
  /* mail: já existe e-mail neste domínio, então a troca de servidores precisa de cuidado */
  return { host: name.host, root: name.root, www: name.www, registered: found.length > 0, included: covered(name.root), mail: mail.length > 0 };
}

async function cf(method, path, body, { quiet } = {}) {
  let response, data;
  try {
    response = await fetch(`${(D.env('LKS_CF_API_URL') || 'https://api.cloudflare.com/client/v4').replace(/\/$/, '')}${path}`, {
      method, signal: AbortSignal.timeout(12000), headers: { Authorization: `Bearer ${D.env('LKS_CF_API_TOKEN')}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
    });
    data = await response.json();
  } catch (_) { throw new D.AppError('certificate_down'); }
  if (response.status === 404) return null;
  if (!response.ok || !data.success) {
    const code = ((data.errors || [])[0] || {}).code;
    if (quiet) return null;
    console.error('cloudflare', response.status, code);
    if ([1049, 1099, 1110].includes(code)) throw new D.AppError('not_registered');
    throw new D.AppError('certificate_down', code);
  }
  return data.result;
}

const note = (row, status, error, wait) => D.rpc('lks_domain_note', { p_domain: row.id, p_status: status, p_error: error, p_cf: null, p_wait_seconds: wait });
const drop = (row, reason) => D.rpc('lks_remove_domain', { p_domain: row.id, p_project: row.project_id, p_actor: null, p_kind: 'sistema', p_reason: reason });
const DAY = 86400;

/** O domínio dentro da conta da LKS. Um domínio que já estava lá e não veio de um cliente (o da própria LKS, por exemplo) nunca é usado. */
async function zoneOf(row) {
  if (row.cf_id) { const zone = await cf('GET', `/zones/${row.cf_id}`); if (zone) return zone; }
  const account = D.env('LKS_CF_ACCOUNT_ID'), query = `/zones?name=${encodeURIComponent(row.root)}&account.id=${account}`;
  let zone = ((await cf('GET', query)) || []).find((z) => z.name === row.root);
  if (zone) {
    const known = (await D.select(`lks_domains?cf_id=eq.${zone.id}&select=id&limit=1`)).length || Date.parse(zone.created_on) >= Date.parse(row.created_at) - 60e3;
    if (!known) throw new D.AppError('domain_reserved');
  } else {
    zone = await cf('POST', '/zones', { name: row.root, account: { id: account }, type: 'full' });
    /* copia os registros que o domínio já usa, para o e-mail do cliente não parar na troca */
    await cf('POST', `/zones/${zone.id}/dns_records/scan`, undefined, { quiet: true });
  }
  await D.rpc('lks_domain_zone', { p_domain: row.id, p_zone: zone.id, p_servers: zone.name_servers || [], p_proven: false });
  Object.assign(row, { cf_id: zone.id, name_servers: zone.name_servers || [] });
  return zone;
}
/** Aponta o endereço para a hospedagem. Só mexe nos nomes do site: e-mail e o resto do domínio ficam como estavam. */
async function attach(row, zone) {
  const names = row.host === `www.${row.root}` ? [row.host, row.root] : [row.host], routes = (await cf('GET', `/zones/${zone.id}/workers/routes`)) || [];
  for (const name of names) {
    const records = ((await cf('GET', `/zones/${zone.id}/dns_records?name=${encodeURIComponent(name)}&per_page=100`)) || []).filter((r) => r.name === name && ['A', 'AAAA', 'CNAME'].includes(r.type));
    const ours = (r) => r.type === 'AAAA' && r.content === '100::' && r.proxied;
    for (const r of records.filter((x) => !ours(x))) await cf('DELETE', `/zones/${zone.id}/dns_records/${r.id}`);
    if (!records.some(ours)) await cf('POST', `/zones/${zone.id}/dns_records`, { type: 'AAAA', name, content: '100::', proxied: true, ttl: 1 });
    const pattern = `${name}/*`, route = routes.find((r) => r.pattern === pattern);
    if (!route) await cf('POST', `/zones/${zone.id}/workers/routes`, { pattern, script: SCRIPT });
    else if (route.script !== SCRIPT) await cf('PUT', `/zones/${zone.id}/workers/routes/${route.id}`, { pattern, script: SCRIPT });
  }
}

/** Uma conferência. Pode ser repetida quantas vezes for preciso. */
async function check(row) {
  const { syncSite, publicUrl } = require('./publicacao');
  if (!row.root) row.root = normalize(row.host).root;
  if (row.status === 'aguardando_dns') {
    const others = await D.select(`lks_domains?root=eq.${row.root}&owner_id=neq.${row.owner_id}&select=*&order=created_at`);
    const first = others.filter((o) => o.status !== 'aguardando_dns' || o.created_at < row.created_at);
    if (first.length) {
      const proof = await readTxt(row.root), mine = proof.includes(`lks=${row.token}`);
      if (!mine || first.some((o) => proof.includes(`lks=${o.token}`))) return note(row, null, 'domain_taken', 1800);
      for (const o of first) await drop(o, 'outra conta provou que o domínio é dela');
      await require('./publicacao').cleanup();
      await D.rpc('lks_domain_zone', { p_domain: row.id, p_zone: null, p_servers: null, p_proven: true });
      row.proven = true;
    }
    const zone = await zoneOf(row), now = await readNs(row.root), wanted = (zone.name_servers || []).map((v) => v.toLowerCase());
    const ours = wanted.length > 0 && now.some((v) => wanted.includes(v));
    if (!row.proven && !ours) { await D.rpc('lks_domain_zone', { p_domain: row.id, p_zone: null, p_servers: null, p_proven: true }); row.proven = true; }
    if (!row.proven) return note(row, null, 'ns_old', 600);
    if (zone.status !== 'active') {
      if (ours) await cf('PUT', `/zones/${zone.id}/activation_check`, undefined, { quiet: true });
      return note(row, null, ours ? 'ns_waiting' : 'ns_missing', 600);
    }
    if (await D.rpc('lks_domain_verified', { p_domain: row.id })) return note(row, null, 'domain_taken', 1800);
    row.status = 'emitindo_certificado';
    await attach(row, zone);
    await syncSite(row.project_id);
  }
  const zone = row.cf_id ? await cf('GET', `/zones/${row.cf_id}`) : null;
  if (!zone || zone.status !== 'active') {
    /* Os servidores DNS foram trocados de volta: depois de 3 conferências é desligado, para não ficar abandonado. */
    if (row.fails >= 2) { await drop(row, 'parou de usar os servidores DNS da LKS'); return undefined; }
    return note(row, null, 'ns_missing', row.status === 'ativo' ? DAY : 600);
  }
  if (row.status !== 'ativo') await attach(row, zone);
  const site = (await D.select(`lks_sites?project_id=eq.${row.project_id}&select=live_release,status`))[0], live = site.live_release && site.status === 'publicado';
  if (row.status !== 'ativo') {
    if (live) await syncSite(row.project_id);
    const page = await visit(publicUrl(row.host));
    if (page.error || page.headers['x-lks'] !== 'sites') return note(row, null, 'certificate_pending', 120);
    if (live && (page.status !== 200 || page.headers['x-lks-release'] !== site.live_release)) return note(row, null, 'not_answering', 60);
  }
  return note(row, row.status === 'ativo' ? null : 'ativo', null, DAY);
}
/** No plano grátis cada vez que a fila acorda pode fazer 50 chamadas: três domínios por vez cabem com folga. */
async function checkDue() {
  for (const row of await D.rpc('lks_domains_due')) {
    try { await check(row); } catch (e) { await note(row, null, e.code || 'internal', 600); }
  }
}
/** Consulta sem efeito, que prova que o token e a conta estão certos. */
const ping = async () => { if (!Array.isArray(await cf('GET', `/zones?account.id=${D.env('LKS_CF_ACCOUNT_ID')}&per_page=5`))) throw new D.AppError('certificate_down'); };
/** Limpeza: tira o domínio da conta, a não ser que outro pedido ainda use o mesmo. Nunca encosta no domínio da LKS. */
async function removeHostname({ host, raiz, cf_id: id }) {
  if (!configured()) throw new D.AppError('certificate_down');
  if (!id || (await D.select(`lks_domains?cf_id=eq.${encodeURIComponent(id)}&select=id&limit=1`)).length) return;
  const zone = await cf('GET', `/zones/${id}`);
  if (!zone || zone.name !== raiz || zone.name === D.env('LKS_SITES_DOMAIN') || !host.endsWith(raiz)) return;
  await cf('DELETE', `/zones/${id}`);
}
module.exports = { configured, ping, txtName, normalize, covered, holder, availability, check, checkDue, removeHostname };
