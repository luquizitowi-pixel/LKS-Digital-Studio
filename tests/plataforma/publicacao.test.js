'use strict';
/** Projetos na conta, fotos e motor de publicação, do pedido até o site aberto no endereço. */
const assert = require('assert/strict');
const { start, project, png, dataUrl, sha } = require('./plataforma');
const { runner, sleep } = require('./ambiente');
const error = console.error;
console.error = (...a) => { if (process.env.VERBOSE) error(...a); };

(async () => {
  const L = await start(), { t, end } = runner(), { api, db } = L;
  try {
    const [ana, bia] = await Promise.all([db.signUp('ana@teste.dev'), db.signUp('bia@teste.dev')]);
    const save = (who, data, extra = {}) => api(who, 'POST', 'projetos', { acao: 'salvar', project: data, ...extra });
    const act = (who, acao, id, extra) => api(who, 'POST', 'publicacao', { acao, id, ...extra });
    const state = async (who, id) => (await api(who, 'GET', 'publicacao', { acao: 'situacao', id })).json;
    let id, ref;
    const photo = png(200, 80, 20);

    /* ---------- Projetos ---------- */
    await t('sem conta, com conta falsa ou token alterado: 401', async () => {
      assert.equal((await save(null, project())).status, 401);
      assert.equal((await save({ token: `${ana.token.slice(0, -4)}AAAA` }, project())).status, 401);
      assert.equal((await save({ token: db.anon }, project())).status, 401);
    });
    await t('salva, abre e lista só os próprios projetos', async () => {
      const r = await save(ana, project()); assert.equal(r.status, 200, r.body.toString()); id = r.json.id;
      assert.equal((await api(ana, 'GET', 'projetos', { acao: 'abrir', id })).json.project.title, 'Padaria Sol');
      assert.equal((await api(ana, 'GET', 'projetos', { acao: 'listar' })).json.projects[0].site.status, 'nao_publicado');
      assert.deepEqual((await api(bia, 'GET', 'projetos', { acao: 'listar' })).json.projects, []);
    });
    await t('outra conta recebe "não encontrado" em todas as ações', async () => {
      for (const [m, r, d] of [['GET', 'projetos', { acao: 'abrir', id }], ['GET', 'projetos', { acao: 'versoes', id }], ['GET', 'projetos', { acao: 'versao', id, numero: 1 }], ['GET', 'publicacao', { acao: 'situacao', id }], ['GET', 'publicacao', { acao: 'endereco', id, nome: 'x-y-z' }],
        ['POST', 'projetos', { acao: 'salvar', id, project: project('Roubo') }], ['POST', 'projetos', { acao: 'renomear', id, name: 'x' }], ['POST', 'projetos', { acao: 'excluir', id }], ['POST', 'projetos', { acao: 'duplicar', id }], ['POST', 'projetos', { acao: 'voltar', id, numero: 1 }], ['POST', 'projetos', { acao: 'foto', id, data: dataUrl(photo) }],
        ['POST', 'publicacao', { acao: 'endereco', id, nome: 'roubo-bom' }], ['POST', 'publicacao', { acao: 'publicar', id }], ['POST', 'publicacao', { acao: 'andamento', id }], ['POST', 'publicacao', { acao: 'cancelar', id }], ['POST', 'publicacao', { acao: 'despublicar', id }]]) {
        const x = await api(bia, m, r, d); assert.equal(x.status, 404, `${d.acao}: ${x.status} ${x.body}`);
      }
      const ghost = await api(ana, 'POST', 'publicacao', { acao: 'publicar', id: '11111111-1111-4111-8111-111111111111' });
      assert.equal(ghost.status, 404); assert.equal((await api(ana, 'POST', 'publicacao', { acao: 'publicar', id: "x' or 1=1" })).status, 404);
    });
    await t('projeto malicioso é reduzido a campos conhecidos', async () => {
      const r = await save(ana, { ...project(), title: '<script>alert(1)</script>', html: '<b>', status: 'publicado', sections: [{ type: 'hero', heading: '"><img src=x onerror=1>', evil: 1 }] });
      const saved = (await api(ana, 'GET', 'projetos', { acao: 'abrir', id: r.json.id })).json.project;
      assert.equal(saved.html, undefined); assert.equal(saved.sections[0].evil, undefined);
      assert.equal((await save(ana, { nada: 1 })).code, 'invalid_project');
      await api(ana, 'POST', 'projetos', { acao: 'excluir', id: r.json.id });
    });

    /* ---------- Fotos ---------- */
    await t('foto: guarda, devolve igual e só para o dono', async () => {
      const r = await api(ana, 'POST', 'projetos', { acao: 'foto', id, data: dataUrl(photo) }); assert.equal(r.status, 200, r.body.toString());
      ref = r.json.ref; assert.equal(ref, `lks:${sha(photo)}.png`);
      const back = await api(ana, 'GET', 'projetos', { acao: 'foto', id, nome: ref.slice(4) });
      assert.deepEqual(back.body, photo); assert.equal(back.headers.get('content-type'), 'image/png');
      assert.equal((await api(bia, 'GET', 'projetos', { acao: 'foto', id, nome: ref.slice(4) })).status, 404);
      for (const nome of ['../../hosts/x.json', `${'0'.repeat(64)}.png`, `${ref.slice(4)}.html`]) assert.equal((await api(ana, 'GET', 'projetos', { acao: 'foto', id, nome })).status, 404);
    });
    await t('arquivo disfarçado, SVG, cortado ou enorme é recusado', async () => {
      const b64 = (b) => `data:image/png;base64,${Buffer.from(b).toString('base64')}`;
      for (const data of [b64('<svg onload=alert(1)>'), b64('MZ executável'), b64(photo.subarray(0, 30)), b64(png(1, 1, 1, 8).fill(0xff, 16, 20)), 'data:image/svg+xml;base64,PHN2Zz4=', 'https://x.com/a.png', null])
        assert.equal((await api(ana, 'POST', 'projetos', { acao: 'foto', id, data })).code, 'invalid_image', String(data).slice(0, 40));
      const big = (n) => Buffer.concat([photo.subarray(0, 40), Buffer.alloc(n), photo.subarray(-12)]);
      assert.equal((await api(ana, 'POST', 'projetos', { acao: 'foto', id, data: b64(big(3.2e6)) })).code, 'invalid_image', 'acima de 3 MB');
      assert.equal((await api(ana, 'POST', 'projetos', { acao: 'foto', id, data: b64(big(3.5e6)) })).status, 413, 'acima do limite do pedido');
    });
    await t('projeto com foto que não foi enviada não é salvo', async () => {
      const data = project(); data.sections[0].img = dataUrl(photo);
      assert.equal((await save(ana, data, { id })).code, 'photos_not_sent');
      data.sections[0].img = ref; assert.equal((await save(ana, data, { id })).json.version, 2);
    });
    await t('renomear na lista não muda o site, e salvar não desfaz o nome', async () => {
      assert.equal((await api(ana, 'POST', 'projetos', { acao: 'renomear', id, name: 'Site da matriz' })).status, 200);
      const data = (await api(ana, 'GET', 'projetos', { acao: 'abrir', id })).json.project; data.tagline = 'Outra frase'; await save(ana, data, { id });
      data.tagline = 'Pão quente todo dia'; await save(ana, data, { id });
      const p = (await api(ana, 'GET', 'projetos', { acao: 'listar' })).json.projects.find((x) => x.id === id);
      assert.equal(p.title, 'Site da matriz'); assert.equal(p.business_name, 'Padaria Sol');
      db.sql(`delete from public.lks_project_versions where project_id='${id}' and version_number > 2; update public.lks_projects set current_version=2 where id='${id}'`);
    });
    await t('duplicar leva textos e fotos, sem ligação com o original', async () => {
      const r = await api(ana, 'POST', 'projetos', { acao: 'duplicar', id }); assert.equal(r.status, 200, r.body.toString());
      const twin = (await api(ana, 'GET', 'projetos', { acao: 'abrir', id: r.json.id })).json.project;
      assert.equal(twin.sections[0].img, ref);
      assert.deepEqual((await api(ana, 'GET', 'projetos', { acao: 'foto', id: r.json.id, nome: ref.slice(4) })).body, photo);
      assert.notEqual(L.site(r.json.id).storage_key, L.site(id).storage_key);
      await api(ana, 'POST', 'projetos', { acao: 'excluir', id: r.json.id });
    });

    /* ---------- Endereço ---------- */
    await t('endereço: normaliza, protege nomes reservados e não repete', async () => {
      const see = async (nome) => (await api(ana, 'GET', 'publicacao', { acao: 'endereco', id, nome })).json;
      assert.deepEqual(await see('Padaria São João!'), { slug: 'padaria-sao-joao', state: 'free' });
      for (const [n, s] of [['admin', 'reserved'], ['dominios', 'reserved'], ['Mercado Pago', 'reserved'], ['ab', 'invalid'], ['', 'invalid'], ['xn--caf-dma', 'free']]) assert.equal((await see(n)).state, s, n);
      assert.equal((await act(ana, 'endereco', id, { nome: 'www' })).code, 'slug_invalid');
      assert.equal((await act(ana, 'endereco', id, { nome: 'Padaria Sol' })).json.site.url, `http://padaria-sol.${L.DOMAIN}:${L.hosting}`);
      const other = (await save(bia, project('Outra'))).json.id;
      assert.equal((await act(bia, 'endereco', other, { nome: 'padaria-sol' })).code, 'slug_invalid');
      const both = await Promise.all([act(ana, 'endereco', id, { nome: 'corrida-boa' }), act(bia, 'endereco', other, { nome: 'corrida-boa' })]);
      assert.equal(both.filter((r) => r.status === 200).length, 1);
      await act(ana, 'endereco', id, { nome: 'padaria-sol' });
    });

    /* ---------- Publicar ---------- */
    await t('sem pagamento não publica', async () => { assert.equal((await act(ana, 'publicar', id)).status, 402); assert.equal((await L.visit(L.host('padaria-sol'))).status, 404); });
    await t('publica de verdade: envia, confirma, abre o endereço e registra', async () => {
      L.pay(id);
      const asked = await act(ana, 'publicar', id); assert.equal(asked.json.site.status, 'aguardando_processamento', asked.body.toString());
      assert.equal((await act(ana, 'publicar', id)).code, 'already_publishing');
      const r = await act(ana, 'andamento', id), d = r.json.deployments[0];
      assert.equal(r.json.site.status, 'publicado', JSON.stringify(d)); assert.equal(d.status, 'publicada'); assert(d.files > 5 && d.bytes > 50000); assert.equal(r.json.changed, false);
      const page = await L.visit(L.host('padaria-sol'));
      assert.equal(page.status, 200); assert.match(page.text, /Pão fresco em Bauru/); assert(page.text.includes(`/a/${ref.slice(4)}`)); assert.doesNotMatch(page.text, / style="/);
      for (const [, name] of page.text.matchAll(/(?:src|href)="(\/a\/[^"]+)"/g)) assert.equal((await L.visit(L.host('padaria-sol'), name)).status, 200, name);
    });
    await t('atualização: avisa que há mudanças, publica e guarda a anterior', async () => {
      const data = (await api(ana, 'GET', 'projetos', { acao: 'abrir', id })).json.project; data.sections[1].body = 'Texto novo da padaria.';
      await save(ana, data, { id }); assert.equal((await state(ana, id)).changed, true);
      assert.doesNotMatch((await L.visit(L.host('padaria-sol'))).text, /Texto novo/);
      await act(ana, 'publicar', id); const r = await act(ana, 'andamento', id);
      assert.equal(r.json.site.live_version, 3); assert.equal(r.json.deployments[0].kind, 'atualizacao'); assert.match((await L.visit(L.host('padaria-sol'))).text, /Texto novo/);
    });
    await t('voltar para uma versão já publicada', async () => {
      await act(ana, 'publicar', id, { numero: 2 }); const r = await act(ana, 'andamento', id);
      assert.equal(r.json.deployments[0].kind, 'recuperacao'); assert.equal(r.json.site.live_version, 2); assert.doesNotMatch((await L.visit(L.host('padaria-sol'))).text, /Texto novo/);
    });

    /* ---------- Falhas ---------- */
    const wake = () => db.sql("update public.lks_deployments set next_attempt_at=now(), lease_until=now()-interval '1 second' where status in ('na_fila','preparando','publicando','verificando')");
    await t('hospedagem fora do ar: tenta de novo com espera e o site antigo continua', async () => {
      L.fault.on = (q) => (q.method === 'PUT' && q.url.includes('/release/') ? 503 : null);
      await act(ana, 'publicar', id); let r = await act(ana, 'andamento', id);
      assert.equal(r.json.site.status, 'aguardando_processamento'); assert.equal(r.json.deployments[0].error_code, 'hosting_down'); assert(L.fault.calls >= 3);
      assert.equal((await L.visit(L.host('padaria-sol'))).status, 200);
      r = await act(ana, 'andamento', id); assert.equal(r.json.deployments[0].attempts, 1, 'respeita a espera');
      L.fault.on = null; wake(); r = await act(ana, 'andamento', id);
      assert.equal(r.json.site.status, 'publicado'); assert.equal(r.json.site.live_version, 3); assert.equal(r.json.deployments[0].attempts, 2);
    });
    await t('depois de 5 tentativas desiste, avisa e mantém a versão anterior no ar', async () => {
      L.fault.on = (q) => (q.url.includes('/release/') && q.method === 'PUT' ? 500 : null);
      await act(ana, 'publicar', id, { numero: 2 });
      for (let i = 0; i < 5; i++) { wake(); await act(ana, 'andamento', id); }
      L.fault.on = null; const r = await state(ana, id);
      assert.equal(r.site.status, 'falha'); assert.equal(r.deployments[0].status, 'falhou'); assert.equal(r.deployments[0].attempts, 5);
      assert.equal(r.site.live_version, 3); assert.match((await L.visit(L.host('padaria-sol'))).text, /Texto novo/);
    });
    await t('site pago que falhou volta para a fila sozinho depois de 30 minutos, sem ninguém clicar', async () => {
      const runs = () => Number(db.sql(`select count(*) from public.lks_deployments where project_id='${id}'`)), before = runs(); assert.equal((await state(ana, id)).site.retrying, true);
      const age = (m) => db.sql(`update public.lks_deployments set finished_at=now()-interval '${m} minutes' where project_id='${id}' and status='falhou'; delete from public.lks_rate where key='insistir'`);
      age(20); await L.queue(); assert.equal(runs(), before, 'espera 30 minutos');
      age(31); await L.queue(); assert.equal(runs(), before + 1); const r = await state(ana, id); assert.equal(r.site.status, 'publicado'); assert.equal(r.site.live_version, 2, 'publica a versão que o cliente pediu'); assert.equal(r.site.retrying, false);
      db.sql(`update public.lks_sites set status='aguardando_processamento' where project_id='${id}'; update public.lks_sites set status='falha' where project_id='${id}'`);
      const last = (v) => db.sql(`update public.lks_deployments set ${v} where id=(select id from public.lks_deployments where project_id='${id}' order by created_at desc limit 1)`);
      last("status='falhou', error_code='empty_site', finished_at=now()-interval '9 hours'"); db.sql("delete from public.lks_rate where key='insistir'"); await L.queue(); assert.equal(runs(), before + 1, 'falha do conteúdo não se repete'); assert.equal((await state(ana, id)).site.retrying, false);
      last("error_code='hosting_down'"); db.sql(`update public.lks_sites set paid_until=now()-interval '1 minute' where project_id='${id}'; delete from public.lks_rate where key='insistir'`); await L.queue(); assert.equal(runs(), before + 1, 'plano vencido não insiste');
      L.pay(id); db.sql("delete from public.lks_rate where key='insistir'"); await L.queue(); assert.equal((await state(ana, id)).site.status, 'publicado');
      await act(ana, 'publicar', id, { numero: 3 }); await act(ana, 'andamento', id); assert.equal((await state(ana, id)).site.live_version, 3);
    });
    await t('endereço que não responde: não diz que publicou e devolve a versão anterior', async () => {
      const real = process.env.LKS_SITES_URL; process.env.LKS_SITES_URL = 'http://{host}:1'; process.env.LKS_CHECK_MS = '500';
      await act(ana, 'publicar', id, { numero: 2 }); await act(ana, 'andamento', id);
      process.env.LKS_SITES_URL = real; process.env.LKS_CHECK_MS = '9000';
      const r = await state(ana, id); assert.match(r.deployments[0].error_code, /^not_reachable:ECONNREFUSED/); assert.notEqual(r.site.status, 'publicado');
      await sleep(5200); assert.match((await L.visit(L.host('padaria-sol'))).text, /Texto novo/);
      assert.equal((await act(ana, 'cancelar', id)).json.site.status, 'publicado');
    });
    await t('vigia: site no ar que parou de abrir é religado sozinho; se não der, avisa uma vez', async () => {
      const M = require('../../api/_lib/publicacao'), H = require('../../api/_lib/hospedagem'), host = L.host('padaria-sol').split(':')[0], s = L.site(id), said = (a) => Number(db.sql(`select count(*) from public.lks_audit where action='${a}' and project_id='${id}'`));
      const row = () => db.sql(`select status || live_release || live_version || rev from public.lks_sites where project_id='${id}'`), before = row();
      let r = await M.watch(); assert(r.vistos >= 1); assert.equal(r.fora + r.religados, 0, 'site bom não gera aviso');
      const rev = Number(db.sql(`select rev from public.lks_sites where project_id='${id}'`));
      await H.setHost(host, { state: 'off', site: s.storage_key, rev }); await sleep(5200); assert.notEqual((await L.visit(L.host('padaria-sol'))).status, 200);
      r = await M.watch(); assert.equal((await L.visit(L.host('padaria-sol'))).status, 200, 'voltou sem ninguém clicar'); assert.deepEqual([r.religados, r.fora, said('site_religado'), said('site_fora')], [1, 0, 1, 0]);
      const real = process.env.LKS_SITES_URL; process.env.LKS_SITES_URL = 'http://{host}:1'; assert.equal((await M.watch()).fora, 1); assert.equal((await M.watch()).fora, 1); process.env.LKS_SITES_URL = real;
      assert.equal(said('site_fora'), 1, 'não repete o registro'); assert.equal(db.sql("select kind || audience || (detail->>'motivo') from public.lks_notices where kind='site_fora'"), 'site_foradononot_reachable:ECONNREFUSED');
      L.fault.on = (q) => (q.url.includes('/_lks/') ? 503 : null); await M.watch(); await M.watch(); L.fault.on = null; assert.equal(db.sql("select count(*) from public.lks_notices where key like 'fora:%:geral'"), '1', 'hospedagem inteira fora: um aviso só');
      db.sql(`update public.lks_sites set status='suspenso' where project_id='${id}'`); assert.equal((await M.watch()).vistos, 0, 'suspenso não é vigiado'); db.sql(`update public.lks_sites set status='publicado' where project_id='${id}'`);
      assert.equal(row().replace(/\d+$/, ''), before.replace(/\d+$/, ''), 'a vigia não muda o site'); db.sql("delete from public.lks_rate where key='vigiar'"); assert.equal((await L.queue()).json.etapas.vigiar, 'ok');
    });
    await t('foto sumida é falha definitiva, sem insistir', async () => {
      const data = project('Quebrado'); data.sections[0].img = `lks:${'1'.repeat(64)}.png`;
      assert.equal((await save(ana, data, { id })).code, 'photos_not_sent');
      const lost = png(9, 9, 9); data.sections[0].img = (await api(ana, 'POST', 'projetos', { acao: 'foto', id, data: dataUrl(lost) })).json.ref;
      assert.equal((await save(ana, data, { id })).status, 200); await require('../../api/_lib/hospedagem').dropAsset(L.site(id).storage_key, `${sha(lost)}.png`); await act(ana, 'publicar', id); const r = await act(ana, 'andamento', id);
      assert.equal(r.json.deployments[0].status, 'falhou'); assert.equal(r.json.deployments[0].error_code, 'asset_missing'); assert.equal(r.json.deployments[0].attempts, 1); assert.equal(r.json.site.live, true);
    });
    await t('processo que caiu no meio é retomado pela fila', async () => {
      await save(ana, project('Padaria Sol', { tagline: 'Retomada' }), { id }); await act(ana, 'publicar', id);
      const lost = (await db.rest(db.service, 'POST', 'rpc/lks_claim', { p_project: id })).data; assert.equal(lost.project_id, id);
      await db.rest(db.service, 'POST', 'rpc/lks_step', { p_deployment: lost.id, p_lease: lost.lease, p_status: 'publicando' });
      await act(ana, 'andamento', id); assert.equal((await state(ana, id)).site.status, 'publicando', 'trava ainda vale');
      wake(); assert.equal((await L.queue('errado')).status, 401); const q = await L.queue(); assert.equal(q.json.ok, true, JSON.stringify(q.json));
      assert.equal((await state(ana, id)).site.status, 'publicado'); assert.match((await L.visit(L.host('padaria-sol'))).text, /Retomada/);
      /* o processo antigo acorda tarde: não consegue mais mexer */
      assert.equal((await db.rest(db.service, 'POST', 'rpc/lks_finish', { p_deployment: lost.id, p_lease: lost.lease, p_files: 1, p_bytes: 1, p_url: 'x' })).data, false);
    });
    await t('dois processos ao mesmo tempo: só um publica', async () => {
      await act(ana, 'publicar', id); L.fault.log.length = 0;
      await Promise.all([act(ana, 'andamento', id), act(ana, 'andamento', id), L.queue(), L.queue()]);
      assert.equal(L.fault.log.filter((l) => l.startsWith('PUT') && l.includes('/release/')).length, 1);
      const r = await state(ana, id); assert.equal(r.site.status, 'publicado'); assert.equal(r.deployments[0].attempts, 1);
    });
    await t('suspensão no meio da publicação vence', async () => {
      await act(ana, 'publicar', id);
      L.fault.on = (q) => { if (q.method === 'PUT' && q.url.includes('/release/')) { L.fault.on = null; db.sql(`select public.lks_take_down('${id}', null, 'sistema', 'suspender', 'teste')`); } return null; };
      await act(ana, 'andamento', id); const r = await state(ana, id);
      assert.equal(r.site.status, 'suspenso'); assert.equal(r.deployments[0].status, 'cancelada');
      await sleep(5200); assert.equal((await L.visit(L.host('padaria-sol'))).status, 503);
      assert.equal((await act(ana, 'publicar', id)).code, 'suspended'); assert.equal((await act(ana, 'despublicar', id)).code, 'suspended');
      db.sql(`select public.lks_reactivate('${id}', null, 'sistema')`);
    });
    await t('ordem perdida pela hospedagem é refeita pela fila', async () => {
      db.sql(`alter table public.lks_sites disable trigger lks_sites_guard; update public.lks_sites set updated_at=now()-interval '1 minute' where project_id='${id}'; alter table public.lks_sites enable trigger lks_sites_guard`);
      await L.queue(); await sleep(5200); assert.equal((await L.visit(L.host('padaria-sol'))).status, 200);
      const s = L.site(id); assert.equal(s.synced_rev, s.rev);
    });
    await t('trocar o endereço move o site e desliga o antigo', async () => {
      assert.equal((await act(ana, 'endereco', id, { nome: 'nova-padaria' })).status, 200); await L.queue(); await sleep(5200);
      assert.equal((await L.visit(L.host('nova-padaria'))).status, 200); assert.equal((await L.visit(L.host('padaria-sol'))).status, 404);
      const other = (await api(bia, 'GET', 'projetos', { acao: 'listar' })).json.projects[0].id;
      assert.equal((await act(bia, 'endereco', other, { nome: 'padaria-sol' })).code, 'slug_invalid', 'endereço antigo fica guardado para o dono');
    });
    await t('tirar do ar, publicar de novo e excluir', async () => {
      assert.equal((await act(ana, 'despublicar', id)).json.site.status, 'despublicado'); await sleep(5200); assert.equal((await L.visit(L.host('nova-padaria'))).status, 404);
      assert.equal((await act(ana, 'despublicar', id)).code, 'already_done');
      await act(ana, 'publicar', id); assert.equal((await act(ana, 'andamento', id)).json.site.status, 'publicado'); assert.equal((await L.visit(L.host('nova-padaria'))).status, 200);
      await api(ana, 'POST', 'projetos', { acao: 'excluir', id }); await sleep(5200); assert.equal((await L.visit(L.host('nova-padaria'))).status, 404);
      assert.equal((await api(ana, 'POST', 'projetos', { acao: 'recuperar', id })).status, 200); assert.equal((await state(ana, id)).site.status, 'despublicado');
    });
    await t('30 dias depois de excluído, some do banco e da hospedagem', async () => {
      const key = L.site(id).storage_key; await api(ana, 'POST', 'projetos', { acao: 'excluir', id });
      db.sql(`update public.lks_projects set deleted_at=now()-interval '31 days' where id='${id}'; delete from public.lks_rate where key='faxina'`);
      await L.queue(); await L.queue();
      assert.equal(db.sql(`select count(*) from public.lks_projects where id='${id}'`), '0'); assert.equal(db.sql('select count(*) from public.lks_cleanup'), '0');
      assert.equal((await require('../../api/_lib/hospedagem').storage(key)).objects, 0); assert(Number(db.sql(`select count(*) from public.lks_audit where project_id='${id}'`)) > 10);
    });
    await t('a configuração diz se a IA está ligada, sem mostrar a chave', async () => {
      const old = process.env.ANTHROPIC_API_KEY, ask = async () => (await api(null, 'GET', 'publicacao', { acao: 'config' }));
      try {
        delete process.env.ANTHROPIC_API_KEY; assert.equal((await ask()).json.ia, false);
        process.env.ANTHROPIC_API_KEY = 'segredo-xyz'; const r = await ask(); assert.equal(r.json.ia, true); assert.ok(!r.body.toString().includes('segredo'));
      } finally { if (old === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = old; }
    });
    await t('sem configuração, avisa em vez de fingir', async () => {
      const k = process.env.LKS_HOSTING_TOKEN; delete process.env.LKS_HOSTING_TOKEN;
      assert.equal((await api(null, 'GET', 'publicacao', { acao: 'config' })).json.enabled, false); assert.equal((await act(ana, 'publicar', id)).status, 503); assert.equal((await L.queue()).status, 503);
      process.env.LKS_HOSTING_TOKEN = k;
    });
  } finally { await L.stop(); }
  end();
})().catch((e) => { error(e); process.exit(1); });
