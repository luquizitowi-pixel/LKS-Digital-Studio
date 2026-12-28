'use strict';
/** Motor de publicação: tira trabalhos da fila do banco, envia à hospedagem, confere no endereço público e registra o resultado. */
const crypto = require('crypto');
const D = require('./plataforma');
const H = require('./hospedagem');
const { build } = require('./montar');
const { visit } = require('./rede');

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const slugHost = (slug) => `${slug}.${D.env('LKS_SITES_DOMAIN')}`;
/* LKS_SITES_URL só muda em desenvolvimento, por exemplo http://{host}:8787 */
const publicUrl = (host) => (D.env('LKS_SITES_URL') || 'https://{host}').replace('{host}', host);
const hosts = (target) => [...(target.slug ? [[slugHost(target.slug), target.state]] : []), ...target.domains.map((host) => [host, target.domains_state])];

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
/* Falhas do conteúdo: repetir não resolve, só o cliente mudando o site. */
const FINAL = new Set(['invalid_project', 'empty_site', 'photos_not_sent', 'asset_missing', 'sensitive_form']);
const isFinal = (code) => FINAL.has(String(code || '').split(':')[0]);

/** Envia tudo e guarda a lista da publicação. A hospedagem confirma que recebeu cada arquivo, inteiro. */
async function send(key, release, site) {
  const confirmed = await H.putRelease(key, release, site);
  /* A página nova é aberta fora do endereço do cliente; o site atual continua no ar. */
  const preview = await H.getRelease(key, release);
  if (preview.headers.get('x-lks-release') !== release) throw new D.AppError('preview_failed');
  return confirmed;
}

async function run(job) {
  const step = async (status) => {
    const rev = await D.rpc('lks_step', { p_deployment: job.id, p_lease: job.lease, p_status: status });
    if (rev === null) throw new D.AppError('stopped');
    return rev;
  };
  try {
    const site = await build(job.data, { store: true });
    await step('publicando');
    const confirmed = await send(job.site, job.release, site), rev = await step('verificando');
    const target = await D.rpc('lks_target', { p_project: job.project_id });
    for (const [host] of hosts({ ...target, state: 'live' }).filter(([h]) => h === slugHost(job.slug) || target.domains_plan)) await H.setHost(host, { state: 'live', site: job.site, release: job.release, rev });
    /* Agora o endereço real. A rede leva alguns segundos para trocar. */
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
    if (code !== 'stopped') result = await D.rpc('lks_fail', { p_deployment: job.id, p_lease: job.lease, p_code: e.detail && code === 'not_reachable' ? `${code}:${e.detail}` : code, p_final: isFinal(code) });
    await syncSite(job.project_id); /* devolve o endereço para a versão que funcionava */
    return result;
  }
}
/** Guarda os arquivos das 5 últimas publicações que deram certo. */
async function tidy(projectId, site, extra = []) {
  const rows = await D.select(`lks_deployments?project_id=eq.${projectId}&status=in.(publicada,na_fila,preparando,publicando,verificando)&select=release_id&order=created_at.desc&limit=5`);
  const photos = await D.select(`lks_products?project_id=eq.${projectId}&photo=not.is.null&select=photo`);
  await H.clean(site, [...rows.map((r) => r.release_id), ...extra], photos.map((p) => p.photo));
}
/** Processa um trabalho, se houver. project limita a um site. */
async function next(projectId) {
  const job = await D.rpc('lks_claim', { p_project: projectId || null });
  return job ? run(job) : null;
}

/* ---------- Certeza antes de cobrar ---------- */
/** A fila deu sinal nos últimos 5 minutos? Quem anota é o /api/processar, a cada minuto. */
const beat = () => D.rpc('lks_hit', { p_key: 'fila-viva', p_max: 1, p_seconds: 20 });
async function lastBeat() {
  const rows = await D.select('lks_rate?key=eq.fila-viva&select=started_at');
  return rows.length ? Date.parse(rows[0].started_at) : 0;
}
const alive = async () => Date.now() - (await lastBeat()) < 5 * 60e3;
/** O endereço chega à hospedagem da LKS, com certificado válido? Vale mesmo sem site publicado nele. */
async function reaches(host) {
  const page = await visit(publicUrl(host));
  return page.error || (page.headers['x-lks'] === 'sites' ? '' : `HTTP_${page.status}`);
}
/**
 * Ensaio: faz tudo o que a publicação faz, menos trocar o endereço. Monta o site, envia, abre a página na hospedagem
 * e confere o endereço e a fila. Se algo falhar, o pagamento não é criado e ninguém é cobrado.
 */
async function rehearse(projectId) {
  const row = (await D.select(`lks_projects?id=eq.${projectId}&select=project_data,lks_sites(storage_key,slug,live_release)`))[0], site = row.lks_sites;
  if (!site.slug) throw new D.AppError('slug_missing');
  if (site.live_release) return; /* já está no ar: renovar não depende de nada disto */
  const made = await build(row.project_data, { store: true });
  let problem = '';
  try {
    if (!(await alive())) problem = 'fila_parada';
    else {
      await send(site.storage_key, site.storage_key, made); /* o ensaio usa sempre o mesmo número: o novo substitui o antigo */
      problem = await reaches(slugHost(site.slug));
      if (problem) problem = `endereco:${problem}`;
    }
  } catch (e) {
    if (isFinal(e.code)) throw e;
    if (!e.code) throw e;
    problem = e.code;
  }
  await tidy(projectId, site.storage_key, [site.storage_key]).catch((e) => console.error('limpeza', e.code));
  if (!problem) return;
  console.error('ensaio', problem);
  if (await D.rpc('lks_hit', { p_key: `ensaio:${projectId}`, p_max: 1, p_seconds: 3600 })) await D.rpc('lks_log', { p_actor: null, p_kind: 'sistema', p_project: projectId, p_action: 'cobranca_segurada', p_result: 'falhou', p_detail: { motivo: problem } });
  throw new D.AppError('publishing_paused', problem);
}
/**
 * Site pago que falhou por motivo passageiro volta para a fila sozinho: a cada 30 minutos no primeiro dia e depois a cada 6 horas.
 * Falha do conteúdo não se repete: a tela explica ao cliente o que mudar.
 */
