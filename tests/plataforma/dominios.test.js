'use strict';
/** Domínio próprio: normalização, posse pela troca dos servidores DNS, disputa entre contas, abandono. DNS com protocolo real; a conta da Cloudflare é simulada. */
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
    const verify = async (who = ana, project = id, dom = d) => (await post(who, 'verificar_dominio', project, { dominio: dom.id })).json.domains.find((x) => x.id === dom.id);
    const ask = async (who, pid, nome) => { const r = await post(who, 'dominio', pid, { nome }); assert.equal(r.status, 200, r.body.toString()); return r.json.domains.find((x) => x.root === N.normalize(nome).root); };
    await t('consulta se já está registrado e se já tem e-mail', async () => {
      dns.zone['padaria-sol.com.br'] = { NS: ['ns1.provedor.com'], MX: ['mail.provedor.com'] }; const q = async (nome) => (await api(ana, 'GET', 'publicacao', { acao: 'dominio', nome })).json;
      assert.deepEqual(await q('padaria-sol.com.br'), { host: 'www.padaria-sol.com.br', root: 'padaria-sol.com.br', www: true, registered: true, included: true, mail: true }); const free = await q('livre-mesmo.com.br'); assert.equal(free.registered, false); assert.equal(free.included, true); assert.equal((await q('livre-mesmo.store')).included, false);
    });
    await t('exige o domínio contratado e a posse do projeto', async () => {
      assert.equal((await post(bia, 'dominio', id, { nome: 'x.com.br' })).status, 404); L.pay(id, 'mensal'); assert.equal((await post(ana, 'dominio', id, { nome: 'x.com.br' })).code, 'domain_plan_required'); L.pay(id, 'dominio'); assert.deepEqual(cf.names(), []);
    });
    await t('pedir mostra os dois servidores, copia o e-mail que já existia e não coloca nada no ar', async () => {
      cf.state.found = [{ type: 'MX', name: 'padaria-sol.com.br', content: 'mail.provedor.com', priority: 10 }, { type: 'A', name: 'www.padaria-sol.com.br', content: '1.2.3.4', proxied: false }];
      d = await ask(ana, id, 'padaria-sol.com.br'); cf.state.found = []; assert.equal(d.status, 'aguardando_dns'); assert.equal(d.error_code, 'ns_missing'); assert.deepEqual(d.servers, cf.NS); assert.equal(d.proof, null); assert(!('token' in d));
      assert.equal((await post(ana, 'dominio', id, { nome: 'www.padaria-sol.com.br' })).code, 'already_done'); assert.equal((await L.visit('www.padaria-sol.com.br')).status, 404);
      assert.equal((await post(bia, 'verificar_dominio', other, { dominio: d.id })).status, 404); assert.equal((await post(bia, 'remover_dominio', other, { dominio: d.id })).status, 404);
      assert.equal((await db.rest(bia.token, 'GET', 'lks_domains?select=token')).data.length, 0); assert.equal((await db.rest(ana.token, 'GET', 'lks_domains?select=cf_id')).status, 403); assert.equal((await db.rest(ana.token, 'GET', 'lks_domains?select=proven')).status, 403);
    });
    await t('domínio ainda não registrado avisa e segue sozinho depois da compra', async () => {
      const x = await ask(ana, id, 'vou-comprar.com.br'); assert.equal(x.error_code, 'not_registered'); assert.deepEqual(x.servers, []); dns.zone['vou-comprar.com.br'] = { NS: ['a.auto.dns.br'] };
      const y = await verify(ana, id, x); assert.equal(y.error_code, 'ns_missing'); assert.deepEqual(y.servers, cf.NS); await post(ana, 'remover_dominio', id, { dominio: x.id }); assert.deepEqual(cf.names(), ['padaria-sol.com.br']);
    });
    await t('nada vai ao ar antes de a rede confirmar a troca', async () => {
      assert.equal((await verify()).error_code, 'ns_missing'); L.point(d.root); const x = await verify(); assert.equal(x.error_code, 'ns_waiting'); assert.equal(x.status, 'aguardando_dns'); assert(cf.state.checks > 0); assert.deepEqual(cf.zone(d.root).routes, []); assert.equal((await L.visit(d.host)).status, 404);
    });
    await t('com a troca confirmada: endereço, rota e só então ativo; o e-mail do cliente continua', async () => {
      cf.state.ready = true; let x = await verify(); for (let i = 0; i < 3 && x.status !== 'ativo'; i++) { await sleep(5200); x = await verify(); } assert.equal(x.status, 'ativo', x.error_code); const page = await L.visit(d.host); assert.equal(page.status, 200); assert.match(page.text, /Pão fresco/);
      const z = cf.zone(d.root); assert.deepEqual(z.routes.map((r) => [r.pattern, r.script]), [['www.padaria-sol.com.br/*', 'lks-sites'], ['padaria-sol.com.br/*', 'lks-sites']]);
      assert.deepEqual(z.dns.map((r) => `${r.type} ${r.name} ${r.content}`).sort(), ['AAAA padaria-sol.com.br 100::', 'AAAA www.padaria-sol.com.br 100::', 'MX padaria-sol.com.br mail.provedor.com']);
      const bare = await L.visit(d.root); assert.equal(bare.status, 301); assert.match(bare.headers.location, /\/\/www\.padaria-sol\.com\.br/); assert.equal((await L.visit(L.host('padaria-sol'))).status, 200);
      await verify(); assert.equal(z.routes.length, 2); assert.equal(z.dns.length, 3);
    });
    await t('republicar atualiza o domínio também', async () => {
      const data = project(); data.sections[0].heading = 'Novidade no domínio'; await api(ana, 'POST', 'projetos', { acao: 'salvar', id, project: data }); await post(ana, 'publicar', id); await post(ana, 'andamento', id); await sleep(5200); assert.match((await L.visit(d.host)).text, /Novidade no domínio/);
    });
    await t('outra conta não toma um domínio em uso, nem um nome diferente do mesmo domínio', async () => {
      for (const nome of [d.host, `loja.${d.root}`]) {
        const mine = await ask(bia, other, nome); assert.equal(mine.error_code, 'domain_taken'); assert.equal((await verify(bia, other, mine)).error_code, 'domain_taken'); assert.match(mine.proof.value, /^lks=[0-9a-f]{64}$/); assert.equal(mine.proof.name, `_lks-verificacao.${d.root}`);
        assert.throws(() => db.sql(`do $$ begin if public.lks_domain_verified('${mine.id}') is null then return; end if; raise exception 'ocupado'; end $$`), /ocupado/);
        await post(bia, 'remover_dominio', other, { dominio: mine.id });
      }
      assert.deepEqual(cf.names(), [d.root]); assert.match((await L.visit(d.host)).text, /Novidade no domínio/); assert.equal((await verify()).status, 'ativo');
    });
    await t('quem comprou o domínio de outra pessoa prova pelo TXT e assume; o site antigo sai de lá', async () => {
      const mine = await ask(bia, other, d.host); L.point(d.root, false); dns.zone[mine.proof.name] = { TXT: [mine.proof.value] };
      let x = await verify(bia, other, mine); assert.equal(x.error_code, 'ns_missing'); assert.equal((await api(ana, 'GET', 'publicacao', { acao: 'situacao', id })).json.domains.length, 0); assert.equal(cf.zone(d.root).routes.length, 0);
      L.point(d.root); for (let i = 0; i < 3 && x.status !== 'ativo'; i++) { await sleep(5200); x = await verify(bia, other, mine); } assert.equal(x.status, 'ativo', x.error_code); assert.doesNotMatch((await L.visit(d.host)).text, /Novidade no domínio/);
      const back = await post(bia, 'remover_dominio', other, { dominio: mine.id }); assert.equal(back.json.domains.length, 0); delete dns.zone[mine.proof.name]; await sleep(5200); assert.equal((await L.visit(d.host)).status, 404); assert.deepEqual(cf.names(), []); assert.equal((await L.visit(L.host('loja-bia'))).status, 200);
    });
    await t('domínio removido que ainda aponta para a LKS não pode ser tomado por outra conta; o último dono religa direto', async () => {
      const evil = await ask(ana, id, d.host); assert.equal(evil.error_code, 'ns_old'); for (let i = 0; i < 3; i++) assert.equal((await verify(ana, id, evil)).error_code, 'ns_old'); assert.equal((await L.visit(d.host)).status, 404); assert.deepEqual(cf.zone(d.root).routes, []);
      assert.throws(() => db.sql(`select public.lks_domain_verified('${evil.id}')`), /not_proven/); await post(ana, 'remover_dominio', id, { dominio: evil.id });
      const again = await ask(bia, other, d.host); assert.notEqual(again.error_code, 'ns_old'); assert.notEqual(again.status, 'aguardando_dns'); await post(bia, 'remover_dominio', other, { dominio: again.id });
    });
    await t('pedido anterior de outra conta não rouba a troca feita pelo dono', async () => {
      dns.zone['da-ana.com.br'] = { NS: ['a.auto.dns.br'] }; const first = await ask(bia, other, 'da-ana.com.br'), real2 = await ask(ana, id, 'da-ana.com.br'); assert.equal(real2.error_code, 'domain_taken'); assert.deepEqual(real2.servers, []); assert(real2.proof);
      dns.zone[real2.proof.name] = { TXT: [real2.proof.value] }; assert.equal((await verify(ana, id, real2)).error_code, 'ns_missing'); assert.equal((await api(bia, 'GET', 'publicacao', { acao: 'situacao', id: other })).json.domains.length, 0); assert.equal((await post(bia, 'verificar_dominio', other, { dominio: first.id })).status, 404);
      await post(ana, 'remover_dominio', id, { dominio: real2.id });
    });
    await t('o domínio da própria LKS e os que já estavam na conta nunca são usados nem apagados', async () => {
      cf.own.name = 'outro-da-lks.com'; dns.zone['outro-da-lks.com'] = { NS: cf.NS }; const x = await ask(ana, id, 'outro-da-lks.com'); assert.equal(x.error_code, 'domain_reserved'); await post(ana, 'remover_dominio', id, { dominio: x.id });
      await N.removeHostname({ host: 'www.outro-da-lks.com', raiz: 'x.com', cf_id: cf.own.id }); assert(cf.zone('outro-da-lks.com')); assert.deepEqual([cf.own.dns, cf.own.routes], [[], []]); cf.own.name = 'lksdigital.com.br';
    });
    const online = async () => { L.point('padaria-sol.com.br', false); d = await ask(ana, id, 'padaria-sol.com.br'); L.point(d.root); let x = await verify(); for (let i = 0; i < 3 && x.status !== 'ativo'; i++) { await sleep(5200); x = await verify(); } assert.equal(x.status, 'ativo', x.error_code); };
    await t('domínio abandonado é desligado depois de 3 conferências', async () => {
      await online(); L.point(d.root, false); for (let i = 0; i < 2; i++) { due(); await L.queue(); } assert.equal((await api(ana, 'GET', 'publicacao', { acao: 'situacao', id })).json.domains[0].error_code, 'ns_missing');
      due(); await L.queue(); await L.queue(); assert.equal((await api(ana, 'GET', 'publicacao', { acao: 'situacao', id })).json.domains.length, 0); assert.deepEqual(cf.names(), []); await sleep(5200); assert.equal((await L.visit(d.host)).status, 404);
    });
    await t('DNS ou Cloudflare fora do ar não desliga nada', async () => {
      await online(); cf.state.down = true; assert.equal((await post(ana, 'verificar_dominio', id, { dominio: d.id })).code, 'certificate_down'); for (let i = 0; i < 4; i++) { due(); await L.queue(); } cf.state.down = false; assert.equal((await L.visit(d.host)).status, 200); assert.equal((await verify()).status, 'ativo');
      const conn = process.env.LKS_DNS_SERVER; process.env.LKS_DNS_SERVER = '127.0.0.1:1'; for (let i = 0; i < 4; i++) { due(); await L.queue(); } process.env.LKS_DNS_SERVER = conn; assert.equal((await L.visit(d.host)).status, 200);
    });
    await t('domínio vencido: 7 dias depois só o endereço próprio para; renovar religa sem refazer nada', async () => {
      const set = (days) => db.sql(`update public.lks_sites set domain_until=now()-interval '${days} days' where project_id='${id}'`), slug = L.host('padaria-sol');
      set(6); await L.queue(); assert.equal((await L.visit(d.host)).status, 200, 'na tolerância continua');
      set(8); await L.queue(); await sleep(5200); assert.equal((await L.visit(d.host)).status, 404); assert.equal((await L.visit(slug)).status, 200, 'o endereço da LKS não para'); assert.equal(L.site(id).status, 'publicado');
      assert.equal(db.sql(`select count(*) from public.lks_domains where project_id='${id}'`), '1', 'o cadastro do domínio fica'); await L.queue(); assert.equal(db.sql(`select count(*) from public.lks_audit where action='dominio_vencido' and project_id='${id}'`), '1');
      const o = (await api(ana, 'POST', 'pagamentos', { acao: 'criar', id, plano: 'dominio' })).json.order; assert.deepEqual([o.kind, o.amount_cents], ['dominio', 14990]); const hosting = L.site(id).paid_until;
      await L.notify(L.mp.pay(o.id, 149.9)); await sleep(5200); assert.equal((await L.visit(d.host)).status, 200); assert.equal(L.site(id).paid_until, hosting, 'o domínio não mexe na hospedagem');
    });
    await t('terminação mais cara não é registrada pelo preço comum', async () => {
      assert.equal((await post(bia, 'dominio', other, { nome: 'caro.store', registrar: true })).code, 'domain_costlier'); assert.equal(db.sql(`select count(*) from public.lks_domains where project_id='${other}'`), '0');
    });
    await t('suspender e excluir valem para o domínio também', async () => {
      db.sql(`select public.lks_take_down('${id}', null, 'equipe', 'suspender', 'x')`); await require('../../api/_lib/publicacao').syncSite(id); await sleep(5200); assert.equal((await L.visit(d.host)).status, 503);
      db.sql(`select public.lks_reactivate('${id}', null, 'equipe')`); await api(ana, 'POST', 'projetos', { acao: 'excluir', id }); await sleep(5200); assert.equal((await L.visit(d.host)).status, 404);
      db.sql(`delete from public.lks_projects where id='${id}'`); await L.queue(); assert.deepEqual(cf.names(), []); assert.equal(db.sql('select count(*) from public.lks_cleanup'), '0');
    });
    const HOLDER = { nome: 'Bia Souza Lima', documento: '529.982.247-25', telefone: '(14) 99999-0000', endereco: 'Rua das Flores, 10, Centro, Bauru, SP', cep: '17010-000' };
    await t('registro no nome do cliente: dados conferidos, só o proprietário vê, e somem quando o registro termina', async () => {
      const ask = (titular) => post(bia, 'dominio', other, { nome: 'titular.com.br', registrar: true, titular }), n = () => Number(db.sql('select count(*) from public.lks_domain_holders'));
      for (const [change, code] of [[{ nome: 'x' }, 'holder_name'], [{ documento: '529.982.247-26' }, 'holder_document'], [{ documento: '111.111.111-11' }, 'holder_document'], [{ documento: '11.222.333/0001-81' }, 'holder_responsible'], [{ documento: '11.222.333/0001-82' }, 'holder_document'], [{ telefone: '123' }, 'holder_phone'], [{ endereco: 'Rua' }, 'holder_address'], [{ cep: '1' }, 'holder_zip']]) assert.equal((await ask({ ...HOLDER, ...change })).code, code);
      assert.equal((await ask()).code, 'holder_name'); assert.equal(db.sql(`select count(*) from public.lks_domains where project_id='${other}'`), '0', 'sem titular não há pedido');
      const { holder } = require('../../api/_lib/dominios'); assert.equal(holder({ ...HOLDER, documento: '12.ABC.345/01DE-35', responsavel: 'Bia Souza Lima' }).documento, '12ABC34501DE35');
      const made = await ask(HOLDER); assert.equal(made.status, 200, made.body.toString()); const x = made.json.domains[0]; assert.equal(n(), 1); assert(!/52998224725|Flores/.test(made.body.toString()));
      assert.equal(db.sql(`set role authenticated; select set_config('request.jwt.claims', '{"sub":"${ana.id}","aal":"aal1"}', false); select count(*) from public.lks_domain_holders`).split('\n').pop(), '0', 'outra conta não vê');
      assert.throws(() => db.sql('set role anon; select * from public.lks_domain_holders')); assert.throws(() => db.sql('set role service_role; select * from public.lks_domain_holders'));
      const data = (await api(bia, 'GET', 'conta', { acao: 'exportar' })).json; assert.equal(data.titulares_de_dominio[0].document, '52998224725');
      const boss = await db.signUp('chefe@teste.dev'); const see = (role) => { db.sql(`insert into public.lks_admins (user_id, role) values ('${boss.id}', '${role}') on conflict (user_id) do update set role = excluded.role`); return () => api(boss, 'GET', 'admin', { acao: 'titular', dominio: x.id }); };
      const go = see('equipe'); await L.panel(boss); assert.equal((await go()).code, 'role_denied'); assert.throws(() => db.sql(`select public.lks_domain_holder('${boss.id}', '${x.id}')`), /role_denied/);
      const t1 = await see('proprietario')(); assert.equal(t1.status, 200, t1.body.toString()); assert.deepEqual([t1.json.titular.documento, t1.json.titular.cep, t1.json.titular.telefone], ['52998224725', '17010000', '14999990000']);
      const log = db.sql("select detail::text from public.lks_audit where action='titular_visto'"); assert(log.includes('titular.com.br') && !log.includes('52998224725')); assert(!db.sql('select coalesce(string_agg(detail::text, 1::text), 1::text) from public.lks_notices').includes('52998224725'));
      db.sql(`update public.lks_domains set needs_registration=false where id='${x.id}'`); assert.equal(n(), 0, 'registro concluído apaga');
      await post(bia, 'remover_dominio', other, { dominio: x.id }); const again = (await ask(HOLDER)).json.domains[0]; assert.equal(n(), 1); await post(bia, 'remover_dominio', other, { dominio: again.id }); assert.equal(n(), 0, 'pedido cancelado apaga');
    });
    await t('limite de 3 e pedido esquecido expira', async () => {
      for (const n of ['a1.com', 'a2.com', 'a3.com']) await post(bia, 'dominio', other, { nome: n, registrar: true, titular: HOLDER }); assert.equal((await post(bia, 'dominio', other, { nome: 'a4.com' })).code, 'too_many_domains');
      db.sql("update public.lks_domains set expires_at=now()-interval '1 day'"); await L.queue(); assert.equal(db.sql('select count(*) from public.lks_domains'), '0');
    });
    await t('verificador nunca abre endereço interno', async () => {
      const { visit, isPublic } = require('../../api/_lib/rede'), keep = process.env.LKS_SITES_RESOLVE; delete process.env.LKS_SITES_RESOLVE;
      for (const ip of ['127.0.0.1', '10.1.1.1', '169.254.169.254', '192.168.0.1', '172.20.0.1', '100.64.0.1', '0.0.0.0', '::1', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1']) assert.equal(isPublic(ip), false, ip); assert(isPublic('8.8.8.8') && isPublic('2606:4700::1'));
      assert.equal((await visit(`http://127.0.0.1:${L.hosting}/`)).error, 'EPRIVATE'); assert.equal((await visit(`http://localhost:${L.hosting}/`)).error, 'EPRIVATE'); assert.equal((await visit(`http://[::1]:${L.hosting}/`)).error, 'EPRIVATE'); process.env.LKS_SITES_RESOLVE = keep;
    });
    await t('consumo medido chega ao banco e pode ser lido de novo sem somar em dobro', async () => {
      await sleep(400); const count = () => Number(db.sql(`select coalesce(sum(requests),0) from public.lks_usage_daily where project_id='${other}'`)); db.sql("delete from public.lks_rate where key='consumo'"); await L.queue(); const n = count(); assert(n > 0); db.sql("delete from public.lks_rate where key='consumo'"); await L.queue(); assert.equal(count(), n);
      const m = db.one(`select public.lks_month(date_trunc('month', now())::date) m`).m; assert(m.bytes > 1000 && m.publicacoes === 1 && m.no_ar === 1, JSON.stringify(m));
    });
    await t('sem a zona configurada, bloqueia a venda do domínio', async () => {
      const k = process.env.LKS_CF_API_TOKEN; delete process.env.LKS_CF_API_TOKEN; assert.equal((await post(bia, 'dominio', other, { nome: 'x.com' })).code, 'domain_not_configured'); assert.equal((await api(bia, 'POST', 'pagamentos', { acao: 'criar', id: other, plano: 'dominio' })).code, 'domain_not_configured'); process.env.LKS_CF_API_TOKEN = k;
    });
  } finally { await L.stop(); }
  end();
})().catch((e) => { real(e); process.exit(1); });
