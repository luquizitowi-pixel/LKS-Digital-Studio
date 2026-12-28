'use strict';
/**
 * Servidor SIMULADO do Mercado Pago, só para os testes automáticos: segue o formato documentado da API, mas não é o provedor.
 * Não substitui o teste com as credenciais de teste reais, descrito em docs/plataforma/PAGAMENTOS.md.
 */
const crypto = require('crypto');
const http = require('http');
const SECRET = 'assinatura-de-teste', TOKEN = 'APP_USR-token-de-teste';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; /* imagem de 1 ponto: não é um QR Code de verdade */

async function start() {
  const state = { made: [], payments: new Map(), subs: new Map(), charges: new Map(), refunds: new Map(), down: false, refuseRefund: false, calls: [] };
  let next = 9000000001;
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; }).on('end', () => {
      const url = new URL(req.url, 'http://x'), send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
      state.calls.push(`${req.method} ${url.pathname}`);
      if (url.pathname.startsWith('/pagar/')) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<title>Checkout simulado</title><h1>Checkout simulado</h1>'); }
      if (state.down) return send(500, {});
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, {});
      /* Cobrança Pix. O código segue o padrão BR Code, mas não é pagável: a chave é inventada. */
      if (req.method === 'POST' && url.pathname === '/v1/payments') {
        const key = req.headers['x-idempotency-key'], body = JSON.parse(raw), same = state.made.find((p) => p.key === key), life = Date.parse(body.date_of_expiration) - Date.now();
        if (!key || body.payment_method_id !== 'pix' || !(body.transaction_amount > 0) || !/@/.test((body.payer || {}).email || '') || !(life > 18e5 && life < 2592e6) || state.refusePix) return send(400, { message: 'bad_request' });
        if (same) return send(200, state.payments.get(same.payment));
        const id = String(next++);
        state.payments.set(id, { id: Number(id), status: 'pending', status_detail: 'pending_waiting_transfer', external_reference: body.external_reference, transaction_amount: body.transaction_amount, transaction_amount_refunded: 0, currency_id: 'BRL', payment_type_id: 'bank_transfer', payment_method_id: 'pix', date_of_expiration: body.date_of_expiration, payer: { email: 'segredo@pessoa.dev' },
          point_of_interaction: { transaction_data: { qr_code: require('../../api/_lib/pix').code({ key: '00000000-0000-4000-8000-000000000000', name: 'PIX SIMULADO', city: 'TESTE', cents: Math.round(body.transaction_amount * 100), id: `SIMULADO${id}` }), qr_code_base64: PNG, ticket_url: 'https://www.mercadopago.com.br/payments/x/ticket' } } });
        state.made.push({ key, body, payment: id });
        return send(201, state.payments.get(id));
      }
      if (url.pathname === '/v1/payment_methods') return send(200, [{ id: 'pix', payment_type_id: 'bank_transfer', status: state.pix === false ? 'deactive' : 'active' }, { id: 'visa', payment_type_id: 'credit_card', status: 'active' }]);
      if (url.pathname === '/v1/payments/search') return send(200, { results: [...state.payments.values()].filter((p) => p.external_reference === url.searchParams.get('external_reference')) });
      /* Renovação automática: criar, ler, cancelar e as cobranças dela */
      if (req.method === 'POST' && url.pathname === '/preapproval') {
        const body = JSON.parse(raw), a = body.auto_recurring || {};
        if (/recusado/.test(body.payer_email) || !body.payer_email || body.reason.length > 60 || !(Date.parse(a.start_date) > Date.now()) || !(a.transaction_amount > 0)) return send(400, { message: 'Payer and collector must be real or test users' });
        const made = { id: `pre${state.subs.size + 1}abc`, external_reference: body.external_reference, status: 'pending', next_payment_date: null, body };
        state.subs.set(made.id, made);
        return send(201, { ...made, init_point: `http://localhost:${server.address().port}/pagar/${made.id}` });
      }
      const sub = /^\/preapproval\/(\w+)$/.exec(url.pathname);
      if (sub) {
        const s = state.subs.get(sub[1]);
        if (!s) return send(404, {});
        if (req.method === 'PUT') { if (s.status === 'cancelled') return send(400, { message: 'cancelled' }); Object.assign(s, JSON.parse(raw)); }
        return send(200, s);
      }
      const chargeOf = (c) => { const p = state.payments.get(c.payment); return { ...c, payment: { id: p.id, status: p.status, status_detail: p.status_detail } }; };
      if (url.pathname === '/authorized_payments/search') return send(200, { results: [...state.charges.values()].filter((c) => c.preapproval_id === url.searchParams.get('preapproval_id')).map(chargeOf) });
      const charge = /^\/authorized_payments\/(\d+)$/.exec(url.pathname);
      if (charge) return state.charges.has(charge[1]) ? send(200, chargeOf(state.charges.get(charge[1]))) : send(404, {});
      const back = /^\/v1\/payments\/(\d+)\/refunds$/.exec(url.pathname);
      if (back && req.method === 'POST') {
        const p = state.payments.get(back[1]), key = req.headers['x-idempotency-key'];
        if (!p || !key) return send(400, {});
        if (state.refuseRefund) return send(400, { message: 'Insufficient amount to refund' });
        if (!state.refunds.has(key)) { if (p.status !== 'approved') return send(400, {}); state.refunds.set(key, back[1]); if (!state.slowRefund) Object.assign(p, { status: 'refunded', transaction_amount_refunded: p.transaction_amount }); }
        return send(201, { id: 1, payment_id: p.id, status: state.slowRefund ? 'in_process' : 'approved' });
      }
      const one = /^\/v1\/payments\/(\d+)$/.exec(url.pathname);
      if (one && req.method === 'PUT') {
        const p = state.payments.get(one[1]);
        if (!p) return send(404, {});
        if (p.status !== 'pending' || JSON.parse(raw).status !== 'cancelled') return send(400, { message: 'invalid status' });
        return send(200, Object.assign(p, { status: 'cancelled', status_detail: 'by_collector' }));
      }
      return one && state.payments.has(one[1]) ? send(200, state.payments.get(one[1])) : send(404, {});
    });
  });
  await new Promise((r) => { server.listen(0, r); });
  return {
    state, url: `http://localhost:${server.address().port}`, SECRET, TOKEN,
    /* Quem paga conclui o Pix que está aberto para o pedido. Sem Pix aberto, ou já pago, é um pagamento a mais. */
    pay(order, amount, status = 'approved', extra = {}) {
      const open = order && [...state.payments.values()].find((p) => p.external_reference === order && p.status === 'pending' && p.point_of_interaction);
      if (open) { Object.assign(open, { status, status_detail: 'accredited', transaction_amount: amount }, extra); return String(open.id); }
      const id = String(next++);
      state.payments.set(id, { id: Number(id), status, status_detail: 'accredited', external_reference: order, transaction_amount: amount, transaction_amount_refunded: 0, currency_id: 'BRL', payment_type_id: 'bank_transfer', payer: { email: 'segredo@pessoa.dev' }, ...extra });
      return id;
    },
    /* O cliente concluiu na página do provedor */
    authorize(id) { const s = state.subs.get(id); Object.assign(s, { status: 'authorized', next_payment_date: s.body.auto_recurring.start_date }); },
    /* O provedor cobrou o cartão. O pagamento não traz a referência da LKS, que é o caso mais difícil. */
    charge(sub, status = 'approved') {
      const s = state.subs.get(sub), id = String(next++), payment = this.pay(undefined, s.body.auto_recurring.transaction_amount, status, { payment_type_id: 'credit_card' });
      state.charges.set(id, { id: Number(id), preapproval_id: sub, status: status === 'approved' ? 'processed' : 'recycling', payment });
      return { id, payment };
    },
    set(id, extra) { Object.assign(state.payments.get(id), extra); },
    headers(id, { secret = SECRET, ts = Date.now(), request = 'req-1' } = {}) {
      const v1 = crypto.createHmac('sha256', secret).update(`id:${id};request-id:${request};ts:${ts};`).digest('hex');
      return { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': request };
    },
    stop: () => { server.closeAllConnections(); server.close(); },
  };
}
module.exports = { start };
