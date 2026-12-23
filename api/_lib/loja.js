'use strict';
/**
 * Loja do cliente. Duas portas: a do comprador, que chega pela hospedagem (hospedagem/worker.mjs) sem login, e a do lojista, com a conta dele.
 * Preço, frete e estoque são sempre os do banco (supabase/migrations/012).
 */
const crypto = require('crypto');
const D = require('./plataforma');
const H = require('./hospedagem');
const P = require('../../js/site-projeto');
const Pix = require('./pix');

const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/ +/g, ' ').trim().slice(0, max) : '');
const STATUS = ['pago', 'preparando', 'enviado', 'entregue', 'cancelado'];
const MESSAGES = {
  store_closed: [409, 'A loja está fechada no momento.'],
  store_busy: [429, 'A loja recebeu pedidos demais hoje. Fale direto com ela.'],
  delivery_invalid: [400, 'Escolha como quer receber o pedido.'],
  address_required: [400, 'Escreva o endereço completo para a entrega.'],
  cart_invalid: [400, 'Confira os produtos da sacola.'],
  product_gone: [409, 'Um produto da sacola saiu da loja. Atualize a página.'],
  out_of_stock: [409, 'Um produto da sacola acabou ou tem menos unidades do que você pediu.'],
  buyer_invalid: [400, 'Escreva o seu nome e um celular com DDD.'],
  order_not_found: [404, 'Pedido não encontrado.'],
  status_invalid: [409, 'Esse pedido não pode mais mudar para essa situação.'],
  product_not_found: [404, 'Esse produto não existe mais.'],
  product_invalid: [400, 'Escreva o nome e um preço maior que zero.'],
  too_many_products: [409, 'A loja chegou ao limite de 100 produtos.'],
  stock_changed: [409, 'Uma venda mudou o estoque enquanto você editava. Confira a quantidade e salve de novo.'],
  pix_invalid: [400, 'A chave Pix não vale para o tipo escolhido. Confira e tente de novo.'],
  pix_owner: [400, 'Escreva o nome de quem recebe e a cidade, como estão no banco.'],
  store_delivery: [400, 'Deixe ligada a entrega, a retirada ou as duas.'],
};

/* ---------- Comprador ---------- */
/** Só a hospedagem da LKS chama: é ela quem diz de qual site veio a visita. */
async function visitor(req, name, max, seconds) {
  if (!D.configured() || !D.env('LKS_HOSTING_TOKEN') || !D.sameSecret(String(req.headers['x-lks-loja'] || ''), D.env('LKS_HOSTING_TOKEN'))) throw new D.AppError('not_found');
  const site = D.needId(req.headers['x-lks-site']);
  if (name) {
    /* o endereço de quem visita só entra misturado e cortado: serve para contar, não para identificar */
    const who = crypto.createHash('sha256').update(`${D.env('LKS_HOSTING_TOKEN')}:${String(req.headers['x-lks-visitante'] || '')}`).digest('hex').slice(0, 20);
    await D.limit(`loja-${name}:${who}`, max, seconds);
  }
  return site;
}
const open = {
  GET: {
    loja_vitrine: async (_, __, req) => ({ loja: await D.rpc('lks_shop_window', { p_site: await visitor(req) }) }),
    loja_pedido: async ({ codigo, chave }, _, req) => {
      const site = await visitor(req, 'ver', 60, 60);
      const order = /^[A-Z0-9]{6}$/.test(codigo) && /^[0-9a-f]{32}$/.test(chave) ? await D.rpc('lks_shop_order', { p_site: site, p_code: codigo, p_secret: chave }) : null;
      if (!order) throw new D.AppError('order_not_found');
      return { pedido: order };
    },
  },
  POST: {
    loja_comprar: async ({ pedido }, _, req) => {
      const site = await visitor(req, 'comprar', 12, 3600), p = pedido && typeof pedido === 'object' ? pedido : {}, phone = P.cleanContact({ phone: p.celular }).phone, name = text(p.nome, 80);
      if (name.length < 2 || !phone) throw new D.AppError('buyer_invalid');
      const items = Array.isArray(p.itens) ? p.itens.slice(0, 51).map((i) => ({ id: i && i.id, q: i && i.q })) : [];
      if (!D.isId(p.chave) || !items.length || !items.every((i) => D.isId(i.id) && Number.isInteger(i.q))) throw new D.AppError('cart_invalid');
      const made = await D.rpc('lks_shop_buy', { p_site: site, p_key: p.chave, p_data: { name, phone, address: text(p.endereco, 300), note: text(p.recado, 300), delivery: p.entrega === 'entrega' ? 'entrega' : 'retirada', items } });
      if (made.pix_key) await D.rpc('lks_shop_pix', { p_order: made.id, p_code: Pix.code({ key: made.pix_key, name: made.pix_name, city: made.pix_city, cents: made.total_cents, id: made.code }) });
      return { codigo: made.code, chave: made.secret };
    },
  },
};

