'use strict';
/** Modelos de site pagos: preço do servidor, compra única por conta, conferência, devolução e publicação. O Mercado Pago é SIMULADO; banco e login são reais. */
const assert = require('assert/strict');
const { start, project } = require('./plataforma');
const { runner } = require('./ambiente');
const P = require('../../js/site-projeto');
const real = console.error;
console.error = (...a) => { if (process.env.VERBOSE) real(...a); };

(async () => {
  const L = await start(), { t, end } = runner(), { api, db, mp } = L;
  try {
    const [ana, bia, dona, beto] = await Promise.all(['ana', 'bia', 'dona', 'beto'].map((n) => db.signUp(`${n}@teste.dev`)));
    db.sql(`insert into public.lks_admins (user_id, role) values ('${dona.id}', 'proprietario'), ('${beto.id}', 'suporte')`);
    const pay = (who, acao, more) => api(who, 'POST', 'pagamentos', { acao, ...more }), mine = async (who) => ok(await api(who, 'GET', 'pagamentos', { acao: 'modelos' }));
    const ok = (r) => { assert.equal(r.status, 200, r.body.toString()); return r.json; };
    const order = (who, model) => db.one(`select * from public.lks_model_orders where owner_id='${who.id}' and model='${model}' order by created_at desc limit 1`);
    const fresh = () => db.sql("update public.lks_model_orders set checked_at = null; delete from public.lks_rate where key like 'pedido:%'");
    const withModel = (name, key) => { const p = P.clean(project(name)); P.applyLook(p, key, false); return p; };
    const save = async (who, p, id) => ok(await api(who, 'POST', 'projetos', { acao: 'salvar', project: p, ...(id ? { id } : {}) })).id;
    const site = async (who, slug, key) => { const id = await save(who, withModel(slug, key)); ok(await api(who, 'POST', 'publicacao', { acao: 'endereco', id, nome: slug })); return id; };

    await t('catálogo: 15 gratuitos, 4 de R$ 3 e 4 de R$ 5, com o mesmo preço na tela e no servidor', async () => {
      const count = (tier) => P.MODELS.filter((m) => m.tier === tier).length; assert.deepEqual([count('gratis'), count('especial'), count('premium')], [15, 4, 4]);
      const { PRICES } = require('../../api/_lib/modelos'), before = global.window; assert.deepEqual({ ...PRICES }, { especial: 300, premium: 500 });
      global.window = {}; delete require.cache[require.resolve('../../js/config')]; require('../../js/config'); assert.deepEqual(global.window.LKS.precos.modelos, { ...PRICES }); global.window = before;
      assert.deepEqual(ok(await api(null, 'GET', 'publicacao', { acao: 'config' })).models, { ...PRICES }); assert.deepEqual(await mine(ana), { prices: { ...PRICES }, open: true, owned: [], pending: [] });
    });
    await t('as fotos do modelo vão junto com o site, conferidas pelo conteúdo, e todo ramo tem as cinco', async () => {
      const fs = require('fs'), path = require('path'), crypto = require('crypto'), M = require('../../js/site-modelos'), dir = path.join(__dirname, '../../assets/modelos');
      for (const name of M.themes) for (let n = 1; n <= M.COUNT; n++) assert.ok(fs.statSync(path.join(dir, `${name}-${n}.webp`)).size < 80000, name + n);
      const made = await require('../../api/_lib/montar').build(withModel('fotos', 'colmeia')), html = made.files.find((f) => f.name === made.index).data.toString('utf8');
      const used = [...new Set([...html.matchAll(/src="\/a\/([0-9a-f]{64}\.webp)"/g)].map((m) => m[1]))]; assert.ok(used.length >= 3); assert.ok(!html.includes('assets/modelos'));
      for (const name of used) assert.equal(`${crypto.createHash('sha256').update(made.files.find((f) => f.name === name).data).digest('hex')}.webp`, name);
      assert.ok(html.includes('Fotos ilustrativas'));
      const about = (title) => M.theme(P.clean({ ...withModel('ramo', 'colmeia'), title, tagline: '', sections: [{ type: 'hero', heading: title }] }));
      assert.deepEqual(['Padaria do Zé', 'Barbearia Central', 'Advocacia Lima', 'Pet shop Amigo', 'Pousada da Serra', 'Moda praia', 'Empresa XYZ'].map(about), ['padaria', 'barba', 'juridico', 'pet', 'viagem', 'moda', 'negocio']);
    });
    await t('comprar exige conta, e modelo gratuito ou inventado não vira cobrança', async () => {
      assert.equal((await pay(null, 'comprar_modelo', { modelo: 'relojoaria' })).status, 401);
      for (const modelo of ['folio', 'inventado', '', null, { key: 'relojoaria' }, "x' or 1=1"]) assert.equal((await pay(ana, 'comprar_modelo', { modelo })).code, 'model_unknown', String(modelo));
      assert.equal((await pay(ana, 'comprar_modelo', { modelo: 'relojoaria', site: '../fora' })).status, 404); assert.equal(db.sql('select count(*) from public.lks_model_orders'), '0');
    });
    await t('o valor é o do servidor, o pedido aberto é reaproveitado e a volta é para o estúdio', async () => {
      const all = await Promise.all([1, 2, 3].map(() => pay(ana, 'comprar_modelo', { modelo: 'relojoaria', valor: 1, amount_cents: 1 }))); all.forEach(ok);
      assert.equal(db.sql('select count(*) from public.lks_model_orders'), '1', 'três toques, um pedido'); const o = order(ana, 'relojoaria'), body = mp.state.preferences.find((p) => p.body.external_reference === o.id).body;
      assert.equal(o.amount_cents, 500); assert.equal(body.items[0].unit_price, 5); assert.match(body.items[0].title, /Relojoaria/); assert.match(body.back_urls.success, /\?pagamento=ok&modelo=relojoaria#builder$/);
      assert.deepEqual((await mine(ana)).pending, ['relojoaria']); assert.deepEqual((await mine(bia)).pending, []);
      ok(await pay(bia, 'comprar_modelo', { modelo: 'litoral' })); assert.equal(order(bia, 'litoral').amount_cents, 300);
    });
    let sale;
    await t('voltar do pagamento sem ter pago não libera; aviso falso também não', async () => {
      fresh(); assert.deepEqual(ok(await pay(ana, 'conferir_modelos')).owned, []); const o = order(ana, 'relojoaria');
      const less = mp.pay(o.id, 0.01); assert.equal((await L.notify(less)).status, 200); assert.deepEqual((await mine(ana)).owned, [], 'valor menor não libera'); assert.equal(order(ana, 'relojoaria').status, 'pendente');
      const bad = await L.notify(less, { secret: 'outro' }); assert.equal(bad.status, 401);
    });
    await t('site com modelo pago não abre o pagamento do plano, não publica e não entrega os arquivos', async () => {
      const id = await site(ana, 'casa-ana', 'relojoaria'); let r = await pay(ana, 'criar', { id, plano: 'mensal' }); assert.equal(r.status, 402); assert.equal(r.code, 'model_required'); assert.equal(db.sql('select count(*) from public.lks_orders'), '0', 'nada foi cobrado');
      assert.deepEqual(ok(await api(ana, 'GET', 'publicacao', { acao: 'situacao', id })).model_owed, { key: 'relojoaria', name: 'Relojoaria', amount_cents: 500 });
      L.pay(id); for (const acao of ['publicar']) assert.equal((await api(ana, 'POST', 'publicacao', { acao, id })).code, 'model_required'); assert.equal((await api(ana, 'GET', 'publicacao', { acao: 'arquivos', id })).code, 'model_required');
      db.sql(`select public.lks_enqueue('${id}', null, 'sistema')`); await L.queue(); const d = db.one(`select status, error_code from public.lks_deployments where project_id='${id}'`); assert.deepEqual([d.status, d.error_code], ['falhou', 'model_required'], 'nem por outro caminho'); assert.equal(L.site(id).live_release, null);
      sale = { id };
    });
    await t('pago: libera uma vez, para todos os sites da conta e só para ela', async () => {
      const o = order(ana, 'relojoaria'); sale.payment = mp.pay(o.id, 5); fresh(); const all = await Promise.all([L.notify(sale.payment), L.notify(sale.payment), L.queue(), pay(ana, 'conferir_modelos')]); assert(all.every((r) => r.status === 200), JSON.stringify(all.map((r) => r.json)));
      assert.deepEqual((await mine(ana)).owned, ['relojoaria']); assert.deepEqual((await mine(bia)).owned, []); assert.equal(db.sql("select count(*) from public.lks_audit where action='modelo_aprovado' and result='liberado'"), '1');
      ok(await api(ana, 'POST', 'publicacao', { acao: 'publicar', id: sale.id })); await L.queue(); assert.equal(L.site(sale.id).status, 'publicado'); const page = await L.visit(L.host('casa-ana')); assert.equal(page.status, 200); assert.match(page.text, /model-relojoaria/); assert.match(page.text, /has-cover/);
      ok(await api(ana, 'GET', 'publicacao', { acao: 'arquivos', id: sale.id })); assert.equal(ok(await api(ana, 'GET', 'publicacao', { acao: 'situacao', id: sale.id })).model_owed, null);
      const second = await site(ana, 'outra-ana', 'relojoaria'); ok(await pay(ana, 'criar', { id: second, plano: 'mensal' })); assert.equal((await pay(ana, 'comprar_modelo', { modelo: 'relojoaria' })).code, 'model_owned');
      const other = await site(bia, 'casa-bia', 'relojoaria'); assert.equal((await pay(bia, 'criar', { id: other, plano: 'mensal' })).code, 'model_required');
    });
    await t('modelo gratuito publica sem comprar nada, e trocar o pago por um gratuito resolve', async () => {
      const id = await site(bia, 'gratis-bia', 'folio'); ok(await pay(bia, 'criar', { id, plano: 'mensal' }));
      const two = await site(bia, 'troca-bia', 'revista'); assert.equal((await pay(bia, 'criar', { id: two, plano: 'mensal' })).code, 'model_required'); await save(bia, withModel('troca-bia', 'fermento'), two); ok(await pay(bia, 'criar', { id: two, plano: 'mensal' }));
    });
    await t('pagou duas vezes: não perde nada e a equipe vê para devolver', async () => {
      const again = mp.pay(order(ana, 'relojoaria').id, 5); await L.notify(again); assert.equal(order(ana, 'relojoaria').payment_id, String(sale.payment)); await L.panel(dona);
      const seen = ok(await api(dona, 'GET', 'admin', { acao: 'modelos' })); assert.equal(seen.vendidos, 1); assert.equal(seen.recebido_centavos, 500); assert.deepEqual(seen.conferir.map((c) => c.result), ['duplicado', 'valor_divergente']); assert.equal(seen.conferir[0].pagamento, String(again));
      mp.set(again, { status: 'refunded', transaction_amount_refunded: 5 }); await L.notify(again); assert.equal(ok(await api(dona, 'GET', 'admin', { acao: 'modelos' })).conferir.length, 1, 'sobra o de valor errado'); assert.deepEqual((await mine(ana)).owned, ['relojoaria'], 'devolver a cobrança repetida não tira o modelo');
      await L.panel(beto); assert.equal((await api(beto, 'GET', 'admin', { acao: 'modelos' })).code, 'role_denied'); assert.equal((await api(ana, 'GET', 'admin', { acao: 'modelos' })).status, 403);
    });
    await t('dinheiro devolvido: o modelo sai da conta, o site no ar continua e só a próxima publicação pede o modelo', async () => {
      mp.set(sale.payment, { status: 'refunded', transaction_amount_refunded: 5 }); await L.notify(sale.payment); await L.notify(sale.payment); assert.deepEqual((await mine(ana)).owned, []); assert.equal(L.site(sale.id).status, 'publicado');
      assert.equal((await api(ana, 'POST', 'publicacao', { acao: 'publicar', id: sale.id })).code, 'model_required'); ok(await pay(ana, 'comprar_modelo', { modelo: 'relojoaria' })); assert.equal(order(ana, 'relojoaria').status, 'pendente');
    });
    await t('aviso perdido: a fila encontra o pagamento sozinha, e pedido vencido expira', async () => {
      const o = order(bia, 'litoral'); mp.pay(o.id, 3); fresh(); ok(await L.queue().then((r) => ({ ...r, body: JSON.stringify(r.json) }))); assert.deepEqual((await mine(bia)).owned, ['litoral']);
      ok(await pay(bia, 'comprar_modelo', { modelo: 'atelie' })); db.sql("update public.lks_model_orders set expires_at = now() - interval '1 minute', checked_at = null where model='atelie'"); await L.queue(); assert.equal(order(bia, 'atelie').status, 'expirado'); assert.deepEqual((await mine(bia)).pending, []);
    });
    await t('o navegador não consegue dar um modelo a si mesmo nem ver compras de outra pessoa', async () => {
      const row = { owner_id: bia.id, model: 'cobre', model_name: 'x', amount_cents: 500, status: 'aprovado' };
      assert((await db.rest(bia.token, 'POST', 'lks_model_orders', row)).status >= 401); assert((await db.rest(bia.token, 'PATCH', 'lks_model_orders?model=eq.atelie', { status: 'aprovado' })).status >= 401); assert((await db.rest(null, 'GET', 'lks_model_orders?select=model')).status >= 401);
      for (const [fn, args] of [['lks_model_apply', { p_order: order(bia, 'atelie').id, p_payment: '1', p_status: 'aprovado', p_amount: 300, p_refunded: 0, p_method: 'x' }], ['lks_model_owned', { p_owner: bia.id, p_model: 'revista' }], ['lks_admin_models', {}]]) assert((await db.rest(bia.token, 'POST', `rpc/${fn}`, args)).status >= 401, fn);
      const { data } = await db.rest(bia.token, 'GET', 'lks_model_orders?select=owner_id'); assert(data.length && data.every((r) => r.owner_id === bia.id)); assert((await db.rest(bia.token, 'GET', 'lks_model_orders?select=payment_id')).status >= 400);
      assert.throws(() => db.sql("update public.lks_model_orders set amount_cents=100 where model='litoral'"), /order_locked/); assert.throws(() => db.sql('delete from public.lks_model_orders'), /append_only/);
    });
    await t('Mercado Pago fora do ar: avisa, nada é liberado e o pedido continua o mesmo depois', async () => {
      fresh(); mp.state.down = true; assert.equal((await pay(ana, 'comprar_modelo', { modelo: 'cobre' })).code, 'payment_down'); mp.state.down = false; ok(await pay(ana, 'comprar_modelo', { modelo: 'cobre' })); assert.equal(db.sql("select count(*) from public.lks_model_orders where model='cobre'"), '1');
    });
    await t('banco ainda sem a migração 011: a loja diz que não abriu e o resto funciona', async () => {
      db.sql("alter table public.lks_model_orders rename to guardada; alter function public.lks_model_owned(uuid, text) rename to guardada_1; alter function public.lks_model_order(uuid, text, text, integer) rename to guardada_2; alter function public.lks_models_to_check(uuid) rename to guardada_3; notify pgrst, 'reload schema'");
      for (let i = 0; i < 40 && (await mine(ana)).open; i++) await new Promise((r) => setTimeout(r, 100));
      const now = await mine(ana); assert.equal(now.open, false); assert.deepEqual(now.owned, []); fresh2(); assert.equal((await pay(ana, 'comprar_modelo', { modelo: 'revista' })).code, 'models_closed'); ok(await pay(ana, 'conferir_modelos'));
      const id = await site(bia, 'sem-loja', 'orbe'); ok(await pay(bia, 'criar', { id, plano: 'mensal' })); const o = db.one(`select id, amount_cents from public.lks_orders where project_id='${id}'`); await L.notify(mp.pay(o.id, o.amount_cents / 100)); await L.queue(); assert.equal(L.site(id).status, 'publicado');
    });
    function fresh2() { db.sql("delete from public.lks_rate where key like 'pedido:%'"); }
  } finally { await L.stop(); }
  end();
})().catch((e) => { real(e); process.exit(1); });
