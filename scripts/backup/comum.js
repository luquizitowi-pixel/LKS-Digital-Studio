'use strict';
/**
 * Peças usadas pela cópia de segurança e pela restauração: armazenamento S3 (R2, Backblaze...), PostgreSQL, cifra (age) e o retrato do banco.
 * Nada aqui escreve endereço de banco, chave ou dado de cliente na tela: os registros da execução podem ser públicos.
 */
const { spawn, execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const env = (name) => String(process.env[name] || '').trim();
const say = (text) => console.log(text);
class Problem extends Error { constructor(step, text) { super(text); this.step = step; } }
const need = (...names) => { const gone = names.filter((n) => !env(n)); if (gone.length) throw new Problem('configuracao', `falta preencher: ${gone.join(', ')}`); };
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');

/* ---------- Armazenamento compatível com S3 (assinatura v4) ---------- */
/* Os arquivos dos sites moram na hospedagem da LKS: a cópia lê por ela, com uma chave que só lê. */
function hosting(address, token) {
  async function call(method, path, body) {
    for (let i = 0; ; i++) {
      const r = await fetch(`${address.replace(/\/$/, '')}/_lks/${path}`, { method, body, redirect: 'error', signal: AbortSignal.timeout(60000), headers: { authorization: `Bearer ${token}` } }).catch(() => null);
      if (r && (r.ok || r.status === 404)) return r;
      if (i === 3 || (r && r.status < 500 && r.status !== 429)) throw new Problem('armazenamento', `a hospedagem dos sites respondeu ${r ? r.status : 'nada'} (${method})`);
      await new Promise((ok) => { setTimeout(ok, 500 * 2 ** i); });
    }
  }
  const at = (name) => `arquivo?chave=${encodeURIComponent(name)}`;
  return {
    id: address,
    async get(name) { const r = await call('GET', at(name)); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; },
    async put(name, body) { await call('PUT', at(name), Buffer.from(body)); },
    async list(start = '') { return (await call('GET', `arquivos?prefixo=${encodeURIComponent(start)}`)).json(); },
  };
}
function store(prefix) {
  if (env(`${prefix}_HOSPEDAGEM_URL`)) { need(`${prefix}_HOSPEDAGEM_CHAVE`); return hosting(env(`${prefix}_HOSPEDAGEM_URL`), env(`${prefix}_HOSPEDAGEM_CHAVE`)); }
  need(`${prefix}_S3_URL`, `${prefix}_S3_BUCKET`, `${prefix}_S3_KEY`, `${prefix}_S3_SECRET`);
  const base = new URL(env(`${prefix}_S3_URL`)), bucket = env(`${prefix}_S3_BUCKET`), key = env(`${prefix}_S3_KEY`), secret = env(`${prefix}_S3_SECRET`), region = env(`${prefix}_S3_REGION`) || 'auto';
  const enc = (v) => encodeURIComponent(v).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const mac = (k, v) => crypto.createHmac('sha256', k).update(v).digest();
  async function once(method, name, { query = {}, body } = {}) {
    const when = new Date().toISOString().replace(/[-:]|\.\d{3}/g, ''), day = when.slice(0, 8), hash = sha256(body || '');
    const where = `/${enc(bucket)}${name === null ? '' : `/${name.split('/').map(enc).join('/')}`}`;
    const search = Object.keys(query).sort().map((k) => `${enc(k)}=${enc(query[k])}`).join('&');
    const signed = 'host;x-amz-content-sha256;x-amz-date', scope = `${day}/${region}/s3/aws4_request`;
    const text = [method, where, search, `host:${base.host}`, `x-amz-content-sha256:${hash}`, `x-amz-date:${when}`, '', signed, hash].join('\n');
    const sign = mac(mac(mac(mac(mac(`AWS4${secret}`, day), region), 's3'), 'aws4_request'), ['AWS4-HMAC-SHA256', when, scope, sha256(text)].join('\n')).toString('hex');
    return fetch(`${base.origin}${where}${search ? `?${search}` : ''}`, {
      method, body, redirect: 'error', signal: AbortSignal.timeout(300000),
      headers: { 'x-amz-date': when, 'x-amz-content-sha256': hash, authorization: `AWS4-HMAC-SHA256 Credential=${key}/${scope}, SignedHeaders=${signed}, Signature=${sign}` },
    });
  }
  /* todas as operações podem ser repetidas sem efeito */
  async function call(method, name, options) {
    for (let i = 0; ; i++) {
      let r;
      try { r = await once(method, name, options); } catch (_) { r = null; }
      if (r && (r.ok || r.status === 404)) return r;
      if (i === 3 || (r && r.status < 500 && r.status !== 429)) throw new Problem('armazenamento', `o armazenamento ${prefix === 'LKS_SITES' ? 'dos sites' : 'das cópias'} respondeu ${r ? r.status : 'nada'} (${method})`);
      await new Promise((ok) => { setTimeout(ok, 500 * 2 ** i); });
    }
  }
  const plain = (v) => v.replace(/&(lt|gt|quot|apos|amp);/g, (_, c) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[c]);
  return {
    id: `${base.host}/${bucket}`,
    async get(name) { const r = await call('GET', name); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; },
    async put(name, body) { const r = await call('PUT', name, { body: Buffer.from(body) }); if (!r.ok) throw new Problem('armazenamento', 'o balde não existe'); },
    async del(name) { await call('DELETE', name); },
    async list(start = '') {
      const out = [];
      for (let token = ''; ;) {
        const r = await call('GET', null, { query: { 'list-type': '2', prefix: start, ...(token ? { 'continuation-token': token } : {}) } });
        if (!r.ok) throw new Problem('armazenamento', 'o balde não existe');
        const xml = await r.text();
        for (const [, c] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) out.push({ key: plain(/<Key>([\s\S]*?)<\/Key>/.exec(c)[1]), size: Number(/<Size>(\d+)/.exec(c)[1]) });
        token = /<IsTruncated>true/.test(xml) ? plain(/<NextContinuationToken>([\s\S]*?)</.exec(xml)[1]) : '';
        if (!token) return out;
      }
    },
  };
}
/** Vários trabalhos ao mesmo tempo, sem passar de n. */
async function pool(items, n, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (queue.length) await work(queue.shift()); }));
}

