'use strict';
/** Plataforma inteira para os testes de navegador. Escreve uma linha JSON com os endereços e atende comandos dos testes. */
const http = require('http');
const { start } = require('./plataforma');
const { freePort } = require('./ambiente');
const mock = require('../mock-upstream');

(async () => {
  const ai = await freePort();
  await mock.start(ai);
  Object.assign(process.env, { ANTHROPIC_API_KEY: 'chave-de-teste', ANTHROPIC_API_URL: `http://localhost:${ai}/v1/messages`, PEXELS_API_KEY: 'x', PEXELS_API_URL: `http://localhost:${ai}/v1/search` });
  const L = await start();
  const control = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; }).on('end', async () => {
      try {
        const { cmd, arg } = JSON.parse(raw);
        const out = await ({ github: () => { Object.assign(L.github.state, arg); return L.github.state; }, sent: () => L.mail.state.sent, off: () => { if (arg) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = L.mail.TOKEN; }, fail: () => { L.mail.state.fail = arg; },
          sql: () => L.db.sql(arg), pay: () => L.pay(arg), queue: () => L.queue(), mails: () => L.db.mails, signUp: () => L.db.signUp(arg), signIn: () => L.db.signIn(arg),
          /* cadastra o celular de alguém da equipe e devolve a chave do aplicativo de códigos */
          panel: async () => (await L.panel(await L.db.signIn(arg))).secret,
          /* link de "Esqueci a senha": devolve o que o Supabase põe depois do # ao voltar para o site */
          recovery: async () => {
            const link = await (await fetch(`${L.db.url}/auth/v1/admin/generate_link`, { method: 'POST', headers: { apikey: L.db.service, authorization: `Bearer ${L.db.service}`, 'content-type': 'application/json' }, body: JSON.stringify({ type: 'recovery', email: arg }) })).json();
            return new URL((await fetch(link.action_link, { redirect: 'manual' })).headers.get('location')).hash;
          }, certificado: () => { L.cf.state.ready = true; },
          dns: () => { const d = L.db.one('select host, token from public.lks_domains'); L.point({ records: [{ name: `_lks-verificacao.${d.host}`, value: `lks=${d.token}` }, { name: d.host, value: `dominios.${L.DOMAIN}` }] }); }, fault: () => { L.fault.on = arg ? (q) => (q.method === 'PUT' && q.url.includes(arg) ? 503 : null) : null; }, 
          /* Conclui a renovação automática no provedor simulado e devolve o endereço de volta */
          authorizeLast: () => { const sub = [...L.mp.state.subs.values()].at(-1); L.mp.authorize(sub.id); L.db.sql('update public.lks_subscriptions set checked_at = null'); return sub.body.back_url; },
          /* Paga o último pedido no provedor simulado; com notify, envia o aviso assinado. Devolve o endereço de volta. */
          payLast: async ({ status = 'approved', notify = true } = {}) => {
            const body = L.mp.state.preferences.at(-1).body, pay = L.mp.pay(body.external_reference, body.items[0].unit_price, status);
            if (notify) await L.notify(pay);
            return body.back_urls.success;
          } }[cmd])(arg);
        res.end(JSON.stringify(out === undefined ? null : out));
      } catch (e) { res.statusCode = 500; res.end(JSON.stringify({ error: String(e.message) })); }
    });
  });
  control.listen(0, '127.0.0.1', () => console.log(JSON.stringify({ port: L.port, hosting: L.hosting, control: control.address().port, domain: L.DOMAIN })));
  process.stdin.on('end', async () => { await L.stop(); process.exit(0); }).resume(); /* fecha junto com o teste */
})().catch((e) => { console.error(e); process.exit(1); });
