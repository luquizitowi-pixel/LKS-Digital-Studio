/** Só dos testes: o código de produção (nuvem/entrada.mjs) com variáveis que podem mudar no meio do caminho. Nunca é publicado. */
import app from '../../nuvem/entrada.mjs';
import S from '../../api/_lib/security.js';
const realProxy = S.proxy;
let known = [];
export default {
  async fetch(request, env, ctx) {
    const headers = new Headers(request.headers), sent = headers.get('x-teste-env');
    if (sent) {
      const vars = JSON.parse(Buffer.from(sent, 'base64').toString());
      for (const k of known) if (!(k in vars)) delete process.env[k];
      Object.assign(process.env, vars); known = Object.keys(vars);
      /* As suítes sem banco usam o controle na memória, que a produção recusa. A recusa é conferida em nuvem.test.js. */
      S.proxy = vars.LKS_AI_CONTROL === 'memoria' && headers.get('x-teste-memoria') ? () => 'nenhum' : realProxy;
    }
    if (headers.get('x-teste-zerar')) S.resetRateLimits();
    for (const k of ['x-teste-env', 'x-teste-memoria', 'x-teste-zerar']) headers.delete(k);
    return app.fetch(new Request(request, { headers }), env, ctx);
  },
  scheduled: (event, env, ctx) => app.scheduled(event, env, ctx),
};
