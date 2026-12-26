'use strict';
process.env.LKS_CHAT_ANTIGO = 'sim'; /* a rota antiga serve aqui para medir os limites da IA; em produção fica fechada */
/**
 * A LKS na Cloudflare, com o código e a configuração que iriam para o ar (nuvem/), no motor da Cloudflare instalado neste computador.
 * Nada é publicado e nenhuma conta da Cloudflare é usada. As demais suítes também rodam nesse motor: LKS_MOTOR=cloudflare node tests/tudo.js
 */
const assert = require('assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { start, project } = require('./plataforma');
const { runner, sleep, freePort } = require('./ambiente');
const ROOT = path.join(__dirname, '../..'), WRANGLER = path.join(ROOT, 'hospedagem/node_modules/.bin/wrangler'), CLOUD = path.join(ROOT, 'nuvem');
const quiet = { ...process.env, NODE_OPTIONS: '', WRANGLER_SEND_METRICS: 'false', NO_PROXY: '*', HTTP_PROXY: '', HTTPS_PROXY: '', http_proxy: '', https_proxy: '' };
const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')), global = vercel.headers.find((h) => h.source === '/(.*)').headers;
const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name))]));

(async () => {
  const { t, end } = runner(), out = fs.mkdtempSync(path.join(os.tmpdir(), 'lks-pacote-')), stops = [() => fs.rmSync(out, { recursive: true, force: true })];
  const error = console.error; console.error = (...a) => { if (process.env.VERBOSE) error(...a); };
  try {
    console.log('\nO que iria para o ar');
    const report = execFileSync(WRANGLER, ['deploy', '--dry-run', '--outdir', out], { cwd: CLOUD, env: quiet, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const code = fs.readFileSync(path.join(out, 'entrada.js'), 'utf8');
    await t('o pacote tem só o código, os estilos e as letras', async () => {
      assert.deepEqual(walk(out).filter((f) => !/^(entrada\.js(\.map)?|README\.md|css\/(styles|site)\.css|assets\/fonts\/.+\.(woff2?|otf))$/.test(f)), []);
      assert(!/x-teste-|x-prova-/.test(code), 'atalho de teste no código de produção');
      const kb = Number(/gzip: ([\d.]+) KiB/.exec(report)[1]); assert(kb > 100 && kb < 3000, `${kb} KB`); /* bem longe do teto da Cloudflare; crescer de repente é sinal de arquivo a mais */
    });
    await t('as páginas são as mesmas que iriam para a Vercel, sem arquivo interno', async () => {
      const git = (...a) => execFileSync('git', ['ls-files', '-z', ...a], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
      const hidden = new Set(git('-ci', '--exclude-from=.vercelignore')), expected = git().filter((f) => !hidden.has(f) && fs.existsSync(path.join(ROOT, f)) && !/^(api\/|vercel\.json|package)/.test(f));
      assert.deepEqual(walk(path.join(CLOUD, 'publico')).filter((f) => f !== '_headers').sort(), expected.sort());
    });
    await t('proteção do vercel.json sem tradução interrompe em vez de sumir', async () => {
      const { patterns } = require('../../scripts/preparar-cloudflare');
      assert.deepEqual(patterns('/(css|js)/(.*)'), ['/css/*', '/js/*']); assert.deepEqual(patterns('/(.*)'), ['/*']); assert.throws(() => patterns('/:id(\\d+)'));
    });

    const L = await start(); stops.push(() => L.stop());
    const ai = { calls: 0, wait: 0 }, provider = http.createServer((req, res) => { req.resume().on('end', async () => { ai.calls++; await sleep(ai.wait); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ content: [{ type: 'text', text: 'Olá' }], stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 200 } })); }); });
    await new Promise((r) => { provider.listen(0, '127.0.0.1', r); }); stops.push(() => { provider.closeAllConnections(); provider.close(); });
    const port = await freePort(), names = Object.keys(process.env).filter((k) => /^(LKS_(?!MOTOR|TESTE|PYTHON|PG17)|SUPABASE_|MP_|RESEND_)/.test(k));
    const vars = { ...Object.fromEntries(names.map((k) => [k, process.env[k]])), ANTHROPIC_API_KEY: 'chave-de-teste', ANTHROPIC_API_URL: `http://127.0.0.1:${provider.address().port}/v1/messages`, LKS_AI_LOG: '0', LKS_PROXY: 'vercel' }; /* errado de propósito */
    /* O motor não resolve nomes *.localhost: esta porta leva cada site ao endereço dele na hospedagem. */
    const sites = http.createServer((req, res) => { const [, host, ...rest] = req.url.split('/'); http.get({ host: '127.0.0.1', port: L.hosting, path: `/${rest.join('/')}`, agent: false, headers: { Host: `${host}:${L.hosting}` } }, (up) => { res.writeHead(up.statusCode, up.headers); up.pipe(res); }).on('error', () => res.destroy()); });
    await new Promise((r) => { sites.listen(0, '127.0.0.1', r); }); stops.push(() => { sites.closeAllConnections(); sites.close(); });
    vars.LKS_SITES_URL = `http://localhost:${sites.address().port}/{host}`;
    let log = '';
    const dev = spawn(WRANGLER, ['dev', '--port', String(port), '--ip', '127.0.0.1', '--local-upstream', `localhost:${port}`, '--upstream-protocol', 'http', '--persist-to', path.join(out, 'estado'), '--show-interactive-dev-session=false', ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { cwd: CLOUD, env: quiet, detached: true });
    dev.stdout.on('data', (d) => { log += d; }); dev.stderr.on('data', (d) => { log += d; });
    stops.push(() => { try { process.kill(-dev.pid, 'SIGKILL'); } catch (_) { /* já parou */ } });
    const B = `http://localhost:${port}`;
    for (let i = 0; i < 120 && !(await fetch(`${B}/robots.txt`).then((r) => r.ok, () => false)); i++) await sleep(250);
    const get = (p, o) => fetch(B + p, { redirect: 'manual', ...o });
    const post = (p, body, headers = {}, o = {}) => fetch(`${B}/api/${p}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body), ...o });
    const api = async (who, route, body) => { const r = await post(route, body, { authorization: `Bearer ${who.token}` }); return { status: r.status, json: await r.json() }; };

    console.log('\nPáginas');
    await t('site, painel e arquivos abrem com as mesmas proteções da Vercel', async () => {
      for (const [p, type] of [['/', 'text/html'], ['/admin', 'text/html'], ['/css/styles.css', 'text/css'], ['/js/auth-client.js', 'javascript']]) {
        const r = await get(p); assert.equal(r.status, 200, p); assert(r.headers.get('content-type').includes(type), p);
        for (const h of global) assert.equal(r.headers.get(h.key), h.value, `${p}: ${h.key}`);
      }
      assert.equal((await get('/admin')).headers.get('x-robots-tag'), 'noindex, nofollow');
      assert.equal((await get('/css/styles.css')).headers.get('cache-control'), 'public, max-age=3600, must-revalidate');
      const go = await get('/admin.html'); assert([301, 307, 308].includes(go.status)); assert(go.headers.get('location').endsWith('/admin'));
      assert.equal(await (await get('/')).text(), fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'));
    });
    await t('endereço que não existe mostra a página 404 da LKS; código e segredos não abrem', async () => {
      const page = fs.readFileSync(path.join(ROOT, '404.html'), 'utf8');
      for (const p of ['/nada', '/vercel.json', '/package.json', '/.env', '/_headers', '/nuvem/entrada.mjs', '/supabase/migrations/007_controle_ia.sql', '/%2e%2e/package.json']) { const r = await get(p); assert.equal(r.status, 404, p); assert.equal(await r.text(), page, p); assert(r.headers.get('content-security-policy'), p); }
    });

    console.log('\nFunções');
    await t('rota desconhecida, método errado, JSON inválido e envio grande', async () => {
      for (const p of ['/api/nada', '/api/_lib/security', '/api/chat.js', '/api/constructor', '/api/__proto__']) { const r = await get(p); assert.equal(r.status, 404, p); assert.equal((await r.json()).error.code, 'not_found'); }
      const wrong = await get('/api/chat'); assert.equal(wrong.status, 405); for (const h of global) assert.equal(wrong.headers.get(h.key), h.value, h.key); assert.equal(wrong.headers.get('cache-control'), 'no-store');
      assert.equal((await post('chat', '{quebrado')).status, 400);
      const big = 'a'.repeat(4.7e6); assert.equal((await post('projetos', big)).status, 413);
      const drip = new ReadableStream({ async pull(c) { c.enqueue(Buffer.alloc(5e5, 97)); if ((this.n = (this.n || 0) + 1) > 12) c.close(); } });
      assert.equal(await post('projetos', '', {}, { body: drip, duplex: 'half' }).then((r) => r.status, () => 413), 413, 'sem dizer o tamanho');
    });
    const oi = { assistant: 'web', messages: [{ role: 'user', content: 'Oi' }] };
    const ana = await L.db.signUp('ana@teste.dev');
    await t('o trabalho é entregue ao Worker para terminar mesmo se a pessoa sair', async () => {
      /* O motor local nunca cancela um pedido, então aqui se confere só a entrega. O cancelamento de verdade só existe na Cloudflare. */
      fs.copyFileSync(path.join(out, 'entrada.js'), path.join(out, 'entrada.mjs')); const was = process.env.LKS_PROXY, app = (await import(path.join(out, 'entrada.mjs'))).default, kept = [];
      const r = await app.fetch(new Request('http://lks.teste/api/chat', { method: 'GET' }), {}, { waitUntil: (p) => kept.push(p) }); if (was === undefined) delete process.env.LKS_PROXY; else process.env.LKS_PROXY = was;
      assert.equal(r.status, 405); assert.equal(kept.length, 1); await kept[0];
    });
    await t('quem fecha a página no meio não deixa a conta da IA aberta', async () => {
      ai.wait = 2500; const before = ai.calls, stop = new AbortController(), asked = post('chat', oi, { authorization: `Bearer ${ana.token}` }, { signal: stop.signal }).then((r) => r.status, () => 'fechou');
      for (let i = 0; i < 40 && ai.calls === before; i++) await sleep(100);
      assert.equal(ai.calls, before + 1, 'a IA foi chamada'); stop.abort(); assert.equal(await asked, 'fechou');
      await sleep(4500); ai.wait = 0;
      const row = L.db.one('select status, measured, usd < reserved_usd as real from public.lks_ai_calls order by created_at desc limit 1'); assert.deepEqual(row, { status: 'concluida', measured: true, real: true });
    });
    await t('IA: controle no banco, e cabeçalho forjado não vira outro visitante', async () => {
      const first = await post('chat', oi); assert.equal(first.status, 200, await first.clone().text()); assert.match(first.headers.get('set-cookie'), /^lks_visita=.+HttpOnly; Secure; SameSite=Strict/);
      const seen = [];
      for (let i = 0; i < 12; i++) seen.push((await post('chat', oi, { 'x-vercel-forwarded-for': `10.0.0.${i}`, 'x-real-ip': `10.1.0.${i}`, 'x-forwarded-for': `10.2.0.${i}` })).status);
      assert(seen.includes(429), seen.join()); assert.equal(L.db.sql('select count(distinct ip) from public.lks_ai_ops'), '1');
      const S = require('../../api/_lib/security'), key = process.env.ANTHROPIC_API_KEY; process.env.ANTHROPIC_API_KEY = 'chave-de-teste'; const unknown = S.sign('ip', 'desconhecido').slice(0, 32); if (key === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = key;
      assert.notEqual(L.db.sql('select distinct ip from public.lks_ai_ops'), unknown, 'usou o endereço que a borda informou');
      L.db.sql('truncate public.lks_ai_ops, public.lks_ai_calls, public.lks_ai_totals, public.lks_ai_blocks, public.lks_ai_bans');
    });
    let id;
    await t('do projeto ao site no ar: salvar, publicar, abrir', async () => {
      const saved = await api(ana, 'projetos', { acao: 'salvar', project: project() }); assert.equal(saved.status, 200, JSON.stringify(saved.json)); id = saved.json.id; L.pay(id);
      assert.equal((await api(ana, 'publicacao', { acao: 'endereco', id, nome: 'padaria-sol' })).status, 200);
      assert.equal((await api(ana, 'publicacao', { acao: 'publicar', id, numero: 1 })).status, 200);
      const now = await api(ana, 'publicacao', { acao: 'andamento', id }); assert.equal(now.json.site.status, 'publicado', JSON.stringify(now.json));
      const site = await L.visit(L.host('padaria-sol')); assert.equal(site.status, 200); assert.match(site.text, /Pão fresco em Bauru/);
    });
    await t('o relógio do próprio Worker anda com a fila, sem ninguém na tela', async () => {
      const p = project(); p.sections[0].heading = 'Mudou sozinho'; const s = await api(ana, 'projetos', { acao: 'salvar', project: p, id, base: 1 }); assert.equal(s.status, 200, JSON.stringify(s.json));
      const asked = await api(ana, 'publicacao', { acao: 'publicar', id, numero: 2 }); assert.equal(asked.status, 200, JSON.stringify(asked.json));
      L.db.sql("delete from public.lks_rate where key='fila-viva'");
      assert.equal((await get('/cdn-cgi/handler/scheduled?cron=*+*+*+*+*')).status, 200); await sleep(5200);
      assert.equal(L.db.sql("select count(*) from public.lks_rate where key='fila-viva'"), '1'); assert.match((await L.visit(L.host('padaria-sol'))).text, /Mudou sozinho/);
      assert.equal((await post('processar', {})).status, 401, 'de fora, só com o segredo');
    });
    await t('nenhuma chave aparece nos registros', async () => { for (const k of ['SUPABASE_SERVICE_ROLE_KEY', 'LKS_HOSTING_TOKEN', 'LKS_CRON_SECRET', 'MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'RESEND_API_KEY']) { assert(process.env[k]); assert(!log.replace(/^.*env\..*$/gm, '').includes(process.env[k]), k); } });
    if (process.env.VERBOSE) console.log(log);

    console.log('\nVisita a endereços e DNS na Cloudflare');
    await t('nome que aponta para dentro da rede é recusado; DNS com defeito não vira "não existe"', async () => {
      const file = require.resolve('../../api/_lib/rede'), was = [Object.getOwnPropertyDescriptor(globalThis, 'navigator'), globalThis.fetch, process.env.LKS_SITES_RESOLVE]; delete process.env.LKS_SITES_RESOLVE;
      const dns = { 'bom.com A': ['93.184.216.34'], 'mau.com A': ['93.184.216.34', '10.0.0.5'], 'seis.com AAAA': ['fd00::1'] }, seen = [];
      Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Cloudflare-Workers' }, configurable: true });
      globalThis.fetch = async (u) => {
        const url = new URL(u); if (url.hostname !== 'cloudflare-dns.com') { seen.push(url.hostname); return new Response('oi', { status: url.hostname === 'bom.com' ? 200 : 500, headers: { 'x-lks': 'sites' } }); }
        const name = url.searchParams.get('name'), type = url.searchParams.get('type'), a = dns[`${name} ${type}`], n = { A: 1, AAAA: 28, TXT: 16, NS: 2 }[type];
        if (name === 'defeito.com') return Response.json({ Status: 2 }); if (name === 'texto.com') return Response.json({ Status: 0, Answer: [{ type: 5, data: 'outro.com.' }, { type: 16, data: '"lks=ab" "c\\"d"' }] });
        return Response.json(name === 'nada.com' ? { Status: 3 } : { Status: 0, Answer: (a || []).map((data) => ({ type: n, data })) });
      };
      try {
        const R = require(file); assert(R.workers()); const go = async (u) => (await R.visit(u)).error;
        assert.equal((await R.visit('https://bom.com/')).status, 200); assert.equal(await go('https://mau.com/'), 'EPRIVATE'); assert.equal(await go('https://seis.com/'), 'EPRIVATE'); assert.equal(await go('https://nada.com/'), 'ENOTFOUND'); assert.equal(await go('https://defeito.com/'), 'ESERVFAIL');
        for (const u of ['http://127.0.0.1/', 'http://[::1]/', 'http://169.254.169.254/', 'http://2130706433/']) assert.equal(await go(u), 'EPRIVATE', u);
        assert.deepEqual(seen, ['bom.com']); assert.deepEqual(await R.resolver().resolveTxt('texto.com'), [['lks=ab', 'c"d']]); assert.deepEqual(await R.resolver().resolveNs('nada.com'), []); await assert.rejects(R.resolver().resolveNs('defeito.com'), { code: 'ESERVFAIL' });
      } finally { if (was[0]) Object.defineProperty(globalThis, 'navigator', was[0]); else delete globalThis.navigator; [, globalThis.fetch] = was; process.env.LKS_SITES_RESOLVE = was[2]; }
    });
  } finally { for (const s of stops.reverse()) await s(); }
  end();
})().catch((e) => { console.log(e); process.exit(1); });
