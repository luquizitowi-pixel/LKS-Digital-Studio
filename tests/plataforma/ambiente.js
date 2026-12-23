'use strict';
/**
 * Ambiente de homologação local, com serviços de verdade: PostgreSQL, login do Supabase (GoTrue) e PostgREST.
 * Começa com o esquema que está hoje no Supabase da LKS e aplica as migrações novas por cima.
 * Cada execução usa um banco novo, em portas e pasta próprias, e apaga tudo no fim.
 */
const { spawn, execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const BIN = process.env.LKS_SERVICOS || path.join(os.homedir(), '.cache/lks-servicos');
const SECRET = 'segredo-jwt-so-dos-testes-com-32-letras-ou-mais';
const MIGRATIONS = fs.readdirSync(path.join(ROOT, 'supabase/migrations')).filter((f) => f > '002').sort();

const b64 = (v) => Buffer.from(v).toString('base64url');
function jwt(claims) {
  const body = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify({ iss: 'teste', exp: Math.floor(Date.now() / 1000) + 86400, ...claims }))}`;
  return `${body}.${crypto.createHmac('sha256', SECRET).update(body).digest('base64url')}`;
}
const freePort = () => new Promise((resolve) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ready(check, what) {
  for (let i = 0; i < 300; i++) { try { if (await check()) return; } catch (_) { /* ainda subindo */ } await sleep(50); }
  throw new Error(`${what} não subiu`);
}

/** Caixa de entrada: recebe por SMTP o que o login envia, como faria o serviço de e-mail. */
function mailbox() {
  const mails = [];
  const server = net.createServer((s) => {
    let text = '', data = false;
    s.on('error', () => {}).write('220 teste\r\n');
    s.on('data', (d) => {
      text += d.toString('latin1');
      for (;;) {
        const end = text.indexOf(data ? '\r\n.\r\n' : '\r\n');
        if (end < 0) return;
        const line = text.slice(0, end);
        text = text.slice(end + (data ? 5 : 2));
        if (data) { mails.push(line.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))); data = false; s.write('250 ok\r\n'); continue; }
        data = /^DATA/i.test(line);
        s.write(data ? '354 siga\r\n' : '250 ok\r\n');
        if (/^QUIT/i.test(line)) s.end();
      }
    });
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ mails, port: server.address().port, stop: () => server.close() })));
}

/* confirma: o cadastro só vale depois do link do e-mail, como está no Supabase real */
async function start({ vazio = false, confirma = process.env.LKS_TESTE_CONFIRMA === '1', github = '' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lks-amb-')), stops = [];
  /* a mesma versão do Supabase da LKS (17), quando baixada por scripts/baixar-servicos-teste.sh */
  const own = path.join(process.env.LKS_PG17 || '/opt/lks-pg17', 'usr'), pg17 = fs.existsSync(`${own}/lib/postgresql/17/bin/postgres`);
  const pgBin = pg17 ? `${own}/lib/postgresql/17/bin` : execFileSync('sh', ['-c', 'ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1 || dirname "$(command -v initdb)"'], { encoding: 'utf8' }).trim();
  const pgEnv = pg17 ? { ...process.env, LD_LIBRARY_PATH: `${own}/lib/x86_64-linux-gnu` } : process.env;
  const root = process.getuid && process.getuid() === 0; /* o PostgreSQL se recusa a rodar como root */
  if (root) { execFileSync('chown', ['postgres', dir]); fs.chmodSync(dir, 0o755); }
  const user = root ? { uid: Number(execFileSync('id', ['-u', 'postgres'])), gid: Number(execFileSync('id', ['-g', 'postgres'])) } : {};
  const [pg, auth, rest] = await Promise.all([freePort(), freePort(), freePort()]);
  execFileSync(`${pgBin}/initdb`, ['-D', `${dir}/db`, '-U', 'supabase_admin', '-A', 'trust', '-E', 'UTF8', '--locale=C.UTF-8', '--no-sync'], { ...user, env: pgEnv, stdio: 'ignore' });
  const run = (file, args, opts = {}) => {
    const log = fs.openSync(`${dir}/${path.basename(file)}.log`, 'a');
    const child = spawn(file, args, { stdio: ['ignore', log, log], ...opts });
    stops.push(() => new Promise((r) => { if (child.exitCode !== null) return r(); child.once('exit', r); child.kill('SIGINT'); }));
    return child;
  };
  run(`${pgBin}/postgres`, ['-D', `${dir}/db`, '-p', pg, '-k', dir, '-c', 'listen_addresses=127.0.0.1', '-c', 'fsync=off'], { ...user, env: pgEnv });
  const as = (who) => (text, extra = []) => execFileSync('psql', ['-h', '127.0.0.1', '-p', pg, '-U', who, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt', ...extra], { input: text, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 1 << 28 }).trim();
  /* como no Supabase: quem manda é supabase_admin; "postgres", que aplica as migrações, não é superusuário */
  const admin = as('supabase_admin'), sql = as('postgres');
  await ready(() => { admin('select 1'); return true; }, 'PostgreSQL');
  admin(`create role postgres login createrole createdb bypassrls replication; alter database postgres owner to postgres; grant pg_read_all_data, pg_monitor, pg_signal_backend to postgres with admin option;
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
    create role supabase_auth_admin login createrole; create schema auth authorization supabase_auth_admin; alter role supabase_auth_admin set search_path = auth;
    grant usage on schema public to anon, authenticated, service_role; grant usage on schema auth to anon, authenticated, service_role;
    grant create on database postgres to supabase_auth_admin;`);
  /* como no Supabase: pela API, update e delete sem where são recusados, e consulta demorada é cortada */
  if (fs.existsSync(`${own}/lib/postgresql/17/lib/safeupdate.so`)) admin("alter role authenticator set session_preload_libraries = 'safeupdate'");
  admin("alter role authenticator set statement_timeout = '8s'; alter role authenticator set lock_timeout = '8s';");
  const inbox = confirma ? await mailbox() : null;
  if (inbox) stops.push(async () => inbox.stop());
  run(path.join(BIN, 'auth/auth'), [], { cwd: path.join(BIN, 'auth'), env: {
    PATH: process.env.PATH, GOTRUE_DB_DRIVER: 'postgres', DATABASE_URL: `postgres://supabase_auth_admin@127.0.0.1:${pg}/postgres`, GOTRUE_DB_MIGRATIONS_PATH: path.join(BIN, 'auth/migrations'),
    GOTRUE_API_HOST: '127.0.0.1', PORT: String(auth), API_EXTERNAL_URL: `http://127.0.0.1:${auth}`, GOTRUE_SITE_URL: 'http://localhost', GOTRUE_JWT_SECRET: SECRET, GOTRUE_JWT_EXP: '3600',
    GOTRUE_JWT_AUD: 'authenticated', GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated', GOTRUE_MAILER_AUTOCONFIRM: String(!confirma), GOTRUE_EXTERNAL_EMAIL_ENABLED: 'true',
    GOTRUE_SECURITY_MANUAL_LINKING_ENABLED: 'true', ...(github ? { GOTRUE_EXTERNAL_GITHUB_ENABLED: 'true', GOTRUE_EXTERNAL_GITHUB_CLIENT_ID: 'lks-teste', GOTRUE_EXTERNAL_GITHUB_SECRET: 'segredo-do-github-de-teste', GOTRUE_EXTERNAL_GITHUB_URL: github, GOTRUE_EXTERNAL_GITHUB_REDIRECT_URI: `http://127.0.0.1:${auth}/callback`, GOTRUE_URI_ALLOW_LIST: 'http://localhost:*/**' } : {}),
    ...(inbox ? { GOTRUE_SMTP_HOST: '127.0.0.1', GOTRUE_SMTP_PORT: String(inbox.port), GOTRUE_SMTP_ADMIN_EMAIL: 'avisos@lks.teste', GOTRUE_URI_ALLOW_LIST: 'http://localhost:*/**' } : {}),
  } });
  await ready(async () => (await fetch(`http://127.0.0.1:${auth}/health`)).ok, 'login (GoTrue)');
  admin(`grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role, postgres; grant usage on schema auth to postgres;
    grant all on all tables in schema auth to postgres with grant option; revoke insert, update, delete, truncate on auth.schema_migrations from postgres; grant all on all sequences in schema auth to postgres;
    grant anon, authenticated, service_role to postgres;`);
  if (!vazio) sql(fs.readFileSync(path.join(__dirname, 'banco-atual.sql'), 'utf8'));
  /* duas vezes: aplicar de novo por engano não pode quebrar */
  if (!vazio) for (let i = 0; i < 2; i++) for (const f of MIGRATIONS) sql(fs.readFileSync(path.join(ROOT, 'supabase/migrations', f), 'utf8'));
  run(path.join(BIN, 'postgrest'), [], { env: { PATH: process.env.PATH, PGRST_DB_URI: `postgres://authenticator@127.0.0.1:${pg}/postgres`, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: SECRET, PGRST_SERVER_PORT: String(rest), PGRST_SERVER_HOST: '127.0.0.1' } });
  await ready(async () => (await fetch(`http://127.0.0.1:${rest}/`)).ok, 'PostgREST');

  /* Porta única, como o endereço do projeto no Supabase: /auth/v1 e /rest/v1 */
  const gate = http.createServer((req, res) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, x-supabase-api-version', 'access-control-allow-methods': '*' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const [, area, rest2] = /^\/(auth|rest)\/v1(\/.*)$/.exec(req.url) || [];
    if (!area) { res.writeHead(404); return res.end(); }
    const headers = { ...req.headers };
    if (!headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`;
    const out = http.request({ host: '127.0.0.1', port: area === 'auth' ? auth : rest, path: rest2, method: req.method, headers, agent: false }, (up) => { res.writeHead(up.statusCode, { ...up.headers, ...cors }); up.pipe(res); });
    out.on('error', () => { res.writeHead(502); res.end(); });
    req.pipe(out);
  });
  await new Promise((r) => gate.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${gate.address().port}`, anon = jwt({ role: 'anon' }), service = jwt({ role: 'service_role' });

  return {
    mails: inbox ? inbox.mails : [], dir, url, anon, service, sql, admin, jwt, pg, pgBin, pgEnv, dbUrl: (who = 'postgres') => `postgres://${who}@127.0.0.1:${pg}/postgres?sslmode=disable`,
    one: (text) => JSON.parse(sql(`select row_to_json(t) from (${text}) t`) || 'null'),
    async signUp(email, password = 'senha-de-teste-1') {
      const r = await fetch(`${url}/auth/v1/signup`, { method: 'POST', headers: { apikey: anon, 'content-type': 'application/json' }, body: JSON.stringify({ email, password, data: { display_name: email.split('@')[0] } }) });
      const d = await r.json();
      if (!d.access_token) throw new Error(JSON.stringify(d));
      return { id: d.user.id, email, token: d.access_token };
    },
    async rest(token, method, where, body) {
      const r = await fetch(`${url}/rest/v1/${where}`, { method, headers: { apikey: anon, authorization: `Bearer ${token || anon}`, 'content-type': 'application/json', prefer: 'return=representation' }, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await r.text();
      return { status: r.status, data: text ? JSON.parse(text) : null };
    },
    async signIn(email, password = 'senha-de-teste-1') {
      const r = await fetch(`${url}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: anon, 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) }), d = await r.json();
      if (!d.access_token) throw new Error(JSON.stringify(d));
      return { id: d.user.id, email, token: d.access_token, refresh: d.refresh_token };
    },
    log: (name) => fs.readFileSync(`${dir}/${name}.log`, 'utf8').slice(-3000),
    async stop() { gate.closeAllConnections(); gate.close(); for (const s of stops.reverse()) await s(); fs.rmSync(dir, { recursive: true, force: true }); },
  };
}

/** O código de 6 números que o aplicativo do celular mostraria agora (RFC 6238); next: 1 é o próximo. */
function totp(secret, next = 0) {
  const bits = [...secret.replace(/=+$/, '')].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2))), time = Buffer.alloc(8);
  time.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + next));
  const h = crypto.createHmac('sha1', key).update(time).digest(), at = h[19] & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, '0');
}

/** Executor simples: guarda o resultado de cada teste e continua depois de uma falha. */
function runner() {
  const r = { passed: 0, failed: 0 };
  r.t = async (name, work) => {
    try { await work(); r.passed++; console.log('  ok  ', name); }
    catch (e) { r.failed++; console.log('  FALHA', name, '\n       ', String(e.stack || e).split('\n').slice(0, 8).join('\n        ')); }
  };
  r.end = () => { console.log(`${r.passed} passaram, ${r.failed} falharam`); process.exitCode = r.failed ? 1 : 0; };
  return r;
}
module.exports = { start, runner, totp, freePort, sleep, ready };
