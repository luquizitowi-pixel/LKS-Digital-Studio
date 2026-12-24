'use strict';
/**
 * Roda todas as suítes e mostra o resultado de cada uma: node tests/tudo.js [nome ...]
 * Precisa de Linux x86_64 com PostgreSQL, Python com Playwright (LKS_PYTHON) e de `bash scripts/baixar-servicos-teste.sh`.
 */
const { spawn } = require('child_process');
const path = require('path');
const ROOT = path.join(__dirname, '..'), PY = process.env.LKS_PYTHON || 'python3';

/* LKS_MOTOR=cloudflare: as mesmas suítes, com a API no motor da Cloudflare (nuvem.js). */
const MOTOR = process.env.LKS_MOTOR === 'cloudflare' ? { NODE_OPTIONS: `-r ${path.join(ROOT, 'tests/plataforma/nuvem.js')}` } : {};

/* [nome, comando, servidores próprios, sozinha: não divide a máquina com ninguém] */
const SUITES = [
  ['api', 'node tests/api.test.js'], ['auth', 'node tests/plano-02-auth.test.js'], ['ensaio_ia', 'node scripts/testar-ia.js --ensaio'], ['design', 'node tests/design.test.js'], ['deploy', 'node tests/deploy.test.js'], ['estrutura', 'bash scripts/testar.sh .'],
  ...['banco', 'ia', 'projetos', 'publicacao', 'pagamentos', 'modelos', 'comercial', 'dominios', 'equipe', 'seguranca', 'painel', 'backup', 'conta', 'loja'].map((n) => [n, `node tests/plataforma/${n}.test.js`]),
  ['nuvem', 'node tests/plataforma/nuvem.test.js', 0, true], /* sozinha: confere a pasta nuvem/publico, que cada suíte no motor da Cloudflare refaz ao ligar */
  ['conectar', 'node tests/plataforma/conectar.test.js', 0, true], /* sozinha: usa a mesma pasta nuvem/publico */
  ['hospedagem', 'node tests/plataforma/hospedagem.test.mjs'], ['montar', `${PY} tests/plataforma/montar.test.py`],
  ['construtor', `${PY} tests/e2e_construtor.py`, 100], ['estudio', `${PY} tests/e2e_estudio.py`, 200], ['e2e', `${PY} tests/e2e.py`, 300],
  ...['conta_tela', 'minha_conta_tela', 'email_tela', 'projetos_tela', 'admin_tela', 'publicar_tela', 'comercial_tela', 'modelos_tela', 'loja_tela', 'avancado_tela', 'jornada'].map((n) => [n, `${PY} tests/plataforma/${n}.py`]),
  ['movimento', `${PY} tests/movimento_tela.py`, 500],
  ['equipe_tela', `${PY} tests/equipe_tela.py`, 600],
  ['criar_tela', `${PY} tests/criar_tela.py`, 800],
  ['aparencia', `${PY} tests/aparencia_tela.py`, 700],
  ['botoes', `${PY} tests/botoes.py`, 400, true],
].filter(([, cmd]) => require('fs').existsSync(path.join(ROOT, cmd.split(' ')[1])));

const run = ([name, cmd, offset]) => new Promise((resolve) => {
  const env = { ...process.env, ...MOTOR, ...(offset ? { E2E_OFFSET: String(offset) } : {}) }, from = Date.now();
  let servers, out = '';
  const go = () => {
    const [bin, ...args] = cmd.split(' '), p = spawn(bin, args, { cwd: ROOT, env });
    const timer = setTimeout(() => { out += '\nPASSOU DO TEMPO'; p.kill('SIGKILL'); }, 540000);
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => { clearTimeout(timer); if (servers) servers.kill(); resolve({ name, code, out, seconds: Math.round((Date.now() - from) / 1000) }); });
  };
  if (!offset) return go();
  servers = spawn('node', ['tests/e2e-servers.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'ignore'] });
  let up = false;
  servers.on('exit', () => { if (!up) { up = true; out += '\nErro: os servidores de teste não ligaram'; go(); } });
  servers.stdout.on('data', (d) => { if (!up && String(d).includes('READY')) { up = true; go(); } });
});

(async () => {
  const only = process.argv.slice(2), todo = SUITES.filter((s) => !only.length || only.includes(s[0])), results = [];
  const show = (r) => {
    results.push(r);
    const [, pass = '', fail = ''] = /(\d+) passaram, (\d+) falharam/.exec(r.out) || [];
    console.log(`${r.code ? 'FALHOU' : 'ok    '} ${r.name.padEnd(14)} ${pass ? `${pass} passaram, ${fail} falharam` : ''} (${r.seconds}s)`);
    if (r.code) console.log(r.out.split('\n').filter((l) => /FALHA|Error|erro|TEMPO/i.test(l)).slice(0, 25).map((l) => `        ${l.slice(0, 300)}`).join('\n'));
  };
  const queue = todo.filter((s) => !s[3]);
  await Promise.all(Array.from({ length: Number(process.env.JUNTAS) || 3 }, async () => { while (queue.length) show(await run(queue.shift())); }));
  for (const s of todo.filter((x) => x[3])) show(await run(s));
  const count = (n) => results.reduce((sum, r) => sum + Number((/(\d+) passaram, (\d+) falharam/.exec(r.out) || [])[n] || 0), 0);
  console.log(`\n${results.length} suítes: ${results.filter((r) => !r.code).length} aprovadas, ${results.filter((r) => r.code).length} reprovadas. Testes contados: ${count(1)} passaram, ${count(2)} falharam.`);
  process.exit(results.some((r) => r.code) ? 1 : 0);
})();
