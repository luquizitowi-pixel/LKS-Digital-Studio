'use strict';
/** Loja do cliente: vitrine, compra pela hospedagem, estoque sob disputa, Pix do lojista, pedidos e isolamento entre contas. Pagamento: o código Pix é conferido, nenhum dinheiro circula. */
const assert = require('assert/strict');
const http = require('http');
const crypto = require('crypto');
const { start, project, png, dataUrl } = require('./plataforma');
const { runner } = require('./ambiente');
const Pix = require('../../api/_lib/pix');

(async () => {
  const L = await start(), { t, end } = runner(), { api, db, mail } = L;
  try {
    const ana = await db.signUp('ana@teste.dev'), bia = await db.signUp('bia@teste.dev'), post = (who, acao, id, more) => api(who, 'POST', 'projetos', { acao, id, ...more });
    const store = { type: 'store', heading: 'Loja', body: 'Peça por aqui.', offers: [{ name: 'Bolo de milho', price: 'R$ 25,50', note: 'Inteiro' }, { name: 'Sob consulta', price: '', note: '' }] };
    const novo = async (who, slug) => { const p = project(slug); p.sections.push(store); const r = await api(who, 'POST', 'projetos', { acao: 'salvar', project: p }); assert.equal(r.status, 200, r.body.toString()); const id = r.json.id; await api(who, 'POST', 'publicacao', { acao: 'endereco', id, nome: slug }); return id; };
    const go = async (who, id) => { L.pay(id); const r = await api(who, 'POST', 'publicacao', { acao: 'publicar', id }); assert.equal(r.status, 200, r.body.toString()); await L.queue(); assert.equal(L.site(id).status, 'publicado'); };
    /* o visitante fala só com o endereço do site */
    const site = (slug, method, path, data, headers = {}) => new Promise((ok, no) => { const body = data === undefined ? '' : typeof data === 'string' ? data : JSON.stringify(data); const r = http.request({ host: '127.0.0.1', port: L.hosting, method, path, agent: false, headers: { Host: `${L.host(slug)}:${L.hosting}`, ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}), ...headers } }, (res) => { const p = []; res.on('data', (c) => p.push(c)).on('end', () => { const text = Buffer.concat(p).toString(); let json = null; try { json = JSON.parse(text); } catch (_) { /* página */ } ok({ status: res.statusCode, headers: res.headers, text, json, code: json && json.error && json.error.code }); }); }); r.on('error', no); r.end(body); });
    const free = () => db.sql("delete from public.lks_rate where key like 'loja%' or key like 'api:%'");
    const window2 = async (slug) => (await api(null, 'GET', 'publicacao', { acao: 'loja_vitrine' })) && (await new Promise((ok) => { http.get({ host: 'localhost', port: L.port, path: '/api/publicacao?acao=loja_vitrine', headers: { 'X-LKS-Loja': process.env.LKS_HOSTING_TOKEN, 'X-LKS-Site': L.site(slug).storage_key } }, (r) => { let b = ''; r.on('data', (d) => { b += d; }).on('end', () => ok(JSON.parse(b))); }); }));
    const order = (items, more) => ({ chave: crypto.randomUUID(), nome: 'Carlos Prado', celular: '(14) 99876-5432', entrega: 'retirada', endereco: '', recado: '', itens: items, ...more });
    const conf = { aberta: true, pix_tipo: 'email', pix_chave: 'Padaria@Teste.dev', pix_nome: 'Padaria São João Ltda', pix_cidade: 'Bauru', entrega: true, retirada: true, frete_centavos: 700, recado: 'Entregamos em Bauru.' };
    const id = await novo(ana, 'loja-ana'), other = await novo(bia, 'loja-bia'); let bolo, pao, first;
    const prod = async (who, pid, dados, produto) => post(who, 'produto_salvar', pid, { produto, dados });

    await t('Pix: chaves conferidas e código igual ao exemplo do Banco Central', async () => {
      assert.equal(Pix.code({ key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA', cents: 100, id: 'A1' }).slice(0, 81), '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039');
      /* CRC-16 CCITT-FALSE: valor de conferência padrão "123456789" = 29B1; e o exemplo do manual do Pix termina em 1D3D */
      const manual = '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304'; let c = 0xffff; for (const b of Buffer.from(manual)) { c ^= b << 8; for (let i = 0; i < 8; i++) c = ((c & 0x8000) ? (c << 1) ^ 0x1021 : c << 1) & 0xffff; } assert.equal(c.toString(16).toUpperCase(), '1D3D');
      assert.equal(Pix.key('documento', '529.982.247-25'), '52998224725'); assert.equal(Pix.key('documento', '529.982.247-26'), ''); assert.equal(Pix.key('documento', '11.222.333/0001-81'), '11222333000181'); assert.equal(Pix.key('documento', '11.222.333/0001-82'), ''); assert.equal(Pix.key('documento', '111.111.111-11'), '');
      assert.equal(Pix.key('celular', '(14) 99999-0000'), '+5514999990000'); assert.equal(Pix.key('celular', '+55 14 99999-0000'), '+5514999990000'); assert.equal(Pix.key('celular', '1432220000'), ''); assert.equal(Pix.key('email', 'a b@c.d'), ''); assert.equal(Pix.key('outra', 'x'), '');
    });
    await t('lojista configura; dado errado é recusado com explicação', async () => {
      const v = (await api(ana, 'GET', 'projetos', { acao: 'loja', id })).json; assert.equal(v.loja, null); assert.equal(v.secao, true); assert.equal(v.no_ar, false); assert.equal(v.sugestoes, 1);
      for (const [more, code] of [[{ pix_chave: 'errada' }, 'pix_invalid'], [{ pix_nome: '' }, 'pix_owner'], [{ entrega: false, retirada: false }, 'store_delivery'], [{ frete_centavos: -1 }, 'invalid_request']]) assert.equal((await post(ana, 'loja_salvar', id, { loja: { ...conf, ...more } })).code, code);
      const r = await post(ana, 'loja_salvar', id, { loja: conf }); assert.equal(r.status, 200, r.body.toString()); assert.deepEqual([r.json.loja.pix_key, r.json.loja.pix_tipo, r.json.loja.pix_name], ['padaria@teste.dev', 'email', 'Padaria Sao Joao Ltda']);
    });
    await t('produtos: do projeto, com foto, limites e preço válido', async () => {
      let r = await post(ana, 'produtos_trazer', id); assert.equal(r.json.produtos.length, 1); assert.equal(r.json.produtos[0].price_cents, 2550); await post(ana, 'produtos_trazer', id); bolo = r.json.produtos[0];
      const ref = (await post(ana, 'foto', id, { data: dataUrl(png(9, 9, 200, 30)) })).json.ref;
      r = await prod(ana, id, { nome: 'Pão <b>francês</b>', descricao: 'Assado cedo', categoria: 'Pães', preco_centavos: 150, estoque: 10, foto: ref, ativo: true }); assert.equal(r.status, 200, r.body.toString()); assert.equal(r.json.produtos.length, 2); pao = r.json.produtos.find((p) => p.stock === 10); assert.equal(`lks:${pao.photo}`, ref);
      for (const d of [{ nome: '', preco_centavos: 1 }, { nome: 'x', preco_centavos: 0 }, { nome: 'x', preco_centavos: 1.5 }, { nome: 'x', preco_centavos: 1, estoque: -1 }]) assert.equal((await prod(ana, id, d)).status, 400);
      assert.equal((await prod(ana, id, { nome: 'x', preco_centavos: 1, foto: `lks:${'0'.repeat(64)}.png` })).code, 'photos_not_sent');
      db.sql(`insert into public.lks_products (project_id, owner_id, name, price_cents, active) select '${other}', '${bia.id}', 'n' || g, 100, false from generate_series(1, 100) g`); assert.equal((await prod(bia, other, { nome: 'x', preco_centavos: 1 })).code, 'too_many_products'); db.sql(`delete from public.lks_products where project_id='${other}'`);
    });
    await t('site publicado leva a loja; antes de publicar não existe vitrine', async () => {
      assert.equal((await site('loja-ana', 'GET', '/loja/vitrine')).status, 404); await go(ana, id);
      const page = await site('loja-ana', 'GET', '/'); assert.match(page.text, /data-shop/); const js = [...page.text.matchAll(/src="(\/a\/[0-9a-f]{64}\.js)"/g)].map((m) => m[1]); assert.equal(js.length, 2); assert.match((await site('loja-ana', 'GET', js[1])).text, /lks-sacola/); assert.match(page.headers['content-security-policy'], /connect-src 'self'/);
      const v = await site('loja-ana', 'GET', '/loja/vitrine'); assert.equal(v.status, 200, v.text); assert.equal(v.json.loja.products.length, 2); assert.equal(v.json.loja.pix, true); assert(!/padaria@teste|owner|pix_key|project_id/.test(v.text), 'a chave Pix não aparece antes da compra');
      assert.equal((await site('loja-ana', 'GET', `/a/${pao.photo}`)).status, 200, 'foto do produto abre sem publicar de novo');
    });
    await t('arquivos para baixar não levam a loja, que não funcionaria fora daqui', async () => { const f = (await api(ana, 'GET', 'publicacao', { acao: 'arquivos', id })).json.files, page = Buffer.from(f.find((x) => x.name === 'index.html').data, 'base64').toString(); assert(!/data-shop|data-go="store"/.test(page)); assert.equal(f.filter((x) => x.name.endsWith('.js')).length, 1); });
    await t('compra: preço e frete do servidor, Pix do lojista, estoque baixado', async () => {
      const r = await site('loja-ana', 'POST', '/loja/pedido', order([{ id: pao.id, q: 3, price_cents: 1 }, { id: bolo.id, q: 1 }], { entrega: 'entrega', endereco: 'Rua Sete, 10, Centro, Bauru', total_cents: 1 })); assert.equal(r.status, 200, r.text); first = r.json;
      const o = (await site('loja-ana', 'GET', `/loja/pedido?codigo=${first.codigo}&chave=${first.chave}`)).json.pedido; assert.deepEqual([o.items_cents, o.shipping_cents, o.total_cents, o.status], [3000, 700, 3700, 'aguardando_pagamento']);
      assert.match(o.pix, /0117padaria@teste\.dev/); assert.match(o.pix, /540537\.00/); assert.match(o.pix, new RegExp(`0506${first.codigo}6304[0-9A-F]{4}$`)); assert.equal(db.sql(`select stock from public.lks_products where id='${pao.id}'`), '7'); assert(!/Carlos|99876|Rua Sete/.test(JSON.stringify(o)), 'o link do pedido não mostra os dados da pessoa');
      assert.equal(db.sql(`select count(*) from public.lks_orders where project_id='${id}'`), '0', 'pedido da loja nunca se mistura com pagamento à LKS');
    });
    await t('repetir o envio devolve o mesmo pedido', async () => {
      const o = order([{ id: pao.id, q: 1 }]), all = await Promise.all([1, 2, 3].map(() => site('loja-ana', 'POST', '/loja/pedido', o))), good = all.filter((r) => r.status === 200); assert(good.length >= 1, all[0].text); const again = await site('loja-ana', 'POST', '/loja/pedido', o); assert.equal(again.json.codigo, good[0].json.codigo); assert.equal(db.sql(`select stock from public.lks_products where id='${pao.id}'`), '6'); assert.equal(new Set(good.map((r) => r.json.chave)).size, 1);
    });
    await t('estoque disputado: 12 compras ao mesmo tempo, só vende o que tem', async () => {
      free(); const all = await Promise.all(Array.from({ length: 12 }, () => site('loja-ana', 'POST', '/loja/pedido', order([{ id: pao.id, q: 1 }])))); assert.equal(all.filter((r) => r.status === 200).length, 6); assert(all.filter((r) => r.status !== 200).every((r) => r.code === 'out_of_stock')); assert.equal(db.sql(`select stock from public.lks_products where id='${pao.id}'`), '0');
      free(); const n = db.sql('select count(*) from public.lks_shop_orders'); assert.equal((await site('loja-ana', 'POST', '/loja/pedido', order([{ id: bolo.id, q: 1 }, { id: pao.id, q: 1 }]))).code, 'out_of_stock'); assert.equal(db.sql('select count(*) from public.lks_shop_orders'), n, 'compra recusada não deixa nada pela metade');
    });
    await t('pedido errado é recusado', async () => {
      const bad = [[order([]), 'cart_invalid'], [order([{ id: bolo.id, q: 0 }]), 'cart_invalid'], [order([{ id: bolo.id, q: -5 }]), 'cart_invalid'], [order([{ id: bolo.id, q: 100 }]), 'cart_invalid'], [order([{ id: bolo.id, q: 1 }, { id: bolo.id, q: 1 }]), 'cart_invalid'], [order([{ id: crypto.randomUUID(), q: 1 }]), 'product_gone'], [order([{ id: bolo.id, q: 1 }], { nome: 'x' }), 'buyer_invalid'], [order([{ id: bolo.id, q: 1 }], { celular: '123' }), 'buyer_invalid'], [order([{ id: bolo.id, q: 1 }], { entrega: 'entrega', endereco: 'aqui' }), 'address_required'], [order([{ id: "x' or 1=1", q: 1 }]), 'cart_invalid']];
      for (const [o, code] of bad) { free(); const r = await site('loja-ana', 'POST', '/loja/pedido', o); assert.equal(r.code, code, r.text); } free();
      for (const body of ['{', '[]', 'null', '{"nome":1}']) { const r = await site('loja-ana', 'POST', '/loja/pedido', body); assert(r.status >= 400 && r.status < 500, body + r.status); }
    });
    await t('compras demais do mesmo endereço param', async () => {
      free(); const codes = []; for (let i = 0; i < 14; i++) codes.push((await site('loja-ana', 'POST', '/loja/pedido', order([{ id: crypto.randomUUID(), q: 1 }]))).status);
      assert(codes[0] === 409 || codes[0] === 404 || codes[0] === 400, codes[0]); assert.equal(codes.at(-1), 429); assert(codes.filter((c) => c === 429).length <= 4, 'os primeiros pedidos passam'); assert(!db.sql("select string_agg(key, ' ') from public.lks_rate").includes('127.0.0.1'), 'o endereço do visitante não é guardado'); free();
    });
    await t('só a hospedagem entra pela porta do comprador', async () => {
      for (const [method, acao] of [['GET', 'loja_vitrine'], ['GET', 'loja_pedido'], ['POST', 'loja_comprar']]) for (const who of [null, ana]) assert.equal((await api(who, method, 'publicacao', { acao })).status, 404, acao);
      const r = await fetch(`http://localhost:${L.port}/api/publicacao?acao=loja_vitrine`, { headers: { 'X-LKS-Loja': 'chute', 'X-LKS-Site': L.site(id).storage_key } }); assert.equal(r.status, 404);
    });
    await t('chave errada não mostra pedido de ninguém, nem pelo site de outra loja', async () => {
      await go(bia, other); for (const [slug, code, key] of [['loja-ana', first.codigo, '0'.repeat(32)], ['loja-ana', 'AAAAAA', first.chave], ['loja-bia', first.codigo, first.chave], ['loja-ana', first.codigo, '']]) assert.equal((await site(slug, 'GET', `/loja/pedido?codigo=${code}&chave=${key}`)).status, 404);
      assert.equal((await site('loja-bia', 'POST', '/loja/pedido', order([{ id: bolo.id, q: 1 }]))).code, 'store_closed'); await post(bia, 'loja_salvar', other, { loja: { ...conf, pix_chave: '', pix_nome: '', pix_cidade: '' } }); assert.equal((await site('loja-bia', 'POST', '/loja/pedido', order([{ id: bolo.id, q: 1 }]))).code, 'product_gone');
    });
    await t('uma conta não vê nem mexe na loja da outra', async () => {
      const pedido = db.one(`select id from public.lks_shop_orders where code='${first.codigo}'`).id;
      assert.equal((await api(bia, 'GET', 'projetos', { acao: 'loja', id })).status, 404); assert.equal((await post(bia, 'loja_salvar', id, { loja: conf })).status, 404); assert.equal((await prod(bia, id, { nome: 'x', preco_centavos: 1 })).status, 404); assert.equal((await prod(bia, other, { nome: 'x', preco_centavos: 1 }, pao.id)).code, 'product_not_found');
      assert.equal((await post(bia, 'produto_excluir', other, { produto: pao.id })).code, 'product_not_found'); assert.equal((await post(bia, 'pedido_situacao', other, { pedido, situacao: 'pago' })).code, 'order_not_found'); assert.equal((await post(bia, 'pedido_situacao', id, { pedido, situacao: 'pago' })).code, 'order_not_found');
      for (const table of ['lks_stores', 'lks_products', 'lks_shop_orders?select=code', 'lks_shop_items']) { const mine = await db.rest(ana.token, 'GET', table), her = await db.rest(bia.token, 'GET', `${table}${table.includes('?') ? '&' : '?'}${table === 'lks_stores' || table === 'lks_products' ? `project_id=eq.${id}` : ''}`); assert(mine.data.length > 0, table); assert.equal(her.data.length, 0, table); assert((await db.rest(null, 'GET', table)).status >= 400 || !(await db.rest(null, 'GET', table)).data.length, table); }
      assert.equal((await db.rest(ana.token, 'GET', 'lks_shop_orders?select=secret')).status, 403); assert((await db.rest(ana.token, 'PATCH', `lks_shop_orders?id=eq.${pedido}`, { status: 'pago' })).status >= 400); assert((await db.rest(ana.token, 'PATCH', `lks_products?id=eq.${pao.id}`, { stock: 999 })).status >= 400);
      for (const fn of ['lks_shop_buy', 'lks_shop_status', 'lks_product_save', 'lks_shop_window', 'lks_free_usage']) assert((await db.rest(ana.token, 'POST', `rpc/${fn}`, {})).status >= 400, fn);
    });
    await t('lojista acompanha; situação só anda para a frente; cancelar devolve o estoque uma vez', async () => {
      const v = (await api(ana, 'GET', 'projetos', { acao: 'loja', id })).json, o = v.pedidos.find((x) => x.code === first.codigo); assert.equal(o.customer_phone, '14998765432'); assert.equal(o.items.length, 2);
      let r = await post(ana, 'pedido_situacao', id, { pedido: o.id, situacao: 'pago' }); assert.equal(r.status, 200); assert.equal((await post(ana, 'pedido_situacao', id, { pedido: o.id, situacao: 'aguardando_pagamento' })).code, 'status_invalid');
      const seen = (await site('loja-ana', 'GET', `/loja/pedido?codigo=${first.codigo}&chave=${first.chave}`)).json.pedido; assert.equal(seen.status, 'pago'); assert.equal(seen.pix, '', 'pedido pago não pede Pix de novo');
      await post(ana, 'pedido_situacao', id, { pedido: o.id, situacao: 'preparando' }); assert.equal((await post(ana, 'pedido_situacao', id, { pedido: o.id, situacao: 'pago' })).code, 'status_invalid');
      const stock = () => Number(db.sql(`select stock from public.lks_products where id='${pao.id}'`)), before = stock(); await Promise.all([1, 2].map(() => post(ana, 'pedido_situacao', id, { pedido: o.id, situacao: 'cancelado' }))); assert.equal(stock(), before + 3); assert.equal((await post(ana, 'pedido_situacao', id, { pedido: o.id, situacao: 'pago' })).code, 'status_invalid');
      assert.equal(db.one(`select jsonb_array_length(history) n from public.lks_shop_orders where id='${o.id}'`).n, 4);
    });
    await t('editar o produto não apaga uma venda que aconteceu no meio', async () => {
      const dados = { nome: 'Pão', foto: `lks:${pao.photo}`, preco_centavos: 200, estoque: 50, estoque_visto: 3, ativo: true }; free(); assert.equal((await site('loja-ana', 'POST', '/loja/pedido', order([{ id: pao.id, q: 1 }]))).status, 200);
      assert.equal((await prod(ana, id, dados, pao.id)).code, 'stock_changed'); assert.equal((await prod(ana, id, { ...dados, estoque_visto: 2 }, pao.id)).status, 200); const old = db.one(`select price_cents p from public.lks_shop_items where product_id='${pao.id}' limit 1`); assert.equal(old.p, 150, 'pedido antigo guarda o preço da compra');
    });
    await t('pedido sem pagamento por 3 dias é cancelado sozinho', async () => {
      const before = Number(db.sql(`select stock from public.lks_products where id='${pao.id}'`)), n = Number(db.sql(`select count(*) from public.lks_shop_orders o where status='aguardando_pagamento'`)); db.sql("update public.lks_shop_orders set created_at = now() - interval '4 days' where id = (select o.id from public.lks_shop_orders o join public.lks_shop_items i on i.order_id = o.id where o.status = 'aguardando_pagamento' and i.product_id = '" + pao.id + "' limit 1)");
      db.sql("delete from public.lks_rate where key='faxina'"); await L.queue(); assert.equal(Number(db.sql("select count(*) from public.lks_shop_orders where status='aguardando_pagamento'")), n - 1); assert.equal(Number(db.sql(`select stock from public.lks_products where id='${pao.id}'`)), before + 1);
    });
    await t('lojista é avisado: na conta sempre, por e-mail até 20 por dia', async () => {
      await L.queue(); const mails = mail.state.sent.filter((m) => /Pedido novo/.test(m.subject)); assert(mails.length > 0); assert(mails.every((m) => String(m.to).includes('ana@'))); assert(!/Carlos|99876/.test(JSON.stringify(mails)), 'o e-mail não leva dados do comprador');
      db.sql(`insert into public.lks_notices (key, kind, audience, project_id, detail) select 'pedido:x' || g, 'pedido', 'cliente', '${id}', '{}' from generate_series(1, 20) g`); const n = db.sql("select count(*) from public.lks_notices where kind='pedido'"); free(); assert.equal((await site('loja-ana', 'POST', '/loja/pedido', order([{ id: bolo.id, q: 1 }]))).status, 200); assert.equal(db.sql("select count(*) from public.lks_notices where kind='pedido'"), n); db.sql("delete from public.lks_notices where key like 'pedido:x%'");
      assert.equal((await api(ana, 'POST', 'conta', { acao: 'avisar', sites: true, dominios: true, loja: false, novidades: false })).status, 200); const m = mail.state.sent.length; db.sql("delete from public.lks_notices where kind='pedido'"); free(); await site('loja-ana', 'POST', '/loja/pedido', order([{ id: bolo.id, q: 1 }])); await L.queue(); assert.equal(mail.state.sent.length, m);
    });
    await t('loja fechada, produto escondido e site fora do ar não vendem', async () => {
      free(); await post(ana, 'loja_salvar', id, { loja: { ...conf, aberta: false } }); assert.equal((await site('loja-ana', 'POST', '/loja/pedido', order([{ id: bolo.id, q: 1 }]))).code, 'store_closed'); await post(ana, 'loja_salvar', id, { loja: conf });
      await prod(ana, id, { nome: 'Bolo', preco_centavos: 2550, estoque: null, ativo: false }, bolo.id); assert.equal((await site('loja-ana', 'POST', '/loja/pedido', order([{ id: bolo.id, q: 1 }]))).code, 'product_gone'); assert.equal((await window2(id)).loja.products.length, 1);
      db.sql(`select public.lks_take_down('${id}', null, 'equipe', 'suspender', 'x')`); assert.equal((await window2(id)).loja, null); db.sql(`select public.lks_reactivate('${id}', null, 'equipe')`); await L.queue();
    });
    await t('duplicar leva produtos e fotos, sem pedidos e com a loja fechada', async () => {
      const r = await post(ana, 'duplicar', id); assert.equal(r.status, 200, r.body.toString()); const v = (await api(ana, 'GET', 'projetos', { acao: 'loja', id: r.json.id })).json; assert.equal(v.produtos.length, 2); assert.equal(v.pedidos.length, 0); assert.equal(v.loja.open, false); const photo = v.produtos.find((p) => p.photo).photo; assert.equal((await api(ana, 'GET', 'projetos', { acao: 'foto', id: r.json.id, nome: photo })).status, 200);
      db.sql(`update public.lks_assets set created_at = now() - interval '60 days' where project_id = '${r.json.id}'`); assert.equal(db.sql(`select count(*) from public.lks_unused_assets() where project_id='${r.json.id}'`), '0', 'foto de produto nunca é limpa');
    });
    await t('publicar de novo mantém as fotos dos produtos; apagar a conta apaga a loja', async () => {
      await go(ana, id); assert.equal((await site('loja-ana', 'GET', `/a/${pao.photo}`)).status, 200); db.sql(`delete from auth.users where id='${ana.id}'`); for (const n of ['lks_stores', 'lks_products', 'lks_shop_orders']) assert.equal(db.sql(`select count(*) from public.${n} where owner_id='${ana.id}'`), '0', n);
    });
  } finally { await L.stop(); }
  end();
})().catch((e) => { console.error(e); process.exit(1); });
