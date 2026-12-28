'use strict';
/**
 * Mercado Pago, só Pix: a cobrança nasce aqui e o cliente vê o QR Code e o copia e cola na própria LKS, sem sair da tela.
 * A LKS não aceita cartão nem boleto. A renovação no cartão, feita antes desta regra, fica desligada (renewals) e só sabe parar o que existir.
 * Um aviso recebido nunca libera nada sozinho: o pagamento é sempre consultado direto no provedor.
 */
const crypto = require('crypto');
const D = require('./plataforma');

const configured = () => Boolean(D.env('MP_ACCESS_TOKEN') && D.env('MP_WEBHOOK_SECRET') && D.env('LKS_PUBLIC_URL'));
const base = () => (D.env('MP_API_URL') || 'https://api.mercadopago.com').replace(/\/$/, ''); /* outro endereço só nos testes */

/* refused: código de erro para quando o provedor entende o pedido e não aceita. Sem ele, toda falha é "não respondeu". */
async function call(method, path, body, key, refused) {
  let response;
  try {
    response = await fetch(base() + path, {
      method, signal: AbortSignal.timeout(12000),
      headers: { Authorization: `Bearer ${D.env('MP_ACCESS_TOKEN')}`, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(key ? { 'X-Idempotency-Key': key } : {}) },
      body: body && JSON.stringify(body),
    });
  } catch (_) { throw new D.AppError('payment_down'); }
  if (response.status === 404) return null;
  if (refused && response.status >= 400 && response.status < 500 && ![401, 403, 408, 429].includes(response.status)) {
    const why = await response.json().catch(() => ({}));
    console.error('mercado pago recusou', response.status, path.split('?')[0].replace(/\d{5,}/g, 'N'));
    throw new D.AppError(refused, String(why.message || '').slice(0, 200));
  }
  if (!response.ok) { console.error('mercado pago', response.status, path.split('?')[0].replace(/\d{5,}/g, 'N')); throw new D.AppError('payment_down'); }
  return response.json().catch(() => { throw new D.AppError('payment_down'); });
}

/** No endereço de teste só vale conta de teste. As duas chaves começam com APP_USR, então quem diz é o próprio provedor. Na dúvida, não cobra. */
const testing = () => { try { return new URL(D.env('LKS_PUBLIC_URL')).hostname.startsWith('teste.'); } catch (_) { return true; } };
let proven = '';
async function onlyTest() {
  const token = D.env('MP_ACCESS_TOKEN');
  if (!testing() || token.startsWith('TEST-') || (proven && proven === token)) return;
  const me = await call('GET', '/users/me');
  if (!me || !Array.isArray(me.tags) || !me.tags.includes('test_user')) throw new D.AppError('payment_test_only');
  proven = token;
}

/** Cobrança Pix de um pedido. key igual devolve sempre a mesma cobrança: repetir o pedido não cria outra. */
async function createPix(order, email, key) {
  await onlyTest();
  const home = D.env('LKS_PUBLIC_URL').replace(/\/$/, '');
  const pix = readPix(await call('POST', '/v1/payments', {
    transaction_amount: order.amount_cents / 100, description: `LKS: ${order.description}`, payment_method_id: 'pix',
    external_reference: order.id, notification_url: `${home}/api/pagamentos?origem=mercadopago`,
    date_of_expiration: new Date(order.expires_at).toISOString().replace('Z', '+00:00'), payer: { email },
  }, key, 'pix_refused'));
  if (!pix || pix.order !== order.id || pix.amount !== order.amount_cents || pix.status !== 'pendente' || !pix.code) throw new D.AppError('payment_down');
  return pix;
}
const getPix = async (id) => readPix(await call('GET', `/v1/payments/${encodeURIComponent(id)}`));
/** Inutiliza um código que não vale mais, para ninguém pagar o valor ou o plano antigo. */
const cancelPix = async (id) => readPix(await call('PUT', `/v1/payments/${encodeURIComponent(id)}`, { status: 'cancelled' }));
/** O cliente só é levado para a página do próprio provedor. */
function page(data) {
  const url = data && data.init_point, test = D.env('MP_API_URL');
  let host = '', safe = false;
  try { const u = new URL(url); host = u.hostname; safe = u.protocol === 'https:' || Boolean(test); } catch (_) { /* resposta sem endereço */ }
  if (!data || !data.id || !safe || !(/(^|\.)mercadopago\.com(\.br)?$/.test(host) || (test && host === new URL(base()).hostname))) throw new D.AppError('payment_down');
  return { id: String(data.id), url };
}

