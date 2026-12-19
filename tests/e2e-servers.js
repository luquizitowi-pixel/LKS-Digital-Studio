'use strict';
/** Sobe o site local (3200) com provedores simulados (4210) para os testes de navegador. */
process.env.ANTHROPIC_API_KEY = 'chave-de-teste';
process.env.ANTHROPIC_API_URL = 'http://localhost:4210/v1/messages';
process.env.FORMSPREE_FORM_ID = 'abc123';
process.env.FORMSPREE_BASE_URL = 'http://localhost:4210/f';
const mock = require('./mock-upstream');
const dev = require('../scripts/dev-server');
(async () => {
  const up = await mock.start(4210);
  await dev.start(3200);
  // controle do modo do provedor simulado via /__mode/<modo> (porta 4210 não usada pelo site)
  require('http').createServer((req, res) => { up.state.mode = req.url.split('/').pop(); res.end('ok'); }).listen(4211);
  console.log('READY');
})();
