'use strict';
/** Provedor de IA e Formspree simulados — apenas para testes locais. */
const http = require('http');
function start(port = 4010) {
  const state = { chatCalls: [], formCalls: [], mode: 'ok' };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      if (req.url.startsWith('/v1/messages')) {
        state.chatCalls.push({ headers: req.headers, body });
        if (state.mode === 'fail') { res.statusCode = 500; return res.end('{"error":"x"}'); }
        if (state.mode === 'slow') return setTimeout(() => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ content: [{ type: 'text', text: 'Resposta lenta' }] })); }, 1500);
        if (state.mode === 'empty') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ content: [] })); }
        const last = body.messages[body.messages.length - 1].content;
        res.setHeader('content-type', 'application/json');
        return res.end(JSON.stringify({ content: [{ type: 'text', text: `Resposta simulada de ${body.system.match(/LKS \w+/)[0]} para: ${last}` }] }));
      }
      if (req.url.startsWith('/f/')) {
        state.formCalls.push({ url: req.url, body });
        if (state.mode === 'formfail') { res.statusCode = 500; return res.end('{}'); }
        res.setHeader('content-type', 'application/json'); return res.end('{"ok":true}');
      }
      res.statusCode = 404; res.end();
    });
  });
  return new Promise((r) => server.listen(port, () => r({ server, state })));
}
module.exports = { start };
