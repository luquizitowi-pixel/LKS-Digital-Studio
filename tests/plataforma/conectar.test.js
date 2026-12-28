'use strict';
/**
 * Conector do domínio contra uma Cloudflare SIMULADA. A ferramenta oficial monta os pacotes de verdade, sem publicar (--dry-run).
 * Nenhuma conta real é usada: isto prova a ordem e as proteções, não a conexão real.
 */
const assert = require('assert/strict');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const { runner } = require('./ambiente');
const { isPublicKey } = require('../../scripts/preparar-cloudflare');
const { configs, phase } = require('../../scripts/conectar-dominio');
const ROOT = path.join(__dirname, '../..'), D = 'lksdigital.com.br', TOKEN = 'token-simulado-que-nao-pode-aparecer', OWN = { loginUrl: 'https://bancodeteste.supabase.co', loginChavePublica: 'sb_publishable_so_do_teste' };
const text = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8'), SOURCE = ['index.html', 'admin.html', '404.html', 'robots.txt', 'sitemap.xml', 'js/auth-config.js', 'vercel.json'], BEFORE = SOURCE.map(text);

function cloud() {
  const s = { registered: false, zone: null, dns: [], rules: null, banks: [], secrets: {}, accounts: 1, writes: [] };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; }).on('end', () => {
      const url = new URL(req.url, 'http://x'), p = url.pathname, m = req.method, body = raw ? JSON.parse(raw) : null;
      const send = (status, result, code) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify({ success: status < 400, errors: code ? [{ code, message: 'x' }] : [], result })); };
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(403, null, 9109);
      if (m !== 'GET') s.writes.push([m, p, body]);
      if (p === '/accounts') return send(200, Array.from({ length: s.accounts }, (_, i) => ({ id: `conta${i}` })));
      if (p === '/zones' && m === 'GET') return send(200, s.zone && url.searchParams.get('name') === s.zone.name ? [s.zone] : []);
      if (p === '/zones') { if (!s.registered) return send(400, null, 1049); s.zone = { id: 'zona1', name: body.name, status: 'pending', name_servers: ['ana.ns.cloudflare.com', 'rui.ns.cloudflare.com'] }; return send(200, s.zone); }
      if (p === '/zones/zona1/activation_check') return send(200, {});
      if (p === '/zones/zona1/dns_records') { if (m === 'POST') { s.dns.push(body); return send(200, body); } return send(200, s.dns); }
      if (p.endsWith('/entrypoint')) { if (s.blind) return send(403, null, 10000); if (m === 'PUT') { s.rules = body.rules; return send(200, body); } return s.rules ? send(200, { rules: s.rules }) : send(404, null, 10003); }
      if (p === '/accounts/conta0/d1/database') { if (m === 'POST') { const made = { uuid: '11111111-2222-3333-4444-555555555555', name: body.name }; s.banks.push(made); return send(200, made); } return send(200, s.banks); }
      const script = /\/workers\/scripts\/([\w-]+)\/secrets$/.exec(p);
      if (script) return s.secrets[script[1]] ? send(200, s.secrets[script[1]].map((name) => ({ name }))) : send(404, null, 10007);
      return send(500, null, 1);
    });
  });
  return new Promise((r) => { server.listen(0, '127.0.0.1', () => r({ s, url: `http://127.0.0.1:${server.address().port}`, stop: () => { server.closeAllConnections(); server.close(); } })); });
}