async function insist() {
  let again = 0;
  /* Pago, mas a publicação automática não chegou a entrar na fila. Quem já teve alguma publicação, até cancelada, decide sozinho. */
  for (const { project_id: id } of await D.select(`lks_sites?status=eq.pago&live_release=is.null&slug=not.is.null&paid_until=gt.${new Date().toISOString()}&select=project_id&order=updated_at&limit=100`)) {
    if ((await D.select(`lks_deployments?project_id=eq.${id}&select=id&limit=1`)).length) continue;
    await D.rpc('lks_enqueue', { p_project: id, p_actor: null, p_kind: 'sistema', p_version: null }).then(() => { again += 1; }, (e) => console.error('insistir', e.code));
  }
  for (const { project_id: id } of await D.select(`lks_sites?status=eq.falha&paid_until=gt.${new Date().toISOString()}&select=project_id&order=updated_at&limit=100`)) {
    const past = await D.select(`lks_deployments?project_id=eq.${id}&created_at=gt.${new Date(Date.now() - 864e5).toISOString()}&select=status,version_number,error_code,finished_at&order=created_at.desc&limit=20`);
    const last = past[0] || (await D.select(`lks_deployments?project_id=eq.${id}&select=status,version_number,error_code,finished_at&order=created_at.desc&limit=1`))[0];
    if (!last || last.status !== 'falhou' || isFinal(last.error_code)) continue;
    if (Date.now() - Date.parse(last.finished_at) < (past.length < 12 ? 30 * 60e3 : 6 * 36e5)) continue;
    await D.rpc('lks_enqueue', { p_project: id, p_actor: null, p_kind: 'sistema', p_version: last.version_number }).then(() => { again += 1; }, (e) => console.error('insistir', e.code));
  }
  return again;
}

/* ---------- Vigia: o que foi publicado continua abrindo? ---------- */
const ROUND = 8, EVERY = 300; /* poucos por vez: cada execução na Cloudflare grátis faz no máximo 50 chamadas */
async function down(url, release) {
  const page = await visit(url);
  return page.error || (page.status !== 200 ? `HTTP_${page.status}` : page.headers['x-lks-release'] === release ? '' : 'OUTRA_VERSAO');
}
/** Visita alguns sites no ar por rodada, em rodízio. Se um não abre, religa o endereço e confere de novo; se continuar fora, registra. */
async function watch(now = Date.now()) {
  const fields = 'select=project_id,slug,live_release', on = 'live_release=not.is.null&slug=not.is.null&status=in.(publicado,falha)';
  const rows = await D.select(`lks_sites?${on}&${fields}&order=project_id&limit=1000`), result = { vistos: 0, religados: 0, fora: 0 };
  if (!rows.length) return result;
  const log = (id, action, detail) => D.rpc('lks_log', { p_actor: null, p_kind: 'sistema', p_project: id, p_action: action, p_result: action === 'site_fora' ? 'falhou' : 'ok', p_detail: detail });
  const report = async (id, key, detail) => { result.fora += 1; if (await D.rpc('lks_hit', { p_key: `fora:${key}`, p_max: 1, p_seconds: 21600 })) await log(id, 'site_fora', detail); };
  /* hospedagem inteira fora: um registro só, não um por cliente */
  const ask = () => H.health().then(() => '', (e) => e.code || 'hosting_down');
  let host = await ask();
  if (host) { await wait(1500); host = await ask(); } /* um soluço da rede não vira alarme */
  if (host) { await report(rows[0].project_id, 'geral', { motivo: host, geral: true }); return result; }
  const start = (Math.floor(now / 1000 / EVERY) * ROUND) % rows.length, turn = [...rows.slice(start), ...rows.slice(0, start)].slice(0, ROUND);
  const bad = (await Promise.all(turn.map(async (s) => ({ ...s, problem: await down(publicUrl(slugHost(s.slug)), s.live_release) })))).filter((s) => s.problem);
  result.vistos = turn.length;
  for (const s of bad.slice(0, 2)) {
    /* o cliente pode ter atualizado, trocado de endereço ou tirado do ar neste instante */
    if (!(await D.select(`lks_sites?project_id=eq.${s.project_id}&slug=eq.${s.slug}&live_release=eq.${s.live_release}&${on.replace('live_release=not.is.null&slug=not.is.null&', '')}&select=project_id`)).length) continue;
    await syncSite(s.project_id);
    /* a hospedagem leva alguns segundos para mostrar a troca */
    let problem = s.problem;
    for (let i = 0; i < 3 && problem; i++) { await wait(3000); problem = await down(publicUrl(slugHost(s.slug)), s.live_release); }
    if (problem) await report(s.project_id, s.project_id, { motivo: `not_reachable:${problem}` });
    else { result.religados += 1; await log(s.project_id, 'site_religado', { motivo: `not_reachable:${s.problem}` }); }
  }
  return result;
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
module.exports = { run, next, syncSite, cleanup, slugHost, publicUrl, beat, lastBeat, alive, reaches, rehearse, insist, watch, isFinal };
