'use strict';
/** Pedidos e avisos do Mercado Pago. */
const S = require('./_lib/security');
const D = require('./_lib/plataforma');
const MP = require('./_lib/mercadopago');
const M = require('./_lib/publicacao');
const PLANS = require('./_lib/planos');

const COLUMNS = 'id,kind,amount_cents,description,status,checkout_url,payment_method,refunded_cents,period_from,period_to,paid_at,expires_at,created_at';
const orders = async (id, user) => ({ orders: await D.select(`lks_orders?project_id=eq.${D.needId(id)}&select=${COLUMNS}&order=created_at.desc&limit=50`, user) });

/** Consulta no provedor os pedidos em aberto. Devolve quantos mudaram o acesso ao site. */
async function check(projectId) {
  let changed = 0;
  for (const order of await D.rpc('lks_orders_to_check', { p_project: projectId || null })) {
    for (const p of await MP.findPayments(order)) {
      const result = await MP.apply(p);
      if (result === 'liberado' || result === 'retirado') changed += 1;
    }
  }
  return changed;
}
async function syncOrder(id) {
  const rows = await D.select(`lks_orders?id=eq.${id}&select=project_id`);
  if (rows.length) await M.syncSite(rows[0].project_id);
}

const client = D.route({
  GET: { pedidos: async ({ id }, user) => orders(id, user) },
  POST: {
    criar: async ({ id, plano }, user) => {
      if (!MP.configured()) throw new D.AppError('payment_not_configured');
      if (plano === 'dominio' && !require('./_lib/dominios').configured()) throw new D.AppError('domain_not_configured');
      await D.limit(`pedido:${user.id}`, 20, 3600);
      if (!(await D.select(`lks_projects?id=eq.${D.needId(id)}&deleted_at=is.null&select=id`, user)).length) throw new D.AppError('not_found');
      await M.rehearse(id); /* só cobra depois de provar que o site vai ao ar */
      const order = await D.rpc('lks_create_order', { p_owner: user.id, p_project: id, p_plan: String(plano), p_prices: PLANS });
      let url = order.checkout_url;
      if (!url) {
        const made = await MP.createCheckout(order);
        await D.rpc('lks_order_link', { p_order: order.id, p_preference: made.id, p_url: made.url });
        url = made.url;
      }
      return { url, order: { id: order.id, kind: order.kind, amount_cents: order.amount_cents } };
    },
    /* O cliente voltou do pagamento: confere no provedor sem esperar o aviso. */
    conferir: async ({ id }, user) => {
      await orders(id, user);
      if ((await D.select(`lks_projects?id=eq.${id}&select=id`, user)).length === 0) throw new D.AppError('not_found');
      if (!MP.configured()) throw new D.AppError('payment_not_configured');
      if (await check(id)) await M.syncSite(id);
      return orders(id, user);
    },
  },
}, { messages: {
  payment_not_configured: [503, 'O pagamento pela conta ainda não está configurado. Fale com a LKS.'],
  payment_down: [503, 'O Mercado Pago não respondeu agora. Nada foi cobrado. Tente de novo em instantes.'],
  domain_not_configured: [503, 'O plano com domínio próprio ainda não está ligado. Fale com a LKS.'],
  slug_missing: [409, 'Escolha o endereço do site antes de pagar.'],
  publishing_paused: [503, 'A publicação está em manutenção agora. Nada foi cobrado e a equipe já foi avisada. Tente de novo em alguns minutos.'],
  empty_site: [409, 'O site está sem nenhuma seção visível. Mostre pelo menos uma em Personalizar, salve e pague depois. Nada foi cobrado.'],
  photos_not_sent: [409, 'Uma foto ainda não foi enviada. Salve o projeto e tente de novo. Nada foi cobrado.'],
  asset_missing: [409, 'Uma foto do site não foi encontrada. Troque essa foto, salve e tente de novo. Nada foi cobrado.'],
  sensitive_form: [409, 'Por segurança, o formulário não pode pedir senha nem dados de cartão. Tire esse campo e tente de novo. Nada foi cobrado.'],
  suspended: [409, 'Este site está suspenso. Fale com a LKS.'],
  plan_active: [409, 'O plano com domínio próprio ainda está valendo e não tem mensalidade.'],
  already_paid: [409, 'Este site já está pago por mais de um período adiante.'],
} });

async function notice(req, res, url) {
  S.setCommonHeaders(res);
  if (req.method !== 'POST') return S.sendError(res, 405, 'method_not_allowed', 'Método não permitido.');
  if (!MP.configured() || !D.configured()) return S.sendError(res, 503, 'not_configured', 'Pagamento não configurado.');
  const id = url.searchParams.get('data.id') || '';
  if (!MP.validSignature({ signature: req.headers['x-signature'], requestId: req.headers['x-request-id'], dataId: id })) return S.sendError(res, 401, 'invalid_signature', 'Assinatura inválida.');
  const type = url.searchParams.get('type') || url.searchParams.get('topic');
  if (type !== 'payment' || !/^\d{1,20}$/.test(id)) return res.status(200).json({ ignored: true });
  try {
    const payment = await MP.getPayment(id); /* o conteúdo do aviso não é usado */
    if (!payment) return res.status(200).json({ ignored: true });
    const result = await MP.apply(payment);
    if (result === 'liberado' || result === 'retirado') await syncOrder(payment.order);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('aviso de pagamento', e.code || e.message);
    return S.sendError(res, 503, 'unavailable', 'Tente de novo.'); /* o provedor reenvia */
  }
}
module.exports = (req, res) => {
  const url = new URL(req.url, 'http://x');
  return url.searchParams.get('origem') === 'mercadopago' ? notice(req, res, url) : client(req, res);
};
module.exports.check = check;