(async () => {
  const { t, end } = runner(), C = await cloud(), { s } = C;
  const run = (args, extra = {}) => new Promise((resolve) => {
    const p = spawn(process.execPath, ['scripts/conectar-dominio.js', ...args], { cwd: ROOT, env: { ...process.env, NODE_OPTIONS: '', NODE_USE_ENV_PROXY: '', NO_PROXY: '*', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '', LKS_CF_API_URL: C.url, CLOUDFLARE_API_TOKEN: TOKEN, LKS_LIGAR_CONFIG: JSON.stringify({ teste: OWN }), ...extra } });
    let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('close', (code) => resolve({ code, out }));
  });
  const reset = () => { s.writes = []; };
  try {
    console.log('\nAntes da compra');
    await t('só conferir não muda nada', async () => { const r = await run([]); assert.equal(r.code, 0, r.out); assert.match(r.out, /falta\s+Domínio na conta/); assert.deepEqual(s.writes, []); });
    await t('domínio ainda não registrado: explica e para', async () => { const r = await run(['teste', '--sim', '--ensaio']); assert.equal(r.code, 2); assert.match(r.out, /ainda não aparece como registrado/); assert.equal(s.dns.length, 0); });
    await t('pedido errado, chave recusada e chave de várias contas param antes de tudo', async () => {
      reset();
      assert.equal((await run(['--sim', '--ensaio'])).code, 2); assert.equal((await run(['tudo', '--sim'])).code, 2);
      assert.match((await run(['teste', '--sim', '--ensaio'], { CLOUDFLARE_API_TOKEN: 'errado' })).out, /recusou a chave/);
      s.accounts = 2; assert.match((await run(['teste', '--sim', '--ensaio'])).out, /enxerga 2 contas/); s.accounts = 1;
      assert.match((await run(['teste', '--sim', '--ensaio'], { LKS_CF_API_URL: '' })).out, /nunca encostar na conta real/);
      assert.deepEqual(s.writes, []);
    });

    await t('sem banco separado, ou com o banco real no lugar dele, o teste não liga', async () => {
      const real = JSON.parse(fs.readFileSync(path.join(ROOT, 'nuvem/ligar.json'), 'utf8')), go = (teste) => run(['teste', '--sim', '--ensaio'], { LKS_LIGAR_CONFIG: JSON.stringify({ teste }) });
      reset(); for (const none of [null, {}, { loginUrl: OWN.loginUrl }]) assert.match((await go(none)).out, /Falta o banco separado/);
      for (const same of [{ ...OWN, loginUrl: `${real.loginUrl}/` }, { ...OWN, loginChavePublica: real.loginChavePublica }]) assert.match((await go(same)).out, /apontando para o banco real/);
      assert.match((await go({ ...OWN, loginChavePublica: 'sb_secret_x' })).out, /chave pública do banco de teste é inválida/); assert.deepEqual(s.writes, []); assert.equal(phase(real, true), real);
    });

    console.log('\nDepois da compra');
    s.registered = true;
    await t('cadastra o domínio, cria o DNS e mostra os dois nomes para o registro.br', async () => {
      const r = await run(['teste', '--sim', '--ensaio']); assert.equal(r.code, 0, r.out);
      assert.match(r.out, /ana\.ns\.cloudflare\.com {2}e {2}rui\.ns\.cloudflare\.com/);
      assert.deepEqual(s.dns.map((x) => x.name), ['teste', 'hospedagem-teste', 'site-teste-1', 'site-teste-2'].map((n) => `${n}.${D}`)); assert(s.dns.every((x) => x.type === 'AAAA' && x.content === '100::' && x.proxied));
      assert(!/Pacote|publicad[oa] em/.test(r.out), 'publicou antes de o domínio apontar');
    });
    s.zone.status = 'active';
    await t('com tudo pronto, monta os dois pacotes e diz o que só o proprietário preenche', async () => {
      const r = await run(['teste', '--sim', '--ensaio']); assert.equal(r.code, 0, r.out);
      assert.match(r.out, /Pacote da hospedagem montado/); assert.match(r.out, /Pacote do site montado/);
      assert.match(r.out, /falta\s+SUPABASE_SERVICE_ROLE_KEY/); assert(!r.out.includes(TOKEN));
      assert.deepEqual(s.banks.map((b) => b.name), ['lks-sites-teste']);
      assert(!s.writes.some(([, p]) => /r2|custom_hostnames|subscription|billing/.test(p)), 'nada que peça cartão');
    });
    await t('a cópia pública ganha o endereço e o login; o repositório não muda', async () => {
      const pub = (f) => fs.readFileSync(path.join(ROOT, 'nuvem/publico', f), 'utf8');
      assert.match(pub('index.html'), new RegExp(`rel="canonical" href="https://www\\.${D}/"`)); assert.match(pub('sitemap.xml'), new RegExp(D)); assert(pub('js/auth-config.js').includes(OWN.loginUrl)); assert(!pub('js/auth-config.js').includes('gkrirkguprmkgtzirhvw'));
      assert.match(pub('_headers'), new RegExp(`https://teste\\.${D}/\\*\\n {2}X-Robots-Tag: noindex`));
      assert.deepEqual(SOURCE.map(text), BEFORE, 'o conector não pode escrever nos arquivos do projeto'); assert.match(text('js/auth-config.js'), /url: ''/); assert(!text('index.html').includes(`teste.${D}`));
    });
    await t('nenhum arquivo com chave sobra no computador', async () => { for (const f of ['nuvem', 'hospedagem']) assert.deepEqual(fs.readdirSync(path.join(ROOT, f)).filter((n) => /ligar-|wrangler\.ligar/.test(n)), []); });

    console.log('\nRepetir e ir para o ar');
    s.secrets = { 'lks-app-teste': ['LKS_HOSTING_TOKEN', 'LKS_CRON_SECRET', 'CHAT_SIGNING_SECRET', 'SUPABASE_SERVICE_ROLE_KEY'], 'lks-sites-teste': ['ADMIN_TOKEN'] };
    await t('repetir não refaz nada na conta', async () => { reset(); const r = await run(['teste', '--sim', '--ensaio']); assert.equal(r.code, 0, r.out); assert.deepEqual(s.writes, []); assert.match(r.out, /pronto\s+SUPABASE_SERVICE_ROLE_KEY/); });
    await t('chave sem permissão de desvios: avisa, não tenta gravar e segue', async () => { reset(); s.blind = true; const r = await run(['teste', '--sim', '--ensaio']); s.blind = false; assert.equal(r.code, 0, r.out); assert.match(r.out, /confira\s+Desvios/); assert.match(r.out, /Pacote do site montado/); assert.deepEqual(s.writes, []); });
    await t('registro de outro serviço e desvio do proprietário não são tocados', async () => {
      s.dns.push({ type: 'CNAME', name: `www.${D}`, content: 'outro-servico.com', proxied: false }); s.rules.push({ id: 'r9', ref: 'r9', description: 'do proprietário', expression: 'true', enabled: true, action: 'redirect' }); reset();
      const r = await run(['no-ar', '--sim', '--ensaio']); assert.equal(r.code, 0, r.out);
      assert.match(r.out, /www\.lksdigital\.com\.br: já existe um registro diferente/); assert(!s.writes.some(([, , b]) => b && b.name === `www.${D}`)); assert(!s.writes.some(([m]) => m === 'DELETE'));
      assert(s.dns.some((x) => x.name === D)); assert(s.rules.some((x) => x.ref === 'r9')); assert.deepEqual(s.rules.map((x) => x.ref).filter((x) => x !== 'r9'), ['lks_teste_https', 'lks_sem_www', 'lks_https']);
    });
    await t('teste não encosta no www; no ar inclui os dois', () => {
      const cfg = { dominio: D, loginUrl: 'https://a.supabase.co', loginChavePublica: 'sb_publishable_x' }, where = { account: 'c', bank: 'numero' }, a = configs(cfg, false, where), b = configs(cfg, true, where);
      assert(!a.app.split('\n').some((l) => l.includes('www.') && !l.startsWith('#'))); assert.match(b.app, /pattern = "www\.lksdigital\.com\.br\/\*"/); assert.match(b.app, /LKS_PUBLIC_URL = "https:\/\/www\./);
      const lines = (x) => [...x.matchAll(/^pattern = "(.*)"$/gm)].map((m) => m[1]);
      assert.deepEqual([...lines(a.app), ...lines(a.sites)], ['teste', 'hospedagem-teste', 'site-teste-1', 'site-teste-2'].map((n) => `${n}.${D}/*`)); assert(lines(b.sites).includes('*/*'));
      for (const [x, tail] of [[a, '-teste'], [b, '']]) { assert(x.app.includes(`\nname = "lks-app${tail}"\n`)); assert(x.app.includes(`service = "lks-app${tail}"`)); assert(x.sites.includes(`\nname = "lks-sites${tail}"\n`)); assert(x.sites.includes(`database_name = "lks-sites${tail}"`)); }
      for (const x of [a, b]) { assert.match(x.app, /^keep_vars = true/); assert.match(x.sites, /LKS_URL = ""/); assert.match(x.sites, /database_id = "numero"/); assert(!/crons|r2_buckets/.test(x.sites)); assert(!/cpu_ms/.test(x.app)); }
      assert.match(a.sites, /LKS_API = "https:\/\/teste\./); assert.match(b.sites, /LKS_API = "https:\/\/www\./);
    });
    await t('chave secreta nunca passa por chave pública', () => {
      const jwt = (role) => `x.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.y`;
      assert(isPublicKey(jwt('anon')) && isPublicKey('sb_publishable_abc')); for (const k of [jwt('service_role'), 'sb_secret_abc', '', undefined, 'x']) assert(!isPublicKey(k));
      assert(isPublicKey(JSON.parse(fs.readFileSync(path.join(ROOT, 'nuvem/ligar.json'), 'utf8')).loginChavePublica));
    });
  } finally { C.stop(); }
  end();
})();
