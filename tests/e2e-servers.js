'use strict';
/**
 * Sobe o site local com provedores simulados para os testes de navegador.
 * E2E_OFFSET desloca as portas (3200, 4210, 4211) para rodar suítes em paralelo.
 */
const OFFSET = Number(process.env.E2E_OFFSET) || 0;
process.env.ANTHROPIC_API_KEY = 'chave-de-teste';
process.env.LKS_AI_CONTROL = 'memoria'; /* o controle no banco é testado em tests/plataforma/ia.test.js */
process.env.ANTHROPIC_API_URL = `http://localhost:${4210 + OFFSET}/v1/messages`;
process.env.PEXELS_API_KEY = 'chave-pexels';
process.env.PEXELS_API_URL = `http://localhost:${4210 + OFFSET}/v1/search`;
process.env.FORMSPREE_FORM_ID = 'abc123';
process.env.FORMSPREE_BASE_URL = `http://localhost:${4210 + OFFSET}/f`;
const mock = require('./mock-upstream');
const dev = require('../scripts/dev-server');
(async () => {
  const up = await mock.start(4210 + OFFSET);
  await dev.start(3200 + OFFSET);
  // controle do modo do provedor simulado via /__mode/<modo> (porta 4210 não usada pelo site)
  require('http').createServer((req, res) => { up.state.mode = req.url.split('/').pop(); res.end('ok'); }).listen(4211 + OFFSET);
  console.log('READY');
})();
