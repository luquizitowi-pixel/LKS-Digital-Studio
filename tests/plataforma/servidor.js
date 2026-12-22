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
        const out = await ({ sql: () => L.db.sql(arg), pay: () => L.pay(arg), queue: () => L.queue(), signUp: () => L.db.signUp(arg), fault: () => { L.fault.on = arg ? (q) => (q.method === 'PUT' && q.url.includes(arg) ? 503 : null) : null; }, ...(L.commands || {}) }[cmd])(arg);
        res.end(JSON.stringify(out === undefined ? null : out));
      } catch (e) { res.statusCode = 500; res.end(JSON.stringify({ error: String(e.message) })); }
    });
  });
  control.listen(0, '127.0.0.1', () => console.log(JSON.stringify({ port: L.port, hosting: L.hosting, control: control.address().port, domain: L.DOMAIN })));
  process.stdin.on('end', async () => { await L.stop(); process.exit(0); }).resume(); /* fecha junto com o teste */
})().catch((e) => { console.error(e); process.exit(1); });
