'use strict';
/** Pagamentos: pedido, assinatura, consulta ao provedor, duplicidade, estorno, vencimento. O provedor é simulado; a assinatura é conferida com o SDK oficial quando ele está instalado. */
const assert = require('assert/strict');
const { start, project } = require('./plataforma');
const { runner, sleep } = require('./ambiente');
const real = console.error, logs = [];
console.error = (...a) => { logs.push(a.join(' ')); if (process.env.VERBOSE) real(...a); };

(async () => {
  const L = await start(), { t, end } = runner(), { api, db, mp } = L;
  try {
    const [ana, bia] = await Promise.all([db.signUp('ana@teste.dev'), db.signUp('bia@teste.dev')]);
    const novo = async (who, slug) => { const { id } = (await api(who, 'POST', 'projetos', { acao: 'salvar', project: project(slug) })).json; if (slug) await api(who, 'POST', 'publicacao', { acao: 'endereco', id, nome: slug }); return id; };
    const buy = (who, id, plano, extra) => api(who, 'POST', 'pagamentos', { acao: 'criar', id, plano, ...extra });
    const list = async (who, id) => (await api(who, 'GET', 'pagamentos', { acao: 'pedidos', id })).json.orders;
    const see = async (who, id) => (await api(who, 'GET', 'publicacao', { acao: 'situacao', id })).json;
    const domain = (id) => Math.round((Date.parse(L.site(id).domain_until) - Date.now()) / 864e5);
    const days = (id) => Math.round((Date.parse(L.site(id).paid_until) - Date.now()) / 864e5);
    const id = await novo(ana, 'padaria-sol');
    let order, paid;

    await t('preços do servidor iguais aos da tela', async () => {
      const window = {}; new Function('window', 'document', require('fs').readFileSync(`${__dirname}/../../js/config.js`, 'utf8'))(window, {});
      const P = window.LKS.precos, Plans = require('../../api/_lib/planos'), S = Plans.catalog(Plans.DEFAULT);
      assert.deepEqual([S.publicacao.centavos, S.mensalidade.centavos, S.publicacao_dominio.centavos, S.dominio.centavos], [P.publicacao + P.hospedagemMes, P.hospedagemMes, P.publicacao + P.hospedagemMes + P.dominioAno, P.dominioAno]);
    });
    await t('só cobra depois de provar que o site vai ao ar: fila, hospedagem, endereço e conteúdo', async () => {
      const none = async (code, why) => { const r = await buy(ana, id, 'mensal'); assert.equal(r.code, code, why + r.body.toString()); assert.equal(mp.state.made.length, 0, why); assert.deepEqual(await list(ana, id), [], why); assert.equal(L.site(id).status, 'nao_publicado', why); };
      const beat = db.sql("select started_at from public.lks_rate where key='fila-viva'"); assert(beat);
      db.sql("update public.lks_rate set started_at=now()-interval '6 minutes' where key='fila-viva'"); await none('publishing_paused', 'fila parada');
      assert.equal(db.sql("select detail->>'motivo' from public.lks_audit where action='cobranca_segurada'"), 'fila_parada'); await L.queue(); assert(db.sql("select 1 from public.lks_rate where key='fila-viva' and started_at > now()-interval '5 seconds'"));
      L.fault.on = (q) => (q.url.includes('/_lks/') ? 503 : null); await none('publishing_paused', 'hospedagem fora'); L.fault.on = null;
      const real = process.env.LKS_SITES_URL; process.env.LKS_SITES_URL = `http://localhost:${L.port}/?{host}`; await none('publishing_paused', 'endereço que cai em outro lugar'); process.env.LKS_SITES_URL = 'http://{host}:1'; await none('publishing_paused', 'endereço que não abre'); process.env.LKS_SITES_URL = real;
      assert.equal(db.sql("select count(*) from public.lks_audit where action='cobranca_segurada'"), '1', 'avisa uma vez por hora');
      const change = async (extra) => assert.equal((await api(ana, 'POST', 'projetos', { acao: 'salvar', id, project: project('padaria-sol', extra) })).status, 200);
      await change({ sections: [{ type: 'about', heading: 'Sobre', body: 'x', off: true }] }); await none('empty_site', 'site vazio');
      for (const f of ['Senha do banco', 'Número do cartão', 'CVV', 'Cartão de crédito', 'Código do SMS']) { await change({ sections: [{ type: 'form', heading: 'Fale', body: 'x', fields: ['Nome', f] }] }); await none('sensitive_form', f); }
      const { sensitive } = require('../../js/site-projeto'); for (const f of ['Nome', 'Telefone', 'Forma de pagamento', 'Vai pagar com cartão ou Pix?', 'Nome para o cartão de visita?', 'Mensagem', 'Pintura desejada']) assert.equal(sensitive(f), false, f);
      await change({}); assert.equal((await L.visit(L.host('padaria-sol'))).status, 404, 'o ensaio não coloca nada no ar'); assert.equal(db.sql('select count(*) from public.lks_deployments'), '0');
      db.sql("delete from public.lks_rate where key like 'pedido:%'"); /* os testes seguintes não herdam as tentativas deste */
    });
    await t('Pix: resposta estranha do provedor nunca vira código na tela', async () => {
      const MP = require('../../api/_lib/mercadopago'), { MP_API_URL } = process.env, fetchReal = global.fetch, oid = '22222222-2222-4222-8222-222222222222', o = { id: oid, kind: 'k', description: 'd', amount_cents: 7480, expires_at: new Date().toISOString() };
      const good = { id: 1, status: 'pending', external_reference: oid, currency_id: 'BRL', transaction_amount: 74.8, point_of_interaction: { transaction_data: { qr_code: `000201${'x'.repeat(60)}`, qr_code_base64: 'iVBORw0KGgo=' } } };
      const answer = (more, status = 201) => { global.fetch = async () => new Response(JSON.stringify({ ...good, ...more }), { status }); return MP.createPix(o, 'a@b.co', 'k'); }, data = (d) => ({ point_of_interaction: { transaction_data: { ...good.point_of_interaction.transaction_data, ...d } } });
      delete process.env.MP_API_URL; process.env.LKS_PUBLIC_URL = 'https://www.lksdigital.com.br';
      try {
        const p = await answer({}); assert.equal(p.id, '1'); assert.equal(p.image, 'data:image/png;base64,iVBORw0KGgo=');
        for (const bad of [{ transaction_amount: 1 }, { external_reference: '33333333-3333-4333-8333-333333333333' }, { currency_id: 'ARS' }, { status: 'rejected' }, { point_of_interaction: null }, data({ qr_code: 'https://golpe.com' }), data({ qr_code: '000201<script>alert(1)</script>\n' + 'x'.repeat(30) })]) await assert.rejects(answer(bad), (e) => e.code === 'payment_down', JSON.stringify(bad));
        assert.equal((await answer(data({ qr_code_base64: '"><img src=x>' }))).image, '', 'imagem inválida some; o código continua'); await assert.rejects(answer({}, 400), (e) => e.code === 'pix_refused');
      } finally { global.fetch = fetchReal; process.env.MP_API_URL = MP_API_URL; process.env.LKS_PUBLIC_URL = `http://localhost:${L.port}`; }
    });
    await t('no endereço de teste, chave que não é de conta de teste não cobra ninguém', async () => {
      const MP = require('../../api/_lib/mercadopago'), { MP_API_URL, LKS_PUBLIC_URL, MP_ACCESS_TOKEN } = process.env, fetchReal = global.fetch, o = { id: '22222222-2222-4222-8222-222222222222', description: 'd', amount_cents: 7480, expires_at: new Date().toISOString() }, make = () => MP.createPix(o, 'a@b.co', 'k');
      const sub = { id: 's1', project_id: 'p1', plan: 'mensal', starts_at: new Date(), amount_cents: 1490 };
      let calls, me; global.fetch = async (u) => { calls.push(new URL(u).pathname); return u.endsWith('/users/me') ? new Response(JSON.stringify(me), { status: me ? 200 : 500 }) : new Response(JSON.stringify({ id: 7, status: 'pending', external_reference: o.id, currency_id: 'BRL', transaction_amount: 74.8, point_of_interaction: { transaction_data: { qr_code: `000201${'x'.repeat(60)}` } } }), { status: 201 }); };
      delete process.env.MP_API_URL; process.env.LKS_PUBLIC_URL = 'https://teste.lksdigital.com.br'; process.env.LKS_RENOVACAO_CARTAO = '1';
      try {
        for (const [answer, code] of [[{ tags: ['normal'] }, 'payment_test_only'], [{}, 'payment_test_only'], [{ tags: 'test_user' }, 'payment_test_only'], [null, 'payment_down']]) for (const go of [make, () => MP.createSubscription(sub, 'a@b.co')]) { me = answer; calls = []; await assert.rejects(go(), (e) => e.code === code); assert.deepEqual(calls, ['/users/me'], 'nenhum pedido de pagamento saiu'); }
        me = { tags: ['normal', 'test_user'] }; calls = []; assert.equal((await make()).id, '7'); await make(); assert.equal(calls.filter((c) => c === '/users/me').length, 1, 'confere uma vez por chave');
        process.env.MP_ACCESS_TOKEN = 'APP_USR-outra'; me = { tags: [] }; await assert.rejects(make(), (e) => e.code === 'payment_test_only', 'trocar a chave confere de novo');
        process.env.LKS_PUBLIC_URL = 'https://www.lksdigital.com.br'; calls = []; await make(); assert.deepEqual(calls, ['/v1/payments'], 'no ar, nada muda');
      } finally { global.fetch = fetchReal; Object.assign(process.env, { MP_API_URL, LKS_PUBLIC_URL, MP_ACCESS_TOKEN }); delete process.env.LKS_RENOVACAO_CARTAO; }
    });
    await t('pedido: valor do servidor, sem aceitar valor do cliente', async () => {
      const r = await buy(ana, id, 'mensal', { amount: 1, amount_cents: 1, p_prices: { publicacao: { centavos: 1 } } }); assert.equal(r.status, 200, r.body.toString()); order = r.json.order.id;
      assert.equal(r.json.order.amount_cents, 7480); const sent = mp.state.made[0].body;
      assert.equal(sent.transaction_amount, 74.8); assert.equal(sent.payment_method_id, 'pix'); assert.equal(sent.payer.email, 'ana@teste.dev'); assert.match(r.json.pix.code, /^000201.*br\.gov\.bcb\.pix/); assert.match(r.json.pix.image, /^data:image\/png;base64,/); assert.equal(r.json.pix.amount_cents, 7480); assert(Date.parse(r.json.pix.until) > Date.now()); assert(!('url' in r.json)); assert.equal(sent.external_reference, order); assert(sent.notification_url.endsWith('/api/pagamentos?origem=mercadopago'));
      assert.equal(L.site(id).status, 'aguardando_pagamento');
    });
    await t('pedir de novo reaproveita o pedido, mesmo com cliques simultâneos', async () => {
      const all = await Promise.all([1, 2, 3, 4].map(() => buy(ana, id, 'mensal'))); assert(all.every((r) => r.json.order.id === order)); assert.equal(mp.state.made.length, 1); assert.equal((await list(ana, id)).length, 1);
    });
    await t('reabrir a tela mostra o mesmo código, só para o dono', async () => {
      const see = (who) => api(who, 'GET', 'pagamentos', { acao: 'pix', id }), first = (await see(ana)).json.pix; assert.equal(first.order, order); assert.equal(first.code, (await buy(ana, id, 'mensal')).json.pix.code); assert.equal(mp.state.made.length, 1);
      assert.equal((await see(bia)).status, 404); assert.equal((await see(null)).status, 401);
    });
    await t('só Pix: renovação no cartão não liga', async () => { const n = mp.state.calls.length, r = await api(ana, 'POST', 'pagamentos', { acao: 'renovar', id, email: 'a@b.co' }); assert.equal(r.code, 'pix_only'); assert.equal(mp.state.calls.length, n); assert.equal((await api(ana, 'GET', 'publicacao', { acao: 'config' })).json.renovacao, false); });
    await t('outra conta não paga, não vê e não confere pedido alheio', async () => {
      assert.equal((await buy(bia, id, 'mensal')).status, 404); assert.deepEqual(await list(bia, id), []); assert.equal((await api(bia, 'POST', 'pagamentos', { acao: 'conferir', id })).status, 404);
      assert.equal((await buy(null, id, 'mensal')).status, 401); assert.equal((await db.rest(bia.token, 'GET', 'lks_orders?select=id')).data.length, 0);
      assert((await db.rest(ana.token, 'PATCH', `lks_orders?id=eq.${order}`, { status: 'aprovado' })).status >= 401); assert((await db.rest(ana.token, 'GET', 'lks_payment_events')).status >= 401);
      assert((await db.rest(ana.token, 'POST', 'rpc/lks_apply_payment', { p_order: order, p_payment: '1', p_status: 'aprovado', p_amount: 7480, p_refunded: 0, p_method: '', p_detail: '' })).status >= 401);
    });
    await t('valor, dono e tipo do pedido são imutáveis até para o servidor', async () => { assert.throws(() => db.sql(`update public.lks_orders set amount_cents=1 where id='${order}'`), /order_locked/); assert.throws(() => db.sql(`delete from public.lks_orders where id='${order}'`), /append_only/); });
    await t('assinatura: falsa, ausente, antiga ou de outro id é recusada', async () => {
      paid = mp.pay(order, 74.8);
      assert.equal((await L.notify(paid, { secret: 'errado' })).status, 401); assert.equal((await L.notify(paid, { headers: { 'x-signature': '' } })).status, 401); assert.equal((await L.notify(paid, { ts: Date.now() - 36e5 })).status, 401);
      assert.equal((await L.notify(paid, { headers: mp.headers('123') })).status, 401); assert.equal((await L.notify(paid, { headers: { 'x-signature': 'ts=1,v1=zz' } })).status, 401); assert.equal(L.site(id).status, 'aguardando_pagamento');
    });
    await t('assinatura igual à do SDK oficial, com ts em segundos e milissegundos', async () => {
      let V; try { V = require(process.env.MP_SDK || 'mercadopago').WebhookSignatureValidator; } catch (_) { console.log('       (sem o SDK oficial: comparação não executada)'); }
      const M = require('../../api/_lib/mercadopago');
      for (const ts of [Date.now(), Math.floor(Date.now() / 1000)]) {
        const h = mp.headers('123456', { ts }); assert(M.validSignature({ signature: h['x-signature'], requestId: h['x-request-id'], dataId: '123456' }));
        if (V) { V.validate({ xSignature: h['x-signature'], xRequestId: h['x-request-id'], dataId: '123456', secret: mp.SECRET }); }
      }
    });
    await t('aviso válido sem pagamento aprovado no provedor não libera', async () => {
      const p = mp.pay(order, 74.8, 'pending'); assert.equal((await L.notify(p)).status, 200); assert.equal(L.site(id).status, 'aguardando_pagamento');
      for (const status of ['in_process', 'authorized']) { mp.set(p, { status, payment_type_id: 'credit_card' }); await L.notify(p); await L.notify(p); assert.equal(L.site(id).status, 'aguardando_pagamento', status); assert.equal((await list(ana, id))[0].status, 'pendente', status); }
      mp.set(p, { status: 'rejected', status_detail: 'cc_rejected_other_reason' }); await L.notify(p); assert.equal((await list(ana, id))[0].status, 'recusado'); assert.equal(L.site(id).status, 'aguardando_pagamento');
      assert.equal((await L.notify('555')).json.ignored, true); assert.equal((await L.notify(paid, { type: 'merchant_order' })).json.ignored, true);
    });
    await t('valor diferente, moeda diferente ou pedido desconhecido não libera', async () => {
      await L.notify(mp.pay(order, 1)); await L.notify(mp.pay(order, 74.8, 'approved', { currency_id: 'ARS' })); await L.notify(mp.pay('11111111-1111-4111-8111-111111111111', 74.8));
      assert.equal(L.site(id).status, 'aguardando_pagamento'); assert.equal(db.sql("select count(*) from public.lks_payment_events where outcome='valor_divergente'"), '1');
    });
    await t('provedor fora do ar: aviso responde erro para ser reenviado', async () => { mp.state.down = true; assert.equal((await L.notify(paid)).status, 503); mp.state.down = false; });
    await t('aprovado libera 1 mês e coloca a publicação na fila; repetido não soma', async () => {
      const all = await Promise.all([1, 2, 3, 4, 5].map(() => L.notify(paid))); assert(all.every((r) => r.status === 200));
      assert.equal(L.site(id).status, 'aguardando_processamento'); assert(days(id) >= 28 && days(id) <= 31); assert.equal(L.site(id).plan, 'mensal');
      await L.queue(); assert.equal(L.site(id).status, 'publicado'); assert.equal((await L.visit(L.host('padaria-sol'))).status, 200);
      const [bots, map] = await Promise.all(['/robots.txt', '/sitemap.xml'].map((p) => L.visit(L.host('padaria-sol'), p))); assert.match(bots.text, /Sitemap: http\S+padaria-sol\S+\/sitemap\.xml/); assert.match(map.text, /<loc>http\S+padaria-sol\S+\/<\/loc>/);
      assert.equal(db.sql(`select count(*) from public.lks_payment_events where outcome='liberado'`), '1');
    });
    await t('segundo pagamento do mesmo pedido é marcado para devolução, sem somar tempo', async () => {
      const before = L.site(id).paid_until, twice = mp.pay(order, 74.8); await L.notify(twice); assert.equal(L.site(id).paid_until, before); assert.equal(db.sql(`select outcome from public.lks_payment_events where payment_id='${twice}'`), 'duplicado');
      mp.set(twice, { status: 'refunded', transaction_amount_refunded: 74.8 }); await L.notify(twice); assert.equal(L.site(id).paid_until, before); assert.equal(L.site(id).status, 'publicado');
    });
    await t('próximo mês custa só a mensalidade, e não acumula além de um período', async () => {
      const r = await buy(ana, id, 'mensal'); assert.equal(r.json.order.amount_cents, 1490); await L.notify(mp.pay(r.json.order.id, 14.9)); assert(days(id) >= 58);
      assert.equal((await buy(ana, id, 'mensal')).code, 'already_paid'); assert.equal(L.site(id).status, 'publicado');
    });
    await t('aviso perdido: a volta do cliente e a fila encontram o pagamento', async () => {
      const x = await novo(bia, 'loja-da-bia'), r = await buy(bia, x, 'mensal'); mp.pay(r.json.order.id, 74.8);
      assert.equal((await api(bia, 'POST', 'pagamentos', { acao: 'conferir', id: x })).json.orders[0].status, 'aprovado');
      const y = await novo(bia, 'loja-dois'), q = await buy(bia, y, 'dominio'); assert.equal(q.json.order.amount_cents, 22470); mp.pay(q.json.order.id, 224.7); await L.queue();
      assert(days(y) >= 28 && days(y) <= 31, 'a hospedagem é mensal também para quem tem domínio'); assert(domain(y) >= 364);
    });
    await t('com domínio: pagar publica sozinho; hospedagem e domínio vencem e renovam separados', async () => {
      const x = await novo(bia, 'loja-anual'), first = (await buy(bia, x, 'dominio')).json.order; assert.deepEqual([first.kind, first.amount_cents], ['publicacao_dominio', 22470]);
      await L.notify(mp.pay(first.id, 209.8)); assert.equal(L.site(x).status, 'aguardando_pagamento', 'o valor sem a hospedagem não libera');
      const paid = mp.pay(first.id, 224.7); await L.notify(paid); await L.queue(); await L.queue(); /* na Cloudflare sai um site por minuto */ assert.equal(L.site(x).status, 'publicado'); assert.equal((await L.visit(L.host('loja-anual'))).status, 200);
      assert(days(x) >= 28 && days(x) <= 31); assert(domain(x) >= 364 && domain(x) <= 366);
      const month = (await buy(bia, x, 'mensal')).json.order; assert.deepEqual([month.kind, month.amount_cents], ['mensalidade', 1490]); await L.notify(mp.pay(month.id, 14.9)); assert(days(x) >= 58); assert(domain(x) <= 366, 'a hospedagem não mexe no domínio');
      const next = (await buy(bia, x, 'dominio')).json.order; assert.deepEqual([next.kind, next.amount_cents], ['dominio', 14990]); await L.notify(mp.pay(next.id, 149.9)); assert(domain(x) >= 729); assert(days(x) <= 62); assert.equal((await buy(bia, x, 'dominio')).code, 'already_paid');
      mp.set(paid, { status: 'refunded', transaction_amount_refunded: 224.7 }); await L.notify(paid); assert.equal(L.site(x).setup_paid_at, null); assert(domain(x) >= 364 && domain(x) <= 366, 'devolve só o ano deste pagamento'); assert.equal(L.site(x).status, 'publicado', 'o mês renovado continua valendo');
    });
    await t('quem já publicou acrescenta o domínio pagando só o ano, com a hospedagem em dia', async () => {
      const o = (await buy(ana, id, 'dominio')).json.order; assert.deepEqual([o.kind, o.amount_cents], ['dominio', 14990]); const until = L.site(id).paid_until;
      const p = mp.pay(o.id, 149.9); await L.notify(p); await L.notify(p); assert(domain(id) >= 364 && domain(id) <= 366); assert.equal(L.site(id).paid_until, until);
      mp.set(p, { status: 'refunded', transaction_amount_refunded: 149.9 }); await L.notify(p); assert.equal(L.site(id).status, 'publicado', 'devolver o domínio não tira o site do ar'); assert.equal(L.site(id).domain_off, true); assert.equal(L.site(id).paid_until, until); assert(L.site(id).setup_paid_at);
    });
    await t('trocar a escolha cancela o pedido aberto; se o antigo for pago, o dinheiro é reconhecido', async () => {
      const x = await novo(bia, 'troca-plano'), a = (await buy(bia, x, 'mensal')).json.order.id, b = (await buy(bia, x, 'dominio')).json.order.id; assert.notEqual(a, b);
      assert.deepEqual((await list(bia, x)).map((o) => o.status), ['pendente', 'cancelado']); await L.notify(mp.pay(a, 74.8)); assert.equal(L.site(x).domain_until, null); assert.equal(L.site(x).status, 'aguardando_processamento');
    });
    await t('estorno parcial só avisa; estorno total tira o período e suspende sem apagar', async () => {
      const x = await novo(bia, 'loja-estorno'), o = (await buy(bia, x, 'mensal')).json.order.id, p = mp.pay(o, 74.8); await L.notify(p); await L.queue(); await L.queue(); /* na Cloudflare sai um site por minuto */ assert.equal(L.site(x).status, 'publicado');
      mp.set(p, { transaction_amount_refunded: 10 }); await L.notify(p); assert.equal(L.site(x).status, 'publicado');
      mp.set(p, { status: 'refunded', transaction_amount_refunded: 74.8 }); await L.notify(p); const s = L.site(x);
      assert.equal(s.status, 'suspenso'); assert.equal(s.suspended_reason, 'pagamento'); assert.equal(s.setup_paid_at, null); assert.equal((await list(bia, x))[0].status, 'estornado');
      await sleep(5200); assert.equal((await L.visit(L.host('loja-estorno'))).status, 503); assert.equal((await api(bia, 'POST', 'publicacao', { acao: 'publicar', id: x })).status, 409);
      const again = await buy(bia, x, 'mensal'); assert.equal(again.json.order.amount_cents, 7480); await L.notify(mp.pay(again.json.order.id, 74.8)); assert.equal(L.site(x).status, 'publicado'); await sleep(5200); assert.equal((await L.visit(L.host('loja-estorno'))).status, 200);
    });
    await t('contestação no cartão também suspende', async () => {
      const x = await novo(bia, 'loja-contesta'), o = (await buy(bia, x, 'mensal')).json.order.id, p = mp.pay(o, 74.8, 'approved', { payment_type_id: 'credit_card' }); await L.notify(p); mp.set(p, { status: 'charged_back' }); await L.notify(p);
      assert.equal(L.site(x).status, 'suspenso'); assert.equal((await list(bia, x))[0].status, 'contestado');
    });
    await t('vencimento: 7 dias de tolerância, depois suspende; pagar traz de volta', async () => {
      const set = (d) => db.sql(`update public.lks_sites set paid_until=now()-interval '${d} days' where project_id='${id}'`);
      set(6); await L.queue(); assert.equal(L.site(id).status, 'publicado'); assert.equal((await api(ana, 'POST', 'publicacao', { acao: 'publicar', id })).status, 402);
      set(8); await L.queue(); assert.equal(L.site(id).status, 'suspenso'); const o = (await buy(ana, id, 'mensal')).json.order; assert.equal(o.amount_cents, 1490);
      await L.notify(mp.pay(o.id, 14.9)); assert.equal(L.site(id).status, 'publicado'); assert(days(id) >= 28 && days(id) <= 31);
    });
    await t('provedor fora do ar: ninguém é suspenso; quando volta, quem pagou continua e quem não pagou sai', async () => {
      const late = (x) => db.sql(`update public.lks_sites set paid_until=now()-interval '9 days' where project_id='${x}'`);
      const x = await novo(bia, 'pagou-atrasado'), first = (await buy(bia, x, 'mensal')).json.order; await L.notify(mp.pay(first.id, 74.8)); await L.queue(); await L.queue(); assert.equal(L.site(x).status, 'publicado');
      late(x); const o = (await buy(bia, x, 'mensal')).json.order; late(id); mp.pay(o.id, 14.9); /* pagou, mas o aviso se perdeu */
      mp.state.down = true; for (let i = 0; i < 3; i++) { const q = await L.queue(); assert.equal(q.json.etapas.vencimentos, 'ok'); } assert.equal(L.site(x).status, 'publicado'); assert.equal(L.site(id).status, 'publicado'); mp.state.down = false;
      for (let i = 0; i < 3; i++) await L.queue(); assert.equal(L.site(x).status, 'publicado', 'o pagamento foi achado antes de suspender'); assert(days(x) >= 28); assert.equal(L.site(id).status, 'suspenso');
      const back = (await buy(ana, id, 'mensal')).json.order; assert.equal((await buy(ana, id, 'dominio')).code, 'hosting_first', 'domínio sem hospedagem não é vendido'); await L.notify(mp.pay(back.id, 14.9)); await L.queue(); assert.equal(L.site(id).status, 'publicado'); await sleep(5200); assert.equal((await L.visit(L.host('padaria-sol'))).status, 200, 'mesmo endereço');
    });
    await t('banco sem a separação de hospedagem e domínio não cobra ninguém', async () => {
      const get = db.sql("select pg_get_functiondef('public.lks_prices_get()'::regprocedure)"); db.sql("create or replace function public.lks_prices_get() returns jsonb language sql as $$ select '{\"publicacao\":2990,\"mes\":1200,\"ano\":7990}'::jsonb $$");
      const r = await buy(ana, id, 'mensal'); db.sql(get); assert.equal(r.code, 'payment_not_configured');
    });
    await t('pagamento não derruba suspensão feita pela equipe', async () => {
      db.sql(`select public.lks_take_down('${id}', null, 'equipe', 'suspender', 'conteúdo proibido')`); assert.equal((await buy(ana, id, 'dominio')).code, 'suspended'); db.sql(`select public.lks_reactivate('${id}', null, 'equipe')`);
    });
    await t('pedido parado expira e o projeto volta a "não publicado"', async () => {
      const x = await novo(bia, 'parado'), o = (await buy(bia, x, 'mensal')).json.order.id; db.sql(`update public.lks_orders set expires_at=now()-interval '1 minute' where id='${o}'`); await L.queue();
      assert.equal((await list(bia, x))[0].status, 'expirado'); assert.equal(L.site(x).status, 'nao_publicado');
    });
    await t('excluir o projeto mantém os registros financeiros', async () => {
      const x = await novo(ana, 'some-depois'), o = (await buy(ana, x, 'mensal')).json.order.id; await L.notify(mp.pay(o, 74.8)); db.sql(`delete from public.lks_projects where id='${x}'`);
      assert.equal(db.sql(`select status from public.lks_orders where id='${o}'`), 'aprovado'); mp.pay(o, 74.8); assert.equal(await require('../../api/_lib/mercadopago').findPayments(o).then((p) => p.length), 2);
    });
    await t('sem credenciais o pagamento fica bloqueado com aviso', async () => {
      const k = process.env.MP_ACCESS_TOKEN; delete process.env.MP_ACCESS_TOKEN; assert.equal((await buy(ana, id, 'dominio')).code, 'payment_not_configured'); assert.equal((await L.notify(paid)).status, 503); assert.equal((await api(null, 'GET', 'publicacao', { acao: 'config' })).json.payments, false); process.env.MP_ACCESS_TOKEN = k;
    });
    await t('nada sigiloso nos registros nem nas respostas', async () => {
      const text = logs.join('\n') + db.sql('select detail from public.lks_audit') + db.sql('select row_to_json(e) from public.lks_payment_events e') + JSON.stringify(await see(ana, id));
      for (const s of [mp.TOKEN, mp.SECRET, db.service, ana.token, 'segredo@pessoa.dev', L.site(id).storage_key]) assert(!text.includes(s));
    });
    const caio = await db.signUp('caio@teste.dev');
    await t('trocar de opção inutiliza o código antigo; se ele já foi pago, nada novo é cobrado', async () => {
      const x = await novo(caio, 'troca-de-plano'), a = (await buy(caio, x, 'mensal')).json, first = mp.state.made.at(-1).payment, b = (await buy(caio, x, 'dominio')).json; assert.notEqual(a.order.id, b.order.id); assert.equal(b.pix.amount_cents, 22470); assert.equal(mp.state.payments.get(first).status, 'cancelled');
      const second = mp.state.made.at(-1).payment, n = mp.state.made.length; mp.pay(b.order.id, 224.7); assert.equal(mp.state.payments.get(second).status, 'approved');
      const c = (await buy(caio, x, 'mensal')).json; assert.equal(c.paid, true); assert.equal(mp.state.made.length, n, 'nenhuma cobrança nova'); assert.equal(L.site(x).setup_paid_at !== null, true); assert.equal((await list(caio, x)).filter((o) => o.status === 'aprovado').length, 1);
      await L.queue(); assert.equal(L.site(x).status, 'publicado');
    });
    await t('código antigo que não pode ser inutilizado segura o novo', async () => {
      const x = await novo(caio, 'troca-presa'); await buy(caio, x, 'mensal'); const old = mp.state.made.at(-1).payment; mp.set(old, { status: 'in_process' });
      const r = await buy(caio, x, 'dominio'); assert.equal(r.code, 'payment_down'); assert.equal((await list(caio, x)).some((o) => o.status === 'aprovado'), false); mp.set(old, { status: 'approved' });
      assert.equal((await buy(caio, x, 'dominio')).json.paid, true, 'pago no meio do caminho: vale o que foi pago'); await L.queue(); assert.equal(L.site(x).status, 'publicado');
    });
    await t('código recusado ou vencido: gera outro no mesmo pedido, sem cobrar em dobro', async () => {
      const x = await novo(caio, 'codigo-novo'), a = (await buy(caio, x, 'mensal')).json, p = mp.state.made.at(-1).payment; mp.set(p, { status: 'cancelled', status_detail: 'expired' }); const b = (await buy(caio, x, 'mensal')).json; assert.equal(b.order.id, a.order.id); assert.notEqual(b.pix.code, a.pix.code); assert.equal((await buy(caio, x, 'mensal')).json.pix.code, b.pix.code);
      mp.state.refusePix = true; const y = await novo(caio, 'pix-recusado'); assert.equal((await buy(caio, y, 'mensal')).code, 'pix_refused'); mp.state.refusePix = false; assert.equal((await buy(caio, y, 'mensal')).status, 200, 'depois funciona');
    });
    await t('pago sem publicação na fila: a LKS publica sozinha; publicação cancelada pelo cliente não volta', async () => {
      const x = await novo(caio, 'esquecida'), r = await buy(caio, x, 'mensal'); mp.pay(r.json.order.id, 74.8); await api(caio, 'POST', 'pagamentos', { acao: 'conferir', id: x });
      db.sql(`delete from public.lks_deployments where project_id='${x}'; update public.lks_sites set status='pago' where project_id='${x}'`); assert.equal(await require('../../api/_lib/publicacao').insist() >= 1, true); await L.queue(); assert.equal(L.site(x).status, 'publicado');
      const y = await novo(caio, 'desistiu'), q = await buy(caio, y, 'mensal'); mp.pay(q.json.order.id, 74.8); await api(caio, 'POST', 'pagamentos', { acao: 'conferir', id: y }); assert.equal((await api(caio, 'POST', 'publicacao', { acao: 'cancelar', id: y })).status, 200);
      await require('../../api/_lib/publicacao').insist(); await L.queue(); assert.notEqual(L.site(y).status, 'publicado'); assert.equal(L.site(y).live_release, null);
    });
  } finally { await L.stop(); }
  end();
})().catch((e) => { real(e); process.exit(1); });