const STATUS = {
  approved: 'aprovado', pending: 'pendente', in_process: 'pendente', in_mediation: 'pendente', authorized: 'pendente',
  rejected: 'recusado', cancelled: 'cancelado', refunded: 'estornado', charged_back: 'contestado',
};
const cents = (v) => Math.round(Number(v || 0) * 100);
/** Só o que a LKS precisa. Nada de dados pessoais ou do cartão. known: pedido que já tem este pagamento. */
function readPayment(p, known) {
  const order = known || (p && p.external_reference);
  if (!p || !p.id || !STATUS[p.status] || !D.isId(order) || p.currency_id !== 'BRL') return null;
  const status = p.status === 'cancelled' && p.status_detail === 'expired' ? 'expirado' : STATUS[p.status];
  return { order, id: String(p.id), status, amount: cents(p.transaction_amount), refunded: cents(p.transaction_amount_refunded), method: String(p.payment_type_id || p.payment_method_id || ''), detail: String(p.status_detail || '') };
}
/** O pagamento e o que a tela mostra: código copia e cola, imagem do QR Code e validade. */
function readPix(p) {
  const base = readPayment(p), data = (p && p.point_of_interaction && p.point_of_interaction.transaction_data) || {};
  if (!base) return null;
  const code = /^000201[\x20-\x7e]{20,900}$/.test(data.qr_code || '') ? data.qr_code : '', image = /^[A-Za-z0-9+/]+={0,2}$/.test(data.qr_code_base64 || '') ? data.qr_code_base64 : '';
  return { ...base, code, image: code && image ? `data:image/${image.startsWith('/9j/') ? 'jpeg' : 'png'};base64,${image}` : '', until: p.date_of_expiration || null };
}
const getPayment = async (id, known) => readPayment(await call('GET', `/v1/payments/${encodeURIComponent(id)}`), known);
async function findPayments(order) {
  const data = await call('GET', `/v1/payments/search?external_reference=${order}&sort=date_created&criteria=asc&limit=30`);
  return ((data && data.results) || []).map((p) => readPayment(p)).filter((p) => p && p.order === order);
}
/** Meios de pagamento da conta: consulta sem efeito, que prova que a credencial funciona. */
const methods = async () => { const list = await call('GET', '/v1/payment_methods'); if (!Array.isArray(list)) throw new D.AppError('payment_down'); return list; };
const apply = (p) => D.rpc('lks_apply_payment', { p_order: p.order, p_payment: p.id, p_status: p.status, p_amount: p.amount, p_refunded: p.refunded, p_method: p.method, p_detail: p.detail });

/** Devolve o valor inteiro. A chave fixa por pagamento impede devolver duas vezes. Quem confirma é a consulta depois. */
const refund = (payment) => call('POST', `/v1/payments/${encodeURIComponent(payment)}/refunds`, {}, `lks-devolucao-${payment}`, 'refund_refused');

/* ---------- Renovação automática no cartão: DESLIGADA ----------
   A LKS só aceita Pix. Ligar uma nova exige LKS_RENOVACAO_CARTAO=1, usada só nos testes; conferir e desligar continuam valendo.
   O cliente autoriza o cartão na página do Mercado Pago. email: o da conta dele no Mercado Pago, que o provedor confere. */