/* ---------- Lojista ---------- */
const project = async (id, user) => {
  const rows = await D.select(`lks_projects?id=eq.${D.needId(id)}&deleted_at=is.null&select=id,title,project_data,lks_sites(status,live_version)`, user);
  if (!rows.length) throw new D.AppError('not_found');
  return rows[0];
};
async function view(id, user) {
  const p = await project(id, user), clean = P.clean(p.project_data), sections = clean ? clean.sections.filter((s) => s.type === 'store') : [];
  const [[store], products, orders] = await Promise.all([
    D.select(`lks_stores?project_id=eq.${id}&select=open,pix_key,pix_name,pix_city,delivery,pickup,shipping_cents,note`, user),
    D.select(`lks_products?project_id=eq.${id}&select=id,name,description,category,price_cents,stock,photo,active&order=position,created_at`, user),
    D.select(`lks_shop_orders?project_id=eq.${id}&select=id,code,customer_name,customer_phone,address,note,delivery,items_cents,shipping_cents,total_cents,status,history,created_at,lks_shop_items(name,price_cents,quantity)&order=created_at.desc&limit=100`, user),
  ]);
  return {
    titulo: p.title, no_ar: p.lks_sites.live_version !== null && p.lks_sites.status !== 'suspenso', secao: sections.some((s) => !s.off),
    sugestoes: products.length ? 0 : offers(sections).length,
    loja: store ? { ...store, pix_tipo: Pix.typeOf(store.pix_key) } : null, produtos: products, pedidos: orders.map(({ lks_shop_items: items, ...o }) => ({ ...o, items })),
  };
}
/** Produtos que a IA já escreveu no projeto, com o preço que o cliente informou. */
const cents = (v) => { const m = /(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/.exec(String(v || '')); return m ? Number(m[1].replace(/\./g, '')) * 100 + Number((m[2] || '0').padEnd(2, '0')) : 0; };
const offers = (sections) => sections.flatMap((s) => s.offers || []).map((o) => ({ name: text(o.name, 100), description: text(o.note, 600), price_cents: cents(o.price) })).filter((o) => o.name && o.price_cents > 0 && o.price_cents <= 1e7).slice(0, 20);
const saveProduct = async (user, id, product, data) => {
  const made = await D.rpc('lks_product_save', { p_owner: user.id, p_project: id, p_product: product, p_data: data });
  if (data.photo) await H.useAsset((await D.select(`lks_sites?project_id=eq.${id}&select=storage_key`))[0].storage_key, data.photo);
  return made;
};
const mine = {
  GET: { loja: async ({ id }, user) => view(id, user) },
  POST: {
    loja_salvar: async ({ id, loja: l }, user) => {
      await project(id, user);
      if (!l || typeof l !== 'object') throw new D.AppError('invalid_request');
      const raw = text(l.pix_chave, 100), key = raw ? Pix.key(l.pix_tipo, raw) : '', name = Pix.plain(l.pix_nome, 25), city = Pix.plain(l.pix_cidade, 15), ship = l.frete_centavos;
      if (raw && !key) throw new D.AppError('pix_invalid');
      if (key && (name.length < 2 || city.length < 2)) throw new D.AppError('pix_owner');
      if (l.entrega !== true && l.retirada !== true) throw new D.AppError('store_delivery');
      if (!Number.isInteger(ship) || ship < 0 || ship > 1e6) throw new D.AppError('invalid_request');
      await D.rpc('lks_store_save', { p_owner: user.id, p_project: id, p_data: { open: l.aberta === true, pix_key: key, pix_name: name, pix_city: city, delivery: l.entrega === true, pickup: l.retirada === true, shipping_cents: ship, note: text(l.recado, 400) } });
      return view(id, user);
    },
    produto_salvar: async ({ id, produto, dados: d }, user) => {
      await project(id, user);
      if (!d || typeof d !== 'object') throw new D.AppError('invalid_request');
      const name = text(d.nome, 100), price = d.preco_centavos, stock = d.estoque === null || d.estoque === undefined ? null : d.estoque;
      if (!name || !Number.isInteger(price) || price < 1 || price > 1e7) throw new D.AppError('product_invalid');
      if (stock !== null && (!Number.isInteger(stock) || stock < 0 || stock > 100000)) throw new D.AppError('invalid_request');
      const photo = d.foto && P.isAsset(d.foto) ? d.foto.slice(4) : null;
      await saveProduct(user, id, produto ? D.needId(produto) : null, { name, description: text(d.descricao, 600), category: text(d.categoria, 40), price_cents: price, stock, stock_seen: Number.isInteger(d.estoque_visto) ? d.estoque_visto : null, photo, active: d.ativo !== false });
      return view(id, user);
    },
    produto_excluir: async ({ id, produto }, user) => { await D.rpc('lks_product_delete', { p_owner: user.id, p_project: D.needId(id), p_product: D.needId(produto) }); return view(id, user); },
    /* Só quando a loja ainda está vazia: tocar duas vezes não repete os produtos. */
    produtos_trazer: async ({ id }, user) => {
      const p = await project(id, user), clean = P.clean(p.project_data);
      if (!(await D.select(`lks_products?project_id=eq.${id}&select=id&limit=1`, user)).length) for (const o of offers(clean ? clean.sections.filter((s) => s.type === 'store') : [])) await saveProduct(user, id, null, { ...o, category: '', stock: null, photo: null, active: true });
      return view(id, user);
    },
    pedido_situacao: async ({ id, pedido, situacao }, user) => {
      if (!STATUS.includes(situacao)) throw new D.AppError('status_invalid');
      await D.rpc('lks_shop_status', { p_owner: user.id, p_project: D.needId(id), p_order: D.needId(pedido), p_status: situacao });
      return view(id, user);
    },
  },
};
module.exports = { open, mine, MESSAGES };
