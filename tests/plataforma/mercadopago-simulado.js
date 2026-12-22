'use strict';
/**
 * Servidor SIMULADO do Mercado Pago, só para os testes automáticos: segue o formato documentado da API, mas não é o provedor.
 * Não substitui o teste com as credenciais de teste reais, descrito em docs/plataforma/PAGAMENTOS.md.
 */
const crypto = require('crypto');
const http = require('http');
const SECRET = 'assinatura-de-teste', TOKEN = 'APP_USR-token-de-teste';

async function start() {
  const state = { preferences: [], payments: new Map(), down: false, calls: [] };
  let next = 9000000001;
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; }).on('end', () => {
      const url = new URL(req.url, 'http://x'), send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
      state.calls.push(`${req.method} ${url.pathname}`);
      if (url.pathname.startsWith('/pagar/')) { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<title>Checkout simulado</title><h1>Checkout simulado</h1>'); }
      if (state.down) return send(500, {});
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, {});
      if (req.method === 'POST' && url.pathname === '/checkout/preferences') {
        const same = state.preferences.find((p) => p.key === req.headers['x-idempotency-key']);
        const pref = same || { id: `pref-${state.preferences.length + 1}`, key: req.headers['x-idempotency-key'], body: JSON.parse(raw) };
        if (!same) state.preferences.push(pref);
        return send(201, { id: pref.id, init_point: `http://localhost:${server.address().port}/pagar/${pref.id}` });
      }
      if (url.pathname === '/v1/payment_methods') return send(200, [{ id: 'pix', payment_type_id: 'bank_transfer', status: state.pix === false ? 'deactive' : 'active' }, { id: 'visa', payment_type_id: 'credit_card', status: 'active' }]);
      if (url.pathname === '/v1/payments/search') return send(200, { results: [...state.payments.values()].filter((p) => p.external_reference === url.searchParams.get('external_reference')) });
      const one = /^\/v1\/payments\/(\d+)$/.exec(url.pathname);
      return one && state.payments.has(one[1]) ? send(200, state.payments.get(one[1])) : send(404, {});
    });
  });
  await new Promise((r) => { server.listen(0, r); });
  return {
    state, url: `http://localhost:${server.address().port}`, SECRET, TOKEN,
    pay(order, amount, status = 'approved', extra = {}) {
      const id = String(next++);
      state.payments.set(id, { id: Number(id), status, status_detail: 'accredited', external_reference: order, transaction_amount: amount, transaction_amount_refunded: 0, currency_id: 'BRL', payment_type_id: 'bank_transfer', payer: { email: 'segredo@pessoa.dev' }, ...extra });
      return id;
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
