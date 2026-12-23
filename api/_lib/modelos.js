'use strict';
/**
 * Modelos de site pagos. O modelo é comprado uma vez e vale para todos os sites da conta.
 * O valor cobrado sai sempre daqui; os de js/config.js são só para mostrar (um teste confere que são iguais).
 */
const D = require('./plataforma');
const P = require('../../js/site-projeto');
const MP = require('./mercadopago');

const PRICES = Object.freeze({ especial: 300, premium: 500 });
const find = (key) => P.MODELS.find((m) => m.key === key);
const price = (model) => PRICES[model.tier] || 0;
/** Banco ainda sem a migração 011: ninguém comprou e a venda não abriu. */
const missing = (e) => ['PGRST202', 'PGRST205', '42P01'].includes(e.detail);

/** Modelo pago que o dono do site ainda não comprou, ou null. */
async function owed(data, owner) {
  const model = find(data && data.design && data.design.model);
  if (!model || !price(model)) return null;
  const has = await D.rpc('lks_model_owned', { p_owner: owner, p_model: model.key }).catch((e) => { if (missing(e)) return false; throw e; });
  return has ? null : model;
}
/** Barra a publicação e os arquivos enquanto o modelo não for da pessoa. */
async function need(data, owner) {
  const model = await owed(data, owner);
  if (model) throw new D.AppError('model_required', model.key);
}

/** O que a pessoa já comprou e o que está em aberto. */
async function list(user) {
  let rows = [], open = MP.configured();
  try { rows = await D.select('lks_model_orders?status=in.(aprovado,pendente,recusado)&select=model,status,expires_at&order=created_at.desc&limit=100', user); } catch (e) { if (!missing(e)) throw e; open = false; }
  const by = (check) => [...new Set(rows.filter(check).map((r) => r.model))];
  return { prices: PRICES, open, owned: by((r) => r.status === 'aprovado'), pending: by((r) => r.status !== 'aprovado' && Date.parse(r.expires_at) > Date.now()) };
}
async function buy(key, project, user) {
  const model = find(key);
  if (!model || !price(model)) throw new D.AppError('model_unknown');
  if (project) D.needId(project);
  let order;
  try { order = await D.rpc('lks_model_order', { p_owner: user.id, p_model: model.key, p_name: model.name, p_cents: price(model) }); } catch (e) { throw missing(e) ? new D.AppError('models_closed') : e; }
  if (order.checkout_url) return order.checkout_url;
  const made = await MP.createCheckout({ ...order, kind: `modelo_${model.tier}`, description: `LKS: modelo de site ${model.name}`, project_title: 'Compra única, para todos os sites da sua conta', back: `modelo=${model.key}${project ? `&site=${project}` : ''}#builder` });
  await D.rpc('lks_model_link', { p_order: order.id, p_preference: made.id, p_url: made.url });
  return made.url;
}
const apply = (p) => D.rpc('lks_model_apply', { p_order: p.order, p_payment: p.id, p_status: p.status, p_amount: p.amount, p_refunded: p.refunded, p_method: p.method });
/** Consulta no provedor os pedidos em aberto, de uma pessoa ou de todas. */
async function check(owner) {
  let orders;
  try { orders = await D.rpc('lks_models_to_check', { p_owner: owner || null }); } catch (e) { if (missing(e)) return; throw e; }
  for (const id of orders) for (const p of await MP.findPayments(id)) await apply(p);
}
/** Aviso do Mercado Pago sobre um pedido de modelo. Devolve se o pedido era um destes. */
async function notice(payment) {
  try { if (!(await D.select(`lks_model_orders?id=eq.${payment.order}&select=id`)).length) return false; } catch (e) { if (missing(e)) return false; throw e; }
  await apply(payment);
  return true;
}
module.exports = { PRICES, find, price, missing, owed, need, list, buy, check, notice };
