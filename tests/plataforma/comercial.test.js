'use strict';
/** Preços pelo painel, renovação automática, cancelamento, devolução, arquivos do site e fim da conta. O Mercado Pago é SIMULADO; banco e login são reais. */
const assert = require('assert/strict');
const { start, project } = require('./plataforma');
const { runner, sleep } = require('./ambiente');
const SENHA = 'senha-de-teste-1', real = console.error, logs = [];
console.error = (...a) => { logs.push(a.join(' ')); if (process.env.VERBOSE) real(...a); };

(async () => {
  process.env.LKS_RENOVACAO_CARTAO = '1'; /* desligada no site: aqui garante que conferir e desligar o que existir continua funcionando */
  const L = await start(), { t, end } = runner(), { api, db, mp, mail } = L;
  try {
    const [ana, bia, dona, beto] = await Promise.all(['ana', 'bia', 'dona', 'beto'].map((n) => db.signUp(`${n}@teste.dev`)));
    db.sql(`insert into public.lks_admins (user_id, role) values ('${dona.id}', 'proprietario'), ('${beto.id}', 'equipe')`);
    await L.panel(dona); await L.panel(beto);
    const pay = (who, acao, more) => api(who, 'POST', 'pagamentos', { acao, ...more }), list = async (who, id) => (await api(who, 'GET', 'pagamentos', { acao: 'pedidos', id })).json;
    const act = (who, acao, more) => api(who, 'POST', 'admin', { acao, ...more }), see = (who, acao, more) => api(who, 'GET', 'admin', { acao, ...more });
    const ok = (r) => { assert.equal(r.status, 200, r.body.toString()); return r.json; };
    const fresh = () => db.sql("update public.lks_subscriptions set checked_at = null; update public.lks_orders set checked_at = null; delete from public.lks_rate where key like 'pedido:%' or key like 'devolucao:%'");
    const novo = async (who, slug, plano = 'mensal') => {
      const { id } = ok(await api(who, 'POST', 'projetos', { acao: 'salvar', project: project(slug) })); ok(await api(who, 'POST', 'publicacao', { acao: 'endereco', id, nome: slug }));
      const o = ok(await pay(who, 'criar', { id, plano })).order, payment = mp.pay(o.id, o.amount_cents / 100); assert.equal((await L.notify(payment)).status, 200); await L.queue(); assert.equal(L.site(id).status, 'publicado');
      return { id, order: o.id, payment };
    };
    const sub = (id) => db.one(`select * from public.lks_subscriptions where project_id='${id}' order by created_at desc limit 1`);
    const renovar = async (who, id) => { fresh(); ok(await pay(who, 'renovar', { id, email: 'Cliente@MP.com' })); const p = sub(id).provider_id; mp.authorize(p); ok(await pay(who, 'conferir', { id })); return p; };
    const days = (id) => Math.round((Date.parse(L.site(id).paid_until) - Date.now()) / 864e5);
    const money = async (id) => { const s = L.site(id); return [s.status, s.plan, days(id)]; };

    /* ---------- Preços ---------- */
    await t('preços: começam nos valores combinados e só o proprietário muda', async () => {
      assert.deepEqual(ok(await api(null, 'GET', 'publicacao', { acao: 'config' })).prices, { publicacao: 5990, mes: 1490, ano: 14990 });
      const now = { publicacao: 3990, mes: 1500, ano: 8990 };
      assert.equal((await act(beto, 'precos_mudar', now)).code, 'role_denied'); assert.equal((await see(beto, 'precos')).code, 'role_denied'); assert.equal((await act(ana, 'precos_mudar', now)).status, 403); assert.equal((await act(null, 'precos_mudar', now)).status, 401);
      for (const bad of [{ mes: 0 }, { mes: -1490 }, { mes: 12.5 }, { mes: '1490' }, { ano: 1e9 }, { publicacao: null }]) assert.equal((await act(dona, 'precos_mudar', { ...now, ...bad })).code, 'price_invalid', JSON.stringify(bad));
      assert.equal(ok(await see(dona, 'precos')).mes, 1490, 'nada mudou');
      for (const token of [ana.token, db.anon]) assert((await db.rest(token, 'POST', 'rpc/lks_prices_set', { p_actor: dona.id, p: now })).status >= 401);
    });
    await t('preços: o valor novo vale na tela, na conversa da IA e na cobrança; o pedido antigo não muda', async () => {
      ok(await act(dona, 'precos_mudar', { publicacao: 3990, mes: 1500, ano: 8990 }));
      assert.deepEqual(ok(await api(null, 'GET', 'publicacao', { acao: 'config' })).prices, { publicacao: 3990, mes: 1500, ano: 8990 });
      assert.match(require('../../api/conversa').prices(await require('../../api/_lib/planos').show()), /39,90[\s\S]*15,00/);
      const { id } = ok(await api(ana, 'POST', 'projetos', { acao: 'salvar', project: project('preco') })); ok(await api(ana, 'POST', 'publicacao', { acao: 'endereco', id, nome: 'preco-novo' }));
      const o = ok(await pay(ana, 'criar', { id, plano: 'mensal' })).order; assert.equal(o.amount_cents, 5490);
      ok(await act(dona, 'precos_mudar', { publicacao: 5990, mes: 1490, ano: 14990 })); assert.equal(db.sql(`select amount_cents from public.lks_orders where id='${o.id}'`), '5490');
      assert.equal(db.sql("select count(*) from public.lks_audit where action='precos_mudaram' and result='ok'"), '2'); ok(await api(ana, 'POST', 'projetos', { acao: 'excluir', id }));
    });

    /* ---------- Renovação automática ---------- */
    const sol = await novo(ana, 'padaria-sol'); let pre;
    await t('renovação: só o dono do site, com plano valendo e e-mail aceito pelo provedor', async () => {
      assert.equal((await pay(bia, 'renovar', { id: sol.id, email: 'a@b.com' })).status, 404); assert.equal((await pay(null, 'renovar', { id: sol.id, email: 'a@b.com' })).status, 401);
      for (const email of ['', 'ana', 'a@b', null]) assert.equal((await pay(ana, 'renovar', { id: sol.id, email })).code, 'email_invalid');
      const r = await pay(ana, 'renovar', { id: sol.id, email: 'recusado@mp.com' }); assert.equal(r.code, 'renewal_refused'); assert.equal((await list(ana, sol.id)).renewal, null);
      const { id } = ok(await api(bia, 'POST', 'projetos', { acao: 'salvar', project: project('sem-plano') })); assert.equal((await pay(bia, 'renovar', { id, email: 'a@b.com' })).code, 'renew_first');
    });
    await t('renovação: a primeira cobrança é no fim do que já foi pago, pelo preço do servidor', async () => {
      fresh(); const r = ok(await pay(ana, 'renovar', { id: sol.id, email: 'Cliente@MP.com', amount: 1 })); assert.equal(r.amount_cents, 1490); assert.equal(Date.parse(r.starts_at), Date.parse(L.site(sol.id).paid_until));
      pre = sub(sol.id).provider_id; const { body } = mp.state.subs.get(pre); assert.equal(body.auto_recurring.transaction_amount, 14.9); assert.equal(body.auto_recurring.frequency, 1); assert.equal(body.payer_email, 'cliente@mp.com');
      assert.equal((await list(ana, sol.id)).renewal, null, 'só aparece ligada quando o provedor confirma'); assert(!db.sql('select row_to_json(s) from public.lks_subscriptions s').includes('cliente@mp.com'), 'o e-mail do pagador não fica guardado');
      mp.authorize(pre); fresh(); const now = ok(await pay(ana, 'conferir', { id: sol.id })).renewal; assert.equal(now.status, 'ativa'); assert.equal(now.amount_cents, 1490); assert.equal((await pay(ana, 'renovar', { id: sol.id, email: 'a@b.com' })).code, 'already_renewing');
      assert.equal((await list(bia, sol.id)).renewal, null); assert.equal((await db.rest(bia.token, 'GET', 'lks_subscriptions?select=id')).data.length, 0); assert((await db.rest(ana.token, 'GET', 'lks_subscriptions?select=provider_id')).status >= 400);
      assert((await db.rest(ana.token, 'PATCH', `lks_subscriptions?project_id=eq.${sol.id}`, { amount_cents: 1 })).status >= 401); assert.throws(() => db.sql(`update public.lks_subscriptions set amount_cents=1 where project_id='${sol.id}'`), /subscription_locked/);
    });
    await t('cobrança automática aprovada soma um mês uma única vez, mesmo com aviso e fila juntos', async () => {
      const before = days(sol.id), c = mp.charge(pre); fresh();
      const all = await Promise.all([L.notify(c.id, { type: 'subscription_authorized_payment' }), L.notify(c.id, { type: 'subscription_authorized_payment' }), L.queue()]); assert(all.every((r) => r.status === 200), JSON.stringify(all));
      assert(days(sol.id) - before >= 28 && days(sol.id) - before <= 31); fresh(); await L.queue(); await L.notify(c.payment); assert(days(sol.id) - before <= 31);
      const [o] = (await list(ana, sol.id)).orders; assert.equal(o.status, 'aprovado'); assert.equal(o.amount_cents, 1490); assert.match(o.description, /automática/); assert(o.subscription_id);
    });
    await t('cartão recusado avisa o cliente, não soma tempo e não derruba o site', async () => {
      const before = L.site(sol.id).paid_until, c = mp.charge(pre, 'rejected'); fresh(); await L.queue(); assert.equal(L.site(sol.id).paid_until, before); assert.equal((await list(ana, sol.id)).renewal.refused, true);
      fresh(); await L.queue(); assert.equal(db.sql("select count(*) from public.lks_notices where kind='renovacao_recusada'"), '1', 'avisa uma vez por cobrança');
      assert.equal(ok(await see(dona, 'assinaturas', { situacao: 'recusadas' })).total, 1); mp.set(c.payment, { status: 'approved' }); fresh(); await L.queue(); assert.equal((await list(ana, sol.id)).renewal.refused, false); assert(Date.parse(L.site(sol.id).paid_until) > Date.parse(before));
    });
    await t('aviso de renovação falso ou de outra pessoa não muda nada', async () => {
      const before = L.site(sol.id).paid_until; assert.equal((await L.notify(pre, { type: 'subscription_preapproval', secret: 'errado' })).status, 401); assert.equal((await L.notify('naoexiste', { type: 'subscription_preapproval' })).json.ignored, true);
      assert.equal((await L.notify('../x', { type: 'subscription_preapproval' })).status !== 500, true); assert.equal(L.site(sol.id).paid_until, before);
    });
    await t('desligar para no provedor na hora; se ele não responde, a fila insiste até conseguir', async () => {
      mp.state.down = true; const r = ok(await pay(ana, 'parar_renovacao', { id: sol.id })); assert.equal(r.renewal.stopping, true); assert.equal(mp.state.subs.get(pre).status, 'authorized'); mp.state.down = false;
      fresh(); await L.queue(); assert.equal(mp.state.subs.get(pre).status, 'cancelled'); assert.equal((await list(ana, sol.id)).renewal, null); assert.equal(L.site(sol.id).status, 'publicado', 'o que foi pago continua valendo');
      const p = await renovar(ana, sol.id); assert.notEqual(p, pre, 'pode ligar de novo'); ok(await pay(ana, 'parar_renovacao', { id: sol.id })); assert.equal(mp.state.subs.get(p).status, 'cancelled');
    });
    await t('hospedagem e domínio renovam separados: valores, datas e cobranças não se misturam', async () => {
      const a = await novo(bia, 'troca'), p = await renovar(bia, a.id); assert.equal((await pay(bia, 'renovar', { id: a.id, email: 'a@b.com', plano: 'dominio' })).code, 'renew_first', 'sem domínio contratado não há o que renovar');
      const o = ok(await pay(bia, 'criar', { id: a.id, plano: 'dominio' })).order; await L.notify(mp.pay(o.id, 149.9)); fresh(); await L.queue(); assert.equal(mp.state.subs.get(p).status, 'authorized', 'contratar o domínio não desliga a hospedagem');
      const r = ok(await pay(bia, 'renovar', { id: a.id, email: 'cliente@mp.com', plano: 'dominio' })); assert.equal(r.amount_cents, 14990); assert.equal(Date.parse(r.starts_at), Date.parse(L.site(a.id).domain_until));
      const q = db.sql(`select provider_id from public.lks_subscriptions where project_id='${a.id}' and plan='dominio'`), { body } = mp.state.subs.get(q); assert.equal(body.auto_recurring.frequency, 12); mp.authorize(q); fresh();
      const both = ok(await pay(bia, 'conferir', { id: a.id })); assert.equal(both.renewal.amount_cents, 1490); assert.equal(both.domain_renewal.amount_cents, 14990);
      const was = L.site(a.id); mp.charge(q); fresh(); await L.queue(); const now = L.site(a.id); assert.equal(now.paid_until, was.paid_until); assert(Date.parse(now.domain_until) - Date.parse(was.domain_until) >= 364 * 864e5);
      ok(await pay(bia, 'parar_renovacao', { id: a.id, plano: 'dominio' })); assert.equal(mp.state.subs.get(q).status, 'cancelled'); assert.equal(mp.state.subs.get(p).status, 'authorized'); ok(await pay(bia, 'parar_renovacao', { id: a.id })); assert.equal(mp.state.subs.get(p).status, 'cancelled');
    });
    await t('suspender ou excluir para a cobrança sozinho', async () => {
      const b = await novo(bia, 'suspensa'), q = await renovar(bia, b.id); ok(await act(beto, 'suspender', { id: b.id, motivo: 'conteúdo proibido' })); assert.equal(mp.state.subs.get(q).status, 'cancelled');
      const c = await novo(bia, 'some'), r = await renovar(bia, c.id); ok(await api(bia, 'POST', 'projetos', { acao: 'excluir', id: c.id })); assert.equal(mp.state.subs.get(r).status, 'cancelled');
    });
    await t('a equipe desliga a renovação com motivo; suporte não', async () => {
      const a = await novo(bia, 'pela-equipe'), p = await renovar(bia, a.id); assert.equal((await act(beto, 'parar_renovacao', { id: a.id, motivo: '' })).code, 'reason_required');
      db.sql(`update public.lks_admins set role='suporte' where user_id='${beto.id}'`); assert.equal((await act(beto, 'parar_renovacao', { id: a.id, motivo: 'pedido' })).code, 'role_denied'); assert.equal((await see(beto, 'assinaturas')).code, 'role_denied'); db.sql(`update public.lks_admins set role='equipe' where user_id='${beto.id}'`);
      const list1 = ok(await see(beto, 'assinaturas')); assert.equal(list1.total, 1); assert.equal(list1.por_mes_centavos, 1490); ok(await act(beto, 'parar_renovacao', { id: a.id, motivo: 'pedido por telefone' })); assert.equal(mp.state.subs.get(p).status, 'cancelled'); assert.equal((await act(beto, 'parar_renovacao', { id: a.id, motivo: 'de novo' })).code, 'already_done');
    });

    /* ---------- Cancelamento ---------- */
    await t('cancelar o plano: fica no ar até o último dia pago, sem nova cobrança e sem tolerância', async () => {
      const a = await novo(bia, 'cancelada'), p = await renovar(bia, a.id); assert.equal((await pay(ana, 'cancelar_plano', { id: a.id })).status, 404); ok(await pay(bia, 'cancelar_plano', { id: a.id })); assert.equal(mp.state.subs.get(p).status, 'cancelled');
      assert.equal(L.site(a.id).status, 'publicado'); assert.equal((await pay(bia, 'cancelar_plano', { id: a.id })).code, 'already_done'); assert.equal(ok(await see(dona, 'projetos', { filtro: 'cancelados' })).total, 1);
      ok(await pay(bia, 'cancelar_plano', { id: a.id, desfazer: true })); assert.equal(L.site(a.id).cancel_asked_at, null); ok(await pay(bia, 'cancelar_plano', { id: a.id }));
      db.sql(`update public.lks_sites set paid_until=now()-interval '1 minute' where project_id='${a.id}'`); assert.equal(ok(await see(dona, 'projetos', { filtro: 'vencidos' })).total, 0, 'quem cancelou não é inadimplente'); await L.queue(); assert.equal(L.site(a.id).status, 'suspenso');
      const o = ok(await pay(bia, 'criar', { id: a.id, plano: 'mensal' })).order; assert.equal(o.amount_cents, 1490); await L.notify(mp.pay(o.id, 14.9)); assert.equal(L.site(a.id).status, 'publicado'); assert.equal(L.site(a.id).cancel_asked_at, null, 'pagar de novo desfaz o cancelamento');
    });

    /* ---------- Devolução ---------- */
    await t('devolução: o cliente pede, a equipe vê e só o proprietário decide', async () => {
      const a = await novo(ana, 'arrependida'), ask = (who, more) => pay(who, 'pedir_devolucao', { id: a.id, pedido: a.order, motivo: 'mudei de ideia', ...more });
      assert.equal((await ask(bia)).status, 404); assert.equal((await ask(ana, { motivo: ' ' })).code, 'reason_required'); ok(await ask(ana)); assert.equal((await ask(ana)).code, 'already_asked');
      const open = ok(await see(beto, 'devolucoes')); assert.equal(open.total, 1); assert.equal(open.devolucoes[0].em_7_dias, true); assert.equal((await act(beto, 'devolver', { id: a.id, pagamento: a.payment, motivo: 'pedido do cliente' })).code, 'role_denied'); assert.equal((await act(ana, 'devolver', { id: a.id, pagamento: a.payment, motivo: 'eu mesma' })).status, 403);
      assert.equal((await act(dona, 'devolver', { id: a.id, pagamento: a.payment, motivo: '' })).code, 'reason_required'); assert.equal((await act(dona, 'devolver', { id: sol.id, pagamento: a.payment, motivo: 'projeto errado' })).code, 'payment_not_found');
      mp.state.refuseRefund = true; assert.equal((await act(dona, 'devolver', { id: a.id, pagamento: a.payment, motivo: 'pedido' })).code, 'refund_refused'); assert.equal(L.site(a.id).status, 'publicado', 'sem o dinheiro devolvido nada muda'); mp.state.refuseRefund = false;
      const p = ok(await act(dona, 'devolver', { id: a.id, pagamento: a.payment, motivo: 'pedido do cliente' })); assert.equal(p.devolviveis.length, 0); assert.equal(mp.state.refunds.size, 1); assert.equal(L.site(a.id).status, 'suspenso');
      const now = await list(ana, a.id); assert.equal(now.orders[0].status, 'estornado'); assert.equal(now.requests[0].status, 'devolvido'); assert.equal((await act(dona, 'devolver', { id: a.id, pagamento: a.payment, motivo: 'de novo' })).code, 'already_done'); assert.equal(mp.state.refunds.size, 1, 'nunca devolve duas vezes');
    });
    await t('devolução demorada: o site só perde o período quando o provedor confirma', async () => {
      const a = await novo(ana, 'demorada'); mp.state.slowRefund = true; assert.equal((await act(dona, 'devolver', { id: a.id, pagamento: a.payment, motivo: 'pedido do cliente' })).code, 'refund_waiting'); assert.equal(L.site(a.id).status, 'publicado'); mp.state.slowRefund = false;
      mp.set(a.payment, { status: 'refunded', transaction_amount_refunded: 74.8 }); fresh(); await L.queue(); assert.equal(L.site(a.id).status, 'suspenso');
    });
    await t('devolver uma cobrança automática também desliga a renovação', async () => {
      const a = await novo(ana, 'auto-volta'), p = await renovar(ana, a.id), c = mp.charge(p); fresh(); await L.queue(); assert(days(a.id) > 50); ok(await act(dona, 'devolver', { id: a.id, pagamento: c.payment, motivo: 'cobrança indevida' }));
      assert.equal(mp.state.subs.get(p).status, 'cancelled'); assert(days(a.id) <= 31); assert.equal(L.site(a.id).status, 'publicado', 'o mês pago antes continua valendo');
    });
    await t('recusar exige resposta, que o cliente lê na conta e no e-mail', async () => {
      const a = await novo(ana, 'recusada'); ok(await pay(ana, 'pedir_devolucao', { id: a.id, pedido: a.order, motivo: 'não gostei' })); const [r] = ok(await see(dona, 'devolucoes')).devolucoes;
      assert.equal((await act(beto, 'devolucao_recusar', { pedido: r.id, resposta: 'não' })).code, 'role_denied'); assert.equal((await act(dona, 'devolucao_recusar', { pedido: r.id, resposta: '' })).code, 'reason_required'); ok(await act(dona, 'devolucao_recusar', { pedido: r.id, resposta: 'O prazo já passou.' })); assert.equal((await act(dona, 'devolucao_recusar', { pedido: r.id, resposta: 'outra' })).code, 'already_done');
      assert.equal((await list(ana, a.id)).requests[0].answer, 'O prazo já passou.'); assert.equal((await list(bia, a.id)).requests.length, 0); for (let i = 0; i < 4; i++) await L.queue();
      const to = (who, re) => mail.state.sent.some((m) => m.to.includes(`${who}@teste.dev`) && re.test(m.subject + m.text)); assert(to('ana', /O prazo já passou/)); assert(to('dona', /Pedido de devolução/)); assert(to('ana', /Pagamento devolvido/)); assert(to('bia', /Cancelamento confirmado/)); assert(to('ana', /Renovação automática ligada/));
    });
    await t('avisos antes de vencer: quem renova sozinho sabe o valor; quem cancelou sabe o dia', async () => {
      const a = await novo(ana, 'avisa-renova'); await renovar(ana, a.id); const b = await novo(ana, 'avisa-fim'); ok(await pay(ana, 'cancelar_plano', { id: b.id }));
      db.sql(`update public.lks_sites set paid_until=now()+interval '2 days' where project_id in ('${a.id}','${b.id}'); select public.lks_notice_due(3)`);
      assert.equal(db.sql(`select kind || ':' || coalesce(detail->>'centavos','') from public.lks_notices where project_id='${a.id}' and kind in ('renova','vence','encerra')`), 'renova:1490'); assert.equal(db.sql(`select kind from public.lks_notices where project_id='${b.id}' and kind in ('renova','vence','encerra')`), 'encerra');
    });
    await t('avisos de vencimento: 3 dias antes, no dia, 1º, 3º e 6º dia de atraso, cada um uma vez só', async () => {
      const a = await novo(ana, 'avisa-tudo'), kinds = () => db.sql(`select coalesce(string_agg(split_part(key, ':${a.id}', 1), ' ' order by id), '') from public.lks_notices where project_id='${a.id}' and kind ~ '^(vence|dominio_ven)'`);
      const at = (col, v) => { db.sql(`update public.lks_sites set ${col}=${v} where project_id='${a.id}'`); for (let i = 0; i < 3; i++) db.sql('select public.lks_notice_due(3)'); };
      const noon = (days) => `((now() at time zone 'America/Sao_Paulo')::date + interval '1 day' - interval '1 second') at time zone 'America/Sao_Paulo' + interval '${days} days'`;
      at('paid_until', "now()+interval '4 days'"); assert.equal(kinds(), ''); at('paid_until', noon(2)); assert.equal(kinds(), 'vence'); at('paid_until', noon(0)); assert.equal(kinds(), 'vence vence_hoje');
      at('paid_until', "now()-interval '1 day 1 hour'"); at('paid_until', "now()-interval '3 days 1 hour'"); at('paid_until', "now()-interval '6 days 1 hour'"); assert.equal(kinds(), 'vence vence_hoje venceu:1 venceu:3 venceu:6');
      at('paid_until', "now()+interval '25 days'"); at('domain_until', noon(20)); at('domain_until', noon(5)); at('domain_until', noon(0)); at('domain_until', "now()-interval '4 days'"); assert.equal(kinds(), 'vence vence_hoje venceu:1 venceu:3 venceu:6 dominio_vence:30 dominio_vence:7 dominio_vence:0 dominio_venceu:3');
    });

    /* ---------- Arquivos e CSS próprio ---------- */
    await t('baixar os arquivos: só o dono, só com plano, com página, estilos e fotos', async () => {
      const files = (who, id) => api(who, 'GET', 'publicacao', { acao: 'arquivos', id }); assert.equal((await files(bia, sol.id)).status, 404);
      const { id } = ok(await api(ana, 'POST', 'projetos', { acao: 'salvar', project: project('sem') })); assert.equal((await files(ana, id)).code, 'files_need_plan');
      const f = ok(await files(ana, sol.id)), page = Buffer.from(f.files.find((x) => x.name === 'index.html').data, 'base64').toString(); assert.match(page, /Pão fresco em Bauru/); assert.doesNotMatch(page, /"\/a\//);
      for (const [, name] of page.matchAll(/(?:href|src)="(a\/[^"]+)"/g)) assert(f.files.some((x) => x.name === name) || f.photos.includes(name.slice(2)), name);
    });
    await t('CSS próprio: vai para o ar preso ao site; o perigoso é recusado no servidor', async () => {
      const P = require('../../js/site-projeto'), save = (css) => api(ana, 'POST', 'projetos', { acao: 'salvar', id: sol.id, project: project('padaria-sol', { css }) });
      ok(await save('.site-hero h2 { letter-spacing: 3px }\n@media (max-width: 600px) { h2 { color: red } }')); ok(await api(ana, 'POST', 'publicacao', { acao: 'publicar', id: sol.id })); await L.queue();
      const page = (await L.visit(L.host('padaria-sol'))).text, sheet = /href="(\/a\/[^"]+\.css)"/.exec(page)[1], css = (await L.visit(L.host('padaria-sol'), sheet)).text; assert(css.includes('.site.site .site-hero h2{letter-spacing: 3px}')); assert(css.includes('@media (max-width: 600px){.site.site h2{color: red}}'));
      for (const bad of ['@import url(//x.dev/a.css);', 'h1{background:url(https://x.dev/a.png)}', 'h1{background:u\\72l(x)}', 'h1{position:fixed}', 'h1{width:expression(alert(1))}', '</style><script>alert(1)</script>', 'h1{color:red', 'h1{color:red}}body{display:none}', '@font-face{src:local(x)}', 'body ~ *{display:none}', 'html + div{color:red}', 'h1{background:image-set("x" 1x)}', 'h1{behavior:x}', '*{content:"</style>"}', 'h1{color:red/*}*/;}</style>{', 'h1{color:red/*}', 'h1{content:[a="[a="}', 'h1{width:calc(1px]}', 'h1{content:"a\nurl(x)"}']) {
        assert(P.readCss(bad).error, bad); ok(await save(bad)); assert.doesNotMatch(db.sql(`select project_data->>'css' from public.lks_projects where id='${sol.id}'`), /./, bad); }
      assert(P.readCss('a{color:red}'.repeat(2000)).error, 'tamanho');
    });

    /* ---------- Conta ---------- */
    await t('conta: o nome muda só o meu', async () => {
      const name = (who, nome) => api(who, 'POST', 'projetos', { acao: 'conta_nome', nome }); assert.equal((await name(ana, ' ')).code, 'name_required'); ok(await name(ana, 'Ana Maria')); assert.equal(db.sql(`select display_name from public.profiles where id='${ana.id}'`), 'Ana Maria'); assert.notEqual(db.sql(`select display_name from public.profiles where id='${bia.id}'`), 'Ana Maria');
    });
    await t('apagar a conta: pede a senha, para as cobranças, tira os sites do ar e guarda só o financeiro', async () => {
      const carla = await db.signUp('carla@teste.dev'), close = (who, senha) => api(who, 'POST', 'projetos', { acao: 'conta_encerrar', senha }); const a = await novo(carla, 'da-carla'), p = await renovar(carla, a.id);
      assert.equal((await close(carla, 'errada')).code, 'wrong_password'); assert.equal((await close(carla)).code, 'wrong_password'); assert.equal((await close(null, 'x')).status, 401); assert.equal(L.site(a.id).status, 'publicado'); assert.equal(mp.state.subs.get(p).status, 'authorized');
      mp.state.down = true; assert.equal((await close(carla, SENHA)).code, 'payment_down', 'nunca apaga a conta deixando uma cobrança viva'); assert.equal(db.sql("select count(*) from auth.users where email='carla@teste.dev'"), '1'); mp.state.down = false; fresh();
      ok(await close(carla, SENHA)); assert.equal(mp.state.subs.get(p).status, 'cancelled'); for (const [table, col] of [['auth.users', 'id'], ['public.profiles', 'id'], ['public.lks_projects', 'user_id'], ['public.lks_sites', 'owner_id']]) assert.equal(db.sql(`select count(*) from ${table} where ${col}='${carla.id}'`), '0', table);
      assert.equal(db.sql(`select status from public.lks_orders where project_id='${a.id}'`), 'aprovado'); await sleep(5200); assert.notEqual((await L.visit(L.host('da-carla'))).status, 200); assert.equal((await api(carla, 'GET', 'projetos', { acao: 'listar' })).status, 401); await assert.rejects(db.signIn('carla@teste.dev'));
      assert.equal((await close(beto, SENHA)).code, 'team_member');
    });
    await t('versões pedidas: a conta guarda e recupera, e duplicar não leva o plano junto', async () => {
      const copy = ok(await api(ana, 'POST', 'projetos', { acao: 'duplicar', id: sol.id })), id = copy.id || copy.project?.id; assert(id); assert.equal(L.site(id).plan, null); assert.equal((await list(ana, id)).renewal, null);
    });
    await t('nada sigiloso nos registros', async () => { const text = logs.join('\n') + db.sql('select detail from public.lks_audit'); for (const s of [mp.TOKEN, mp.SECRET, db.service, ana.token, 'cliente@mp.com', SENHA]) assert(!text.includes(s), s.slice(0, 12)); });
  } finally { await L.stop(); }
  end();
})().catch((e) => { real(e); process.exit(1); });