/* ---------- PostgreSQL ---------- */
const bin = (name) => (env('LKS_PG_BIN') ? path.join(env('LKS_PG_BIN'), name) : name);
/** O endereço vira variáveis de ambiente: assim a senha não aparece na lista de processos. */
function pgEnv(address) {
  let u;
  try { u = new URL(address); if (!/^postgres(ql)?:$/.test(u.protocol)) throw new Error('protocolo'); } catch (_) { throw new Problem('configuracao', 'o endereço do banco não é válido'); }
  const local = ['127.0.0.1', 'localhost'].includes(u.hostname);
  return {
    ...process.env, PGHOST: u.hostname, PGPORT: u.port || '5432', PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: u.pathname.slice(1) || 'postgres',
    PGSSLMODE: local ? 'prefer' : u.searchParams.get('sslmode') || 'require', PGCONNECT_TIMEOUT: '20', PGAPPNAME: 'lks-copia',
  };
}
/** Só o tipo do erro vai para a tela; a mensagem completa pode ter dados. */
const reason = (text) => (/(?:ERROR|FATAL):\s+(?:[0-9A-Z]{5}:)?\s*([^\n"']{3,100})/.exec(text) || [])[1] || 'sem detalhe';
function run(step, file, args, { env: e = process.env, input, ...rest } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(file, args, { env: e, ...rest }), out = [];
    let err = '';
    p.stdout.on('data', (d) => out.push(d)); p.stderr.on('data', (d) => { err += d; });
    p.on('error', () => reject(new Problem(step, `o programa ${path.basename(file)} não está instalado`)));
    p.on('close', (code) => { if (!code) return resolve(Buffer.concat(out)); if (env('LKS_BACKUP_DETALHES')) console.error(err); return reject(new Problem(step, `${path.basename(file)} falhou: ${reason(err)}`)); });
    p.stdin.on('error', () => {}); p.stdin.end(input);
  });
}
/** Uma conexão aberta com o banco, que responde uma pergunta de cada vez. */
function session(address, step = 'banco') {
  const p = spawn(bin('psql'), ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=terse'], { env: pgEnv(address) });
  let text = '', err = '', wait = null, dead = false;
  const chunks = [];
  const end = () => { dead = true; if (wait) { const w = wait; wait = null; if (env('LKS_BACKUP_DETALHES')) console.error(err); w.reject(new Problem(step, `o banco recusou: ${reason(err)}`)); } };
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', (d) => {
    chunks.push(d); text = (text + d).slice(-80);
    if (wait && text.endsWith(`${wait.mark}\n`)) { const w = wait, all = chunks.join(''); chunks.length = 0; text = ''; wait = null; w.resolve(all.slice(0, -w.mark.length - 1).trim()); }
  });
  p.stderr.on('data', (d) => { err += d; });
  p.on('error', () => { err = 'ERROR: o psql não está instalado'; end(); }); p.on('close', end); p.stdin.on('error', () => {});
  return {
    ask: (sql) => new Promise((resolve, reject) => { if (dead) return reject(new Problem(step, `sem conexão com o banco: ${reason(err)}`)); const mark = `fim-${crypto.randomUUID()}`; wait = { mark, resolve, reject }; return p.stdin.write(`${sql};\n\\echo ${mark}\n`); }),
    close: () => { p.stdin.end('\\q\n'); },
  };
}

