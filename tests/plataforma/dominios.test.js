'use strict';
/** Domínio próprio: normalização, posse pelo DNS, certificado, troca de dono, abandono. DNS com protocolo real; certificados simulados. */
const assert = require('assert/strict');
const { start, project } = require('./plataforma');
const { runner, sleep } = require('./ambiente');
const real = console.error;
console.error = (...a) => { if (process.env.VERBOSE) real(...a); };

(async () => {
  const L = await start(), { t, end } = runner(), { api, db, dns, cf } = L;
  try {
    const [ana, bia] = await Promise.all([db.signUp('ana@teste.dev'), db.signUp('bia@teste.dev')]);
    const post = (who, acao, id, extra) => api(who, 'POST', 'publicacao', { acao, id, ...extra });
    const novo = async (who, slug, plan = 'dominio') => {
      const { id } = (await api(who, 'POST', 'projetos', { acao: 'salvar', project: project(slug) })).json;
      await post(who, 'endereco', id, { nome: slug }); L.pay(id, plan); await post(who, 'publicar', id); await post(who, 'andamento', id); assert.equal(L.site(id).status, 'publicado'); return id;
    };
    const [id, other] = [await novo(ana, 'padaria-sol'), await novo(bia, 'loja-bia')];
    const due = () => db.sql('update public.lks_domains set next_check_at = now()');
    const N = require('../../api/_lib/dominios');
    let d;

    await t('normaliza o que a pessoa digita', async () => {
      const n = (v) => N.normalize(v).host;
      for (const [a, b] of [['https://WWW.Padaria.com.br/contato?x=1', 'www.padaria.com.br'], ['padaria.com.br.', 'www.padaria.com.br'], ['loja.padaria.com.br', 'loja.padaria.com.br'], ['padaria.com', 'www.padaria.com'], ['pão.com.br', 'www.xn--po-sia.com.br'], ['padaria.co.uk', 'www.padaria.co.uk'], ['site.app.br', 'www.site.app.br'], ['nic.br', 'www.nic.br']]) assert.equal(n(a), b, a);
      assert.deepEqual(N.normalize('padaria.com.br'), { host: 'www.padaria.com.br', root: 'padaria.com.br', www: true });
      for (const bad of ['', 'padaria', 'com.br', '127.0.0.1', '[::1]', 'localhost', 'x.localhost', 'a b.com', '-a.com', 'x.sites.localhost', 'metadata.google.internal', `${'a'.repeat(64)}.com`, '../x.com', 'a..com', 'http://user:pw@']) assert.throws(() => n(bad), /domain_invalid/, bad);
      process.env.LKS_SITES_DOMAIN = 'sites.lksdigital.com.br'; for (const bad of ['lksdigital.com.br', 'www.lksdigital.com.br', 'x.sites.lksdigital.com.br']) assert.throws(() => n(bad), /domain_invalid/, bad); process.env.LKS_SITES_DOMAIN = L.DOMAIN;
    });
    await t('consulta se já está registrado', async () => {
      dns.zone['padaria-sol.com.br'] = { NS: ['ns1.provedor.com'] }; const q = async (nome) => (await api(ana, 'GET', 'publicacao', { acao: 'dominio', nome })).json;
      assert.deepEqual(await q('padaria-sol.com.br'), { host: 'www.padaria-sol.com.br', root: 'padaria-sol.com.br', www: true, registered: true }); assert.equal((await q('livre-mesmo.com.br')).registered, false);
    });
    await t('exige o plano com domínio e a posse do projeto', async () => {
      assert.equal((await post(bia, 'dominio', id, { nome: 'x.com.br' })).status, 404); L.pay(id, 'mensal'); assert.equal((await post(ana, 'dominio', id, { nome: 'x.com.br' })).code, 'domain_plan_required'); L.pay(id, 'dominio');
    });
    await t('pedir mostra os registros e não coloca nada no ar', async () => {
      const r = await post(ana, 'dominio', id, { nome: 'padaria-sol.com.br' }); assert.equal(r.status, 200, r.body.toString()); d = r.json.domains[0]; assert.equal(d.status, 'aguardando_dns');
      assert.equal(d.records[0].name, '_lks-verificacao.www.padaria-sol.com.br'); assert.deepEqual([d.root, ...d.records.map((r) => r.short)], ['padaria-sol.com.br', '_lks-verificacao.www', 'www']); assert.match(d.records[0].value, /^lks=[0-9a-f]{64}$/); assert.equal(d.records[1].value, `dominios.${L.DOMAIN}`);
      assert.equal((await post(ana, 'dominio', id, { nome: 'www.padaria-sol.com.br' })).code, 'already_done'); assert.equal((await L.visit('www.padaria-sol.com.br')).status, 404);
      assert.equal((await post(bia, 'verificar_dominio', other, { dominio: d.id })).status, 404); assert.equal((await post(bia, 'remover_dominio', other, { dominio: d.id })).status, 404);
      assert.equal((await db.rest(bia.token, 'GET', 'lks_domains?select=token')).data.length, 0); assert.equal((await db.rest(ana.token, 'GET', 'lks_domains?select=cf_id')).status, 403);
    });
    const verify = async (who = ana, project = id, dom = d) => (await post(who, 'verificar_dominio', project, { dominio: dom.id })).json.domains.find((x) => x.id === dom.id);
    await t('sem os registros certos, não verifica', async () => {
      assert.equal((await verify()).error_code, 'txt_missing'); dns.zone[d.records[0].name] = { TXT: ['lks=errado'] }; assert.equal((await verify()).error_code, 'txt_missing');
      L.point(d, { cname: false }); assert.equal((await verify()).error_code, 'cname_missing'); dns.zone[d.host] = { CNAME: ['outro.lugar.com'] }; const x = await verify(); assert.equal(x.error_code, 'cname_missing'); assert.equal(x.status, 'aguardando_dns'); assert.deepEqual(cf.names(), []);
    });
    await t('com o DNS certo: posse, certificado e só então ativo', async () => {
      L.point(d); let x = await verify(); assert.equal(x.status, 'emitindo_certificado'); assert.equal(x.error_code, 'certificate_pending'); assert.deepEqual(cf.names(), [d.host]);
      cf.state.ready = true; await sleep(5200); x = await verify(); assert.equal(x.status, 'ativo', x.error_code); const page = await L.visit(d.host); assert.equal(page.status, 200); assert.match(page.text, /Pão fresco/);
      assert.equal((await L.visit(L.host('padaria-sol'))).status, 200);
    });
    await t('republicar atualiza o domínio também', async () => {
      const data = project(); data.sections[0].heading = 'Novidade no domínio'; await api(ana, 'POST', 'projetos', { acao: 'salvar', id, project: data }); await post(ana, 'publicar', id); await post(ana, 'andamento', id); await sleep(5200); assert.match((await L.visit(d.host)).text, /Novidade no domínio/);
    });
    await t('outra conta não toma um domínio em uso, nem com o apontamento pronto', async () => {
      const mine = (await post(bia, 'dominio', other, { nome: d.host })).json.domains[0]; assert.equal((await verify(bia, other, mine)).error_code, 'txt_missing');
      dns.zone[d.records[0].name] = { TXT: [d.records[0].value, mine.records[0].value] }; assert.equal((await verify(bia, other, mine)).error_code, 'domain_taken'); assert.match((await L.visit(d.host)).text, /Novidade no domínio/);
      /* o domínio foi vendido: só o registro do novo dono existe */
      dns.zone[d.records[0].name] = { TXT: [mine.records[0].value] }; await verify(bia, other, mine); await sleep(5200); assert.equal((await verify(bia, other, mine)).status, 'ativo');
      assert.doesNotMatch((await L.visit(d.host)).text, /Novidade no domínio/); assert.equal((await api(ana, 'GET', 'publicacao', { acao: 'situacao', id })).json.domains.length, 0); assert.deepEqual(cf.names(), [d.host]);
      const back = await post(bia, 'remover_dominio', other, { dominio: mine.id }); assert.equal(back.json.domains.length, 0); await sleep(5200); assert.equal((await L.visit(d.host)).status, 404); assert.deepEqual(cf.names(), []); assert.equal((await L.visit(L.host('loja-bia'))).status, 200);
    });
    await t('domínio removido, com DNS ainda apontando, não pode ser reivindicado sem o DNS', async () => {
      const evil = (await post(ana, 'dominio', id, { nome: d.host })).json.domains[0]; assert.equal((await verify(ana, id, evil)).error_code, 'txt_missing'); assert.equal((await L.visit(d.host)).status, 404); await post(ana, 'remover_dominio', id, { dominio: evil.id });
    });
    await t('domínio abandonado é desligado depois de 3 conferências', async () => {
      d = (await post(ana, 'dominio', id, { nome: 'padaria-sol.com.br' })).json.domains[0]; L.point(d); await verify(); await sleep(5200); assert.equal((await verify()).status, 'ativo');
      delete dns.zone[d.host]; for (let i = 0; i < 2; i++) { due(); await L.queue(); } assert.equal((await api(ana, 'GET', 'publicacao', { acao: 'situacao', id })).json.domains[0].error_code, 'cname_missing');
      due(); await L.queue(); await L.queue(); assert.equal((await api(ana, 'GET', 'publicacao', { acao: 'situacao', id })).json.domains.length, 0); assert.deepEqual(cf.names(), []); await sleep(5200); assert.equal((await L.visit('www.padaria-sol.com.br')).status, 404);
    });
    await t('DNS ou certificado fora do ar não desliga nada', async () => {
      d = (await post(ana, 'dominio', id, { nome: 'padaria-sol.com.br' })).json.domains[0]; L.point(d); cf.state.down = true; assert.equal((await post(ana, 'verificar_dominio', id, { dominio: d.id })).code, 'certificate_down'); cf.state.down = false; await sleep(5200); assert.equal((await verify()).status, 'ativo');
      const conn = process.env.LKS_DNS_SERVER; process.env.LKS_DNS_SERVER = '127.0.0.1:1'; for (let i = 0; i < 4; i++) { due(); await L.queue(); } process.env.LKS_DNS_SERVER = conn; assert.equal((await L.visit(d.host)).status, 200);
    });
    await t('suspender e excluir valem para o domínio também', async () => {
      db.sql(`select public.lks_take_down('${id}', null, 'equipe', 'suspender', 'x')`); await require('../../api/_lib/publicacao').syncSite(id); await sleep(5200); assert.equal((await L.visit(d.host)).status, 503);
      db.sql(`select public.lks_reactivate('${id}', null, 'equipe')`); await api(ana, 'POST', 'projetos', { acao: 'excluir', id }); await sleep(5200); assert.equal((await L.visit(d.host)).status, 404);
      db.sql(`delete from public.lks_projects where id='${id}'`); await L.queue(); assert.deepEqual(cf.names(), []); assert.equal(db.sql('select count(*) from public.lks_cleanup'), '0');
    });
    await t('limite de 3 e pedido esquecido expira', async () => {
      for (const n of ['a1.com', 'a2.com', 'a3.com']) await post(bia, 'dominio', other, { nome: n, registrar: true }); assert.equal((await post(bia, 'dominio', other, { nome: 'a4.com' })).code, 'too_many_domains');
      db.sql("update public.lks_domains set expires_at=now()-interval '1 day'"); await L.queue(); assert.equal(db.sql('select count(*) from public.lks_domains'), '0');
    });
    await t('verificador nunca abre endereço interno', async () => {
      const { visit, isPublic } = require('../../api/_lib/visita'), keep = process.env.LKS_SITES_RESOLVE; delete process.env.LKS_SITES_RESOLVE;
      for (const ip of ['127.0.0.1', '10.1.1.1', '169.254.169.254', '192.168.0.1', '172.20.0.1', '100.64.0.1', '0.0.0.0', '::1', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1']) assert.equal(isPublic(ip), false, ip); assert(isPublic('8.8.8.8') && isPublic('2606:4700::1'));
      assert.equal((await visit(`http://127.0.0.1:${L.hosting}/`)).error, 'EPRIVATE'); assert.equal((await visit(`http://localhost:${L.hosting}/`)).error, 'EPRIVATE'); assert.equal((await visit(`http://[::1]:${L.hosting}/`)).error, 'EPRIVATE'); process.env.LKS_SITES_RESOLVE = keep;
    });
    await t('consumo medido chega ao banco e pode ser lido de novo sem somar em dobro', async () => {
      await sleep(400); const count = () => Number(db.sql(`select coalesce(sum(requests),0) from public.lks_usage_daily where project_id='${other}'`)); db.sql("delete from public.lks_rate where key='consumo'"); await L.queue(); const n = count(); assert(n > 0); db.sql("delete from public.lks_rate where key='consumo'"); await L.queue(); assert.equal(count(), n);
      const m = db.one(`select public.lks_month(date_trunc('month', now())::date) m`).m; assert(m.bytes > 1000 && m.publicacoes === 1 && m.no_ar === 1, JSON.stringify(m));
    });
    await t('sem a zona configurada, bloqueia o plano com domínio', async () => {
      const k = process.env.LKS_CF_API_TOKEN; delete process.env.LKS_CF_API_TOKEN; assert.equal((await post(bia, 'dominio', other, { nome: 'x.com' })).code, 'domain_not_configured'); assert.equal((await api(bia, 'POST', 'pagamentos', { acao: 'criar', id: other, plano: 'dominio' })).code, 'domain_not_configured'); process.env.LKS_CF_API_TOKEN = k;
    });
  } finally { await L.stop(); }
  end();
})().catch((e) => { real(e); process.exit(1); });
