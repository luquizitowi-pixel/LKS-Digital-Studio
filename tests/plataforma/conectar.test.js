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
const { configs } = require('../../scripts/conectar-dominio');
const ROOT = path.join(__dirname, '../..'), D = 'lksdigital.com.br', TOKEN = 'token-simulado-que-nao-pode-aparecer';

function cloud() {
  const s = { registered: false, zone: null, dns: [], rules: null, r2: false, buckets: [], fallback: null, saas: true, secrets: {}, accounts: 1, writes: [] };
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
      if (p.endsWith('/entrypoint')) { if (m === 'PUT') { s.rules = body.rules; return send(200, body); } return s.rules ? send(200, { rules: s.rules }) : send(404, null, 10003); }
      if (p === '/accounts/conta0/r2/buckets') { if (!s.r2) return send(403, null, 10042); if (m === 'POST') { s.buckets.push(body); return send(200, body); } return send(200, { buckets: s.buckets }); }
      if (p.endsWith('/fallback_origin')) { if (m === 'PUT') { if (!s.saas) return send(403, null, 1404); s.fallback = body; return send(200, body); } return s.fallback ? send(200, s.fallback) : send(404, null, 1551); }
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
    const p = spawn(process.execPath, ['scripts/conectar-dominio.js', ...args], { cwd: ROOT, env: { ...process.env, NODE_OPTIONS: '', NODE_USE_ENV_PROXY: '', NO_PROXY: '*', HTTPS_PROXY: '', HTTP_PROXY: '', https_proxy: '', http_proxy: '', LKS_CF_API_URL: C.url, CLOUDFLARE_API_TOKEN: TOKEN, ...extra } });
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

    console.log('\nDepois da compra');
    s.registered = true;
    await t('cadastra o domínio, cria o DNS e mostra os dois nomes para o registro.br', async () => {
      const r = await run(['teste', '--sim', '--ensaio']); assert.equal(r.code, 0, r.out);
      assert.match(r.out, /ana\.ns\.cloudflare\.com {2}e {2}rui\.ns\.cloudflare\.com/);
      assert.deepEqual(s.dns.map((x) => x.name), [`*.${D}`, `hospedagem.${D}`, `dominios.${D}`, `teste.${D}`]); assert(s.dns.every((x) => x.type === 'AAAA' && x.content === '100::' && x.proxied));
      assert(!/Pacote|publicad[oa] em/.test(r.out), 'publicou antes de o domínio apontar');
    });
    s.zone.status = 'active';
    await t('sem o R2 ativado, avisa e não publica', async () => { const r = await run(['teste', '--sim', '--ensaio']); assert.equal(r.code, 0, r.out); assert.match(r.out, /Ativar o R2/); assert(!/Pacote|publicad[oa] em/.test(r.out)); });
    s.r2 = true; s.saas = false;
    await t('com tudo pronto, monta os dois pacotes e diz o que só o proprietário preenche', async () => {
      const r = await run(['teste', '--sim', '--ensaio']); assert.equal(r.code, 0, r.out);
      assert.match(r.out, /Pacote da hospedagem montado/); assert.match(r.out, /Pacote do site montado/);
      assert.match(r.out, /falta\s+SUPABASE_SERVICE_ROLE_KEY/); assert.match(r.out, /Ativar Custom Hostnames/); assert(!r.out.includes(TOKEN));
      assert.deepEqual(s.buckets.map((b) => b.name), ['lks-sites']);
    });
    await t('a cópia pública ganha o endereço e o login; o repositório não muda', async () => {
      const pub = (f) => fs.readFileSync(path.join(ROOT, 'nuvem/publico', f), 'utf8');
      assert.match(pub('index.html'), new RegExp(`rel="canonical" href="https://www\\.${D}/"`)); assert.match(pub('sitemap.xml'), new RegExp(D)); assert.match(pub('js/auth-config.js'), /supabase\.co/);
      assert.match(pub('_headers'), new RegExp(`https://teste\\.${D}/\\*\\n {2}X-Robots-Tag: noindex`));
      assert(!fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').includes(D)); assert.match(fs.readFileSync(path.join(ROOT, 'js/auth-config.js'), 'utf8'), /url: ''/);
    });
    await t('nenhum arquivo com chave sobra no computador', async () => { for (const f of ['nuvem', 'hospedagem']) assert.deepEqual(fs.readdirSync(path.join(ROOT, f)).filter((n) => /ligar-|wrangler\.ligar/.test(n)), []); });

    console.log('\nRepetir e ir para o ar');
    s.secrets = { 'lks-app': ['LKS_HOSTING_TOKEN', 'LKS_CRON_SECRET', 'CHAT_SIGNING_SECRET', 'SUPABASE_SERVICE_ROLE_KEY'], 'lks-sites': ['ADMIN_TOKEN'] }; s.saas = true; s.fallback = { origin: `dominios.${D}` };
    await t('repetir não refaz nada na conta', async () => { reset(); const r = await run(['teste', '--sim', '--ensaio']); assert.equal(r.code, 0, r.out); assert.deepEqual(s.writes, []); assert.match(r.out, /pronto\s+SUPABASE_SERVICE_ROLE_KEY/); });
    await t('registro de outro serviço e desvio do proprietário não são tocados', async () => {
      s.dns.push({ type: 'CNAME', name: `www.${D}`, content: 'outro-servico.com', proxied: false }); s.rules.push({ id: 'r9', ref: 'r9', description: 'do proprietário', expression: 'true', enabled: true, action: 'redirect' }); reset();
      const r = await run(['no-ar', '--sim', '--ensaio']); assert.equal(r.code, 0, r.out);
      assert.match(r.out, /www\.lksdigital\.com\.br: já existe um registro diferente/); assert(!s.writes.some(([, , b]) => b && b.name === `www.${D}`)); assert(!s.writes.some(([m]) => m === 'DELETE'));
      assert(s.dns.some((x) => x.name === D)); assert.equal(s.rules[0].ref, 'r9'); assert.deepEqual(s.rules.slice(1).map((x) => x.ref), ['lks_sem_www', 'lks_https']);
    });
    await t('teste não encosta no www; no ar inclui os dois', () => {
      const cfg = { dominio: D, loginUrl: 'https://a.supabase.co', loginChavePublica: 'sb_publishable_x' }, a = configs(cfg, false, 'z'), b = configs(cfg, true, 'z');
      assert(!a.app.split('\n').some((l) => l.includes('www.') && !l.startsWith('#'))); assert.match(b.app, /pattern = "www\.lksdigital\.com\.br\/\*"/); assert.match(b.app, /LKS_PUBLIC_URL = "https:\/\/www\./);
      for (const x of [a, b]) { assert.match(x.app, /^keep_vars = true/); assert.match(x.sites, /LKS_URL = ""/); }
    });
    await t('chave secreta nunca passa por chave pública', () => {
      const jwt = (role) => `x.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.y`;
      assert(isPublicKey(jwt('anon')) && isPublicKey('sb_publishable_abc')); for (const k of [jwt('service_role'), 'sb_secret_abc', '', undefined, 'x']) assert(!isPublicKey(k));
      assert(isPublicKey(JSON.parse(fs.readFileSync(path.join(ROOT, 'nuvem/ligar.json'), 'utf8')).loginChavePublica));
    });
  } finally { C.stop(); }
  end();
})();