/* ---------- Retrato do banco: o que precisa estar igual depois de restaurar ---------- */
/* O "true" pede a forma sem parênteses repetidos: restaurar muda só esses, nunca os que alteram o sentido. */
const SCHEMAS = ['public', 'auth', 'supabase_migrations'];
const inList = `(${SCHEMAS.map((s) => `'${s}'`).join(', ')})`;
const PARTS = {
  colunas: `select format('%s.%s.%s %s%s%s', n.nspname, c.relname, a.attname, format_type(a.atttypid, a.atttypmod), case when a.attnotnull then ' obrigatória' else '' end, coalesce(' = ' || pg_get_expr(d.adbin, d.adrelid, true), '')) from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum where n.nspname in ${inList} and c.relkind in ('r', 'p', 'v', 'm') and a.attnum > 0 and not a.attisdropped`,
  regras: `select format('%s: %s %s', conrelid::regclass, conname, pg_get_constraintdef(o.oid, true)) from pg_constraint o join pg_namespace n on n.oid = o.connamespace where n.nspname in ${inList} and conrelid <> 0 and contype <> 'n'`,
  indices: `select format('%s.%s %s', n.nspname, c.relname, pg_get_indexdef(i.indexrelid, 0, true)) from pg_index i join pg_class c on c.oid = i.indrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname in ${inList}`,
  funcoes: `select format('%s %s', p.oid::regprocedure, md5(pg_get_functiondef(p.oid))) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ${inList} and p.prokind in ('f', 'p')`,
  gatilhos: `select pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname in ${inList} and not t.tgisinternal`,
  politicas: `select format('%s.%s %s %s %s %s usando %s conferindo %s', n.nspname, c.relname, polname, polpermissive, (select string_agg(case r when 0 then 'public' else pg_get_userbyid(r) end, ',' order by case r when 0 then 'public' else pg_get_userbyid(r) end) from unnest(polroles) r), polcmd, pg_get_expr(polqual, polrelid, true), pg_get_expr(polwithcheck, polrelid, true)) from pg_policy o join pg_class c on c.oid = polrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname in ${inList}`,
  rls: `select format('%s.%s %s %s', n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ${inList} and c.relkind in ('r', 'p')`,
  tipos: `select format('%s.%s %s', n.nspname, t.typname, (select string_agg(enumlabel, ',' order by enumsortorder) from pg_enum where enumtypid = t.oid)) from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname in ${inList} and t.typtype = 'e'`,
  contadores: `select format('%s.%s %s', schemaname, sequencename, last_value) from pg_sequences where schemaname in ${inList}`,
  permissoes: `select format('%s %s.%s: %s', r, n.nspname, c.relname, (select string_agg(p, ' ' order by p) from unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) p where has_table_privilege(r, c.oid, p))) from pg_class c join pg_namespace n on n.oid = c.relnamespace, unnest(array['anon', 'authenticated', 'service_role']) r where n.nspname in ${inList} and c.relkind in ('r', 'p', 'v', 'm')
    union all select format('%s %s: %s', r, p.oid::regprocedure, has_function_privilege(r, p.oid, 'EXECUTE')) from pg_proc p join pg_namespace n on n.oid = p.pronamespace, unnest(array['anon', 'authenticated', 'service_role']) r where n.nspname in ${inList}
    union all select format('%s %s.%s.%s: colunas %s', r, n.nspname, c.relname, a.attname, (select string_agg(p, ' ' order by p) from unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) p where has_column_privilege(r, c.oid, a.attnum, p))) from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace, unnest(array['anon', 'authenticated', 'service_role']) r where n.nspname in ${inList} and a.attacl is not null and a.attnum > 0`,
};
/** Conta e resume tabelas, linhas, regras, funções, permissões... Os resumos (md5) não deixam ler o conteúdo. */
async function portrait(db) {
  const json = async (sql) => JSON.parse(await db.ask(sql));
  const out = { versao: await db.ask('show server_version'), partes: {}, tabelas: {} };
  for (const [name, sql] of Object.entries(PARTS)) out.partes[name] = await json(`select coalesce(json_agg(v order by v collate "C"), '[]') from (${sql}) x(v)`);
  for (const t of await json(`select coalesce(json_agg(format('%I.%I', n.nspname, c.relname) order by 1), '[]') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ${inList} and c.relkind = 'r'`)) {
    out.tabelas[t] = await json(`select json_build_object('linhas', count(*), 'resumo', md5(coalesce(string_agg(h, '' order by h collate "C"), ''))) from (select md5(t::text) h from ${t} t) x`);
  }
  out.papeis = await json("select json_agg(json_build_object('nome', rolname, 'heranca', rolinherit, 'ignora_rls', rolbypassrls, 'config', (select setconfig from pg_db_role_setting where setrole = r.oid and setdatabase = 0), 'membro_de', (select coalesce(json_agg(g.rolname), '[]') from pg_auth_members m join pg_roles g on g.oid = m.roleid where m.member = r.oid)) order by rolname) from pg_roles r where rolname !~ '^pg_'");
  out.extensoes = await json("select json_agg(json_build_object('nome', extname, 'versao', extversion, 'schema', n.nspname) order by extname) from pg_extension e join pg_namespace n on n.oid = e.extnamespace");
  out.gatilhos_auth = await json("select coalesce(json_agg(pg_get_triggerdef(t.oid)), '[]') from pg_trigger t join pg_proc p on p.oid = t.tgfoid join pg_class c on c.oid = t.tgrelid where p.pronamespace = 'public'::regnamespace and c.relnamespace = to_regnamespace('auth')");
  const count = async (t) => ((await db.ask(`select to_regclass('${t}') is not null`)) === 't' ? Number(await db.ask(`select count(*) from ${t}`)) : 0);
  /* o que a LKS não usa hoje e esta cópia não leva: se um dia aparecer, a cópia avisa em vez de fingir */
  out.fora = { arquivos_no_supabase: await count('storage.objects').catch(() => -1), segredos_no_cofre: await count('vault.secrets').catch(() => -1) };
  return out;
}
const READY = "set search_path = ''; set timezone = 'UTC'; set datestyle = 'ISO, YMD'; set intervalstyle = 'postgres'; set extra_float_digits = 1; set bytea_output = 'hex'";
/** Lista das diferenças. Em um projeto novo do Supabase, a estrutura do login é do Supabase e não entra na comparação. */
function differences(a, b, { supabase = false } = {}) {
  const out = [], ours = (v) => !supabase || !/(^|[ ."])auth\.(?!uid\(\)|role\(\))/.test(v.replace(/ REFERENCES auth\.\w+\(\w+\)/g, '')) || /^CREATE TRIGGER .*EXECUTE FUNCTION public\./.test(v);
  for (const part of Object.keys(PARTS)) {
    const x = new Set(a.partes[part].filter(ours)), y = new Set(b.partes[part].filter(ours));
    for (const v of x) if (!y.has(v)) out.push(`${part}: falta ${v}`);
    for (const v of y) if (!x.has(v)) out.push(`${part}: sobra ${v}`);
  }
  for (const [t, v] of Object.entries(a.tabelas)) {
    if (supabase && t === 'auth.schema_migrations') continue;
    const w = b.tabelas[t];
    if (!w) out.push(`tabela ${t}: falta`); else if (w.linhas !== v.linhas) out.push(`tabela ${t}: ${v.linhas} linhas na cópia, ${w.linhas} depois de restaurar`); else if (w.resumo !== v.resumo) out.push(`tabela ${t}: conteúdo diferente`);
  }
  return out;
}

/* ---------- Banco descartável, para provar que a cópia abre ---------- */
const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
async function scratch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lks-prova-')), root = process.getuid && process.getuid() === 0; /* o PostgreSQL se recusa a rodar como root */
  const who = root ? { uid: Number(execFileSync('id', ['-u', 'postgres'])), gid: Number(execFileSync('id', ['-g', 'postgres'])) } : {};
  if (root) fs.chownSync(dir, who.uid, who.gid);
  const port = await freePort(), quiet = { ...process.env, PGPASSWORD: '' };
  await run('prova', bin('initdb'), ['-D', `${dir}/db`, '-U', 'prova', '-A', 'trust', '-E', 'UTF8', '--locale=C.UTF-8', '--no-sync'], { ...who, env: quiet, cwd: dir });
  const p = spawn(bin('postgres'), ['-D', `${dir}/db`, '-p', String(port), '-k', dir, '-c', 'listen_addresses=127.0.0.1', '-c', 'fsync=off'], { ...who, env: quiet, cwd: dir, stdio: 'ignore' });
  const address = `postgres://prova@127.0.0.1:${port}/postgres`;
  for (let i = 0; ; i++) { try { await run('prova', bin('psql'), ['-X', '-qAtc', 'select 1'], { env: pgEnv(address) }); break; } catch (e) { if (i > 100) throw e; await new Promise((ok) => { setTimeout(ok, 100); }); } }
  return { address, stop: async () => { if (p.exitCode === null) await new Promise((ok) => { p.once('exit', ok); p.kill('SIGINT'); }); fs.rmSync(dir, { recursive: true, force: true }); } };
}
const quote = (v) => `"${String(v).replace(/"/g, '""')}"`;
async function toc(file, keep) {
  const list = (await run('restauracao', bin('pg_restore'), ['-l', file])).toString().split('\n').filter((l) => /^\d+;/.test(l) && keep(l)), out = `${file}.${crypto.randomUUID()}.lista`;
  fs.writeFileSync(out, `${list.join('\n')}\n`);
  return { out, size: list.length };
}
async function restore(address, file, keep, extra = []) {
  const { out, size } = await toc(file, keep);
  if (size) await run('restauracao', bin('pg_restore'), ['--exit-on-error', '--single-transaction', '-L', out, '-d', pgEnv(address).PGDATABASE, ...extra, file], { env: pgEnv(address) });
  fs.rmSync(out);
}
/** Restaura em um PostgreSQL vazio e comum: papéis, extensões, estrutura, dados e permissões. */
async function restoreScratch(address, dir, picture) {
  const db = session(address, 'prova');
  for (const r of picture.papeis.filter((x) => x.nome !== 'prova')) await db.ask(`create role ${quote(r.nome)} nologin ${r.ignora_rls ? 'bypassrls' : 'nobypassrls'}`);
  await db.ask('create schema if not exists extensions');
  for (const e of picture.extensoes.filter((x) => ['pgcrypto', 'uuid-ossp', 'citext', 'pg_trgm'].includes(x.nome))) await db.ask(`create schema if not exists ${quote(e.schema)}; create extension if not exists ${quote(e.nome)} schema ${quote(e.schema)}`);
  db.close();
  await restore(address, path.join(dir, 'banco.dump'), (l) => !/ SCHEMA - public /.test(l));
}
async function look(address, step) { const db = session(address, step); try { await db.ask(READY); return await portrait(db); } finally { db.close(); } }

/* ---------- Cifra: quem copia só tem a chave pública; só a chave guardada pela dona ou dono abre ---------- */
const recipients = () => {
  const all = env('LKS_BACKUP_CHAVE_PUBLICA').split(/[\s,]+/).filter(Boolean);
  if (!all.length || !all.every((v) => /^age1[0-9a-z]{58}$/.test(v))) throw new Problem('configuracao', 'LKS_BACKUP_CHAVE_PUBLICA precisa ter a chave pública, que começa com age1');
  return all.flatMap((v) => ['-r', v]);
};
const lock = (data) => run('cifra', 'age', recipients(), { input: data });
function unlock(data) {
  need('LKS_BACKUP_CHAVE_ARQUIVO');
  return run('cifra', 'age', ['-d', '-i', env('LKS_BACKUP_CHAVE_ARQUIVO')], { input: data }).catch(() => { throw new Problem('cifra', 'a chave não abre esta cópia, ou o arquivo está estragado'); });
}

/* ---------- Quais cópias ficam ---------- */
/** As 3 últimas, sempre, e a mais nova de cada dia, semana e mês, dentro do que foi pedido. */
function retention(names, { dias = 7, semanas = 4, meses = 6 } = {}) {
  const sorted = [...names].sort().reverse(), keep = new Set(sorted.slice(0, 3)), week = (d) => Math.floor((Date.parse(d.slice(0, 10)) / 864e5 + 3) / 7);
  for (const [n, group] of [[dias, (v) => v.slice(0, 10)], [semanas, week], [meses, (v) => v.slice(0, 7)]]) {
    const seen = new Set();
    for (const v of sorted) { const g = group(v); if (seen.has(g)) continue; if (seen.size === n) break; seen.add(g); keep.add(v); }
  }
  return keep;
}
const STAMP = /^\d{4}-\d{2}-\d{2}T\d{6}Z$/;
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lks-copia-')); fs.chmodSync(d, 0o700); return d; };

module.exports = { env, say, need, Problem, sha256, store, pool, bin, pgEnv, run, session, portrait, READY, look, differences, scratch, restore, restoreScratch, lock, unlock, retention, STAMP, tmp, quote };