const renewals = () => D.env('LKS_RENOVACAO_CARTAO') === '1';
async function createSubscription(s, email) {
  if (!renewals()) throw new D.AppError('pix_only');
  await onlyTest();
  const home = D.env('LKS_PUBLIC_URL').replace(/\/$/, '');
  return page(await call('POST', '/preapproval', {
    reason: s.plan === 'dominio' ? 'LKS: domínio próprio, por ano' : 'LKS: hospedagem do site, por mês',
    external_reference: s.id, payer_email: email, status: 'pending', back_url: `${home}/?pagamento=renovacao&projeto=${s.project_id}#conta`,
    auto_recurring: { frequency: s.plan === 'dominio' ? 12 : 1, frequency_type: 'months', start_date: new Date(s.starts_at).toISOString(), transaction_amount: s.amount_cents / 100, currency_id: 'BRL' },
  }, s.id, 'renewal_refused'));
}
const RENEWAL = { pending: 'pendente', authorized: 'ativa', paused: 'pausada', cancelled: 'cancelada' };
const readSubscription = (r) => (r && r.id && RENEWAL[r.status] && D.isId(r.external_reference) ? { id: r.external_reference, provider: String(r.id), status: RENEWAL[r.status], next: r.next_payment_date || null } : null);
const getSubscription = async (id) => readSubscription(await call('GET', `/preapproval/${encodeURIComponent(id)}`));
const stopSubscription = async (id) => readSubscription(await call('PUT', `/preapproval/${encodeURIComponent(id)}`, { status: 'cancelled' }));
const readCharge = (c) => (c && c.id && c.payment && c.payment.id ? { id: String(c.id), subscription: String(c.preapproval_id), payment: String(c.payment.id), status: STATUS[c.payment.status] || '' } : null);
/** As cobranças mais novas de uma renovação que já viraram pagamento */
async function charges(id) {
  const data = await call('GET', `/authorized_payments/search?preapproval_id=${encodeURIComponent(id)}&limit=12`);
  return ((data && data.results) || []).map(readCharge).filter((c) => c && c.subscription === id);
}
const getCharge = async (id) => readCharge(await call('GET', `/authorized_payments/${encodeURIComponent(id)}`));
const applyRenewal = (s, charge, p) => D.rpc('lks_apply_renewal', { p_subscription: s, p_charge: charge, p_payment: p.id, p_status: p.status, p_amount: p.amount, p_refunded: p.refunded, p_method: p.method, p_detail: p.detail });

/** x-signature: ts=...,v1=... O manifesto omite o que não veio. ts pode chegar em segundos ou milissegundos. */
function validSignature({ signature, requestId, dataId, now = Date.now() }) {
  const parts = Object.fromEntries(String(signature || '').split(',').map((x) => x.split('=').map((v) => v.trim())).filter((x) => x.length === 2));
  if (!/^\d{9,14}$/.test(parts.ts || '') || !/^[0-9a-f]{64}$/i.test(parts.v1 || '')) return false;
  const time = Number(parts.ts) < 1e11 ? Number(parts.ts) * 1000 : Number(parts.ts);
  if (Math.abs(now - time) > 15 * 60 * 1000) return false;
  const manifest = `${dataId ? `id:${String(dataId).toLowerCase()};` : ''}${requestId ? `request-id:${requestId};` : ''}ts:${parts.ts};`;
  const sum = crypto.createHmac('sha256', D.env('MP_WEBHOOK_SECRET')).update(manifest).digest();
  return crypto.timingSafeEqual(sum, Buffer.from(parts.v1, 'hex'));
}
module.exports = { configured, onlyTest, methods, createPix, getPix, cancelPix, renewals, getPayment, findPayments, apply, refund, createSubscription, getSubscription, stopSubscription, charges, getCharge, applyRenewal, validSignature, readPayment };
