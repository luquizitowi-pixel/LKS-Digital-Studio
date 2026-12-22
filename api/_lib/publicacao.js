'use strict';
/** Motor de publicação: tira trabalhos da fila do banco, envia à hospedagem, confere no endereço público e registra o resultado. */
const crypto = require('crypto');
const D = require('./plataforma');
const H = require('./hospedagem');
const { build } = require('./montar');
const { visit } = require('./visita');

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const slugHost = (slug) => `${slug}.${D.env('LKS_SITES_DOMAIN')}`;
/* LKS_SITES_URL só muda em desenvolvimento, por exemplo http://{host}:8787 */
const publicUrl = (host) => (D.env('LKS_SITES_URL') || 'https://{host}').replace('{host}', host);
const hosts = (target) => [...(target.slug ? [[slugHost(target.slug), target.state]] : []), ...target.domains.map((host) => [host, target.domains_state])];

async function inGroups(list, size, work) {
  for (let i = 0; i < list.length; i += size) await Promise.all(list.slice(i, i + size).map(work));
}

/** Faz a hospedagem mostrar o que o banco manda. Pode ser repetida à vontade. */
async function syncSite(projectId) {
  const target = await D.rpc('lks_target', { p_project: projectId });
  if (!target) return false;
  try {
    for (const [host, state] of hosts(target)) await H.setHost(host, { state, site: target.site, release: target.release, rev: target.rev });
    await D.rpc('lks_synced', { p_project: projectId, p_rev: target.rev });
    return true;
  } catch (e) {
    console.error('sincronizar', e.code, e.detail); /* a fila tenta de novo a cada minuto */
    return false;
  }
}

/** O endereço responde com esta publicação, e com o conteúdo exato que foi enviado? */
async function online(url, release, index) {
  const page = await visit(url);
  if (page.error) return page.error;
  if (page.status !== 200) return `HTTP_${page.status}`;
  if (page.headers['x-lks-release'] !== release) return 'OUTRA_VERSAO';
  return `${crypto.createHash('sha256').update(page.body).digest('hex')}.html` === index ? '' : 'CONTEUDO';
}
const FINAL = new Set(['invalid_project', 'empty_site', 'photos_not_sent', 'asset_missing']);

async function run(job) {
  const step = async (status) => {
    const rev = await D.rpc('lks_step', { p_deployment: job.id, p_lease: job.lease, p_status: status });
    if (rev === null) throw new D.AppError('stopped');
    return rev;
  };
  try {
    const site = build(job.data);
    await step('publicando');
    await inGroups(site.files, 6, (f) => H.putFile(job.site, f.name, f.data));
    await inGroups(site.assets, 6, (name) => H.useAsset(job.site, name).catch((e) => { throw e.status === 404 ? new D.AppError('asset_missing') : e; }));
    /* A hospedagem confirma que recebeu cada arquivo, inteiro. */
    const confirmed = await H.putRelease(job.site, job.release, { index: site.index, files: [...site.files.map((f) => f.name), ...site.assets] });
    const rev = await step('verificando');
    /* Primeiro a página nova é aberta fora do endereço do cliente; o site atual continua no ar. */
    const preview = await H.getRelease(job.site, job.release);
    if (preview.headers.get('x-lks-release') !== job.release) throw new D.AppError('preview_failed');
    const target = await D.rpc('lks_target', { p_project: job.project_id });
    for (const [host] of hosts({ ...target, state: 'live' }).filter(([h]) => h === slugHost(job.slug) || target.domains_plan)) await H.setHost(host, { state: 'live', site: job.site, release: job.release, rev });
    /* Depois, o endereço real. A rede leva alguns segundos para trocar. */
    const url = publicUrl(slugHost(job.slug)), until = Date.now() + (Number(D.env('LKS_CHECK_MS')) || 25000);
    let problem = await online(url, job.release, site.index);
    while (problem && Date.now() < until) { await wait(1500); problem = await online(url, job.release, site.index); }
    if (problem) throw Object.assign(new D.AppError('not_reachable'), { detail: problem });
    if (!(await D.rpc('lks_finish', { p_deployment: job.id, p_lease: job.lease, p_files: confirmed.files, p_bytes: confirmed.bytes, p_url: url }))) throw new D.AppError('stopped');
    await syncSite(job.project_id);
    await tidy(job.project_id, job.site).catch((e) => console.error('limpeza', e.code));
    return 'publicada';
  } catch (e) {
    const code = e.code || 'internal';
    if (!e.code) console.error('publicação', String(e.message).slice(0, 200));
    let result = 'interrompida';
    if (code !== 'stopped') result = await D.rpc('lks_fail', { p_deployment: job.id, p_lease: job.lease, p_code: e.detail && code === 'not_reachable' ? `${code}:${e.detail}` : code, p_final: FINAL.has(code) });
    await syncSite(job.project_id); /* devolve o endereço para a versão que funcionava */
    return result;
  }
}
/** Guarda os arquivos das 5 últimas publicações que deram certo. */
async function tidy(projectId, site) {
  const rows = await D.select(`lks_deployments?project_id=eq.${projectId}&status=in.(publicada,na_fila,preparando,publicando,verificando)&select=release_id&order=created_at.desc&limit=5`);
  await H.clean(site, rows.map((r) => r.release_id));
}
/** Processa um trabalho, se houver. project limita a um site. */
async function next(projectId) {
  const job = await D.rpc('lks_claim', { p_project: projectId || null });
  return job ? run(job) : null;
}

async function cleanup() {
  for (const row of await D.rpc('lks_cleanup_next')) {
    try {
      if (row.kind === 'site') await H.dropSite(row.ref.site);
      if (row.kind === 'host') {
        const host = row.ref.host || slugHost(row.ref.slug);
        /* se o endereço já é de outro site, não há o que desligar */
        await H.setHost(host, { state: 'off', site: row.ref.site, rev: row.ref.rev }).catch((e) => { if (e.detail !== 'host_taken') throw e; });
      }
      if (row.kind === 'dominio') await require('./dominios').removeHostname(row.ref);
      await D.del(`lks_cleanup?id=eq.${row.id}`);
    } catch (e) { console.error('limpeza', row.kind, e.code); }
  }
}
module.exports = { run, next, syncSite, cleanup, slugHost, publicUrl, inGroups };
