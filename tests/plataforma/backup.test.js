'use strict';
/**
 * Cópia de segurança e restauração, de ponta a ponta: a plataforma real gera os dados, a cópia sai cifrada para um armazenamento S3 e
 * é restaurada em outro "Supabase", vazio e isolado. Depois as pessoas entram com a mesma senha e o site abre em outra hospedagem.
 */
const assert = require('assert/strict');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { start, project, png, dataUrl, ROOT } = require('./plataforma');
const { start: startDb, runner, totp } = require('./ambiente');
const C = require('../../scripts/backup/comum');

(async () => {
  const L = await start(), { t, end } = runner(), { api, db, mp } = L, dir = C.tmp(), stops = [];
  try {
    /* ---------- preparo ---------- */
    const s3 = spawn(process.env.LKS_PYTHON || 'python3', [path.join(__dirname, 'armazem.py')], { stdio: ['pipe', 'pipe', process.env.VERBOSE ? 'inherit' : 'ignore'] }); stops.push(() => s3.kill());
    const info = await new Promise((ok, no) => { let b = ''; s3.stdout.on('data', (d) => { b += d; if (b.includes('\n')) ok(JSON.parse(b)); }); s3.on('exit', () => no(new Error('o armazenamento de teste não subiu'))); });
    const keys = (n) => { const file = path.join(dir, n), pub = /age1\w+/.exec(execFileSync('age-keygen', ['-o', file], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' }) || '') || /age1\w+/.exec(fs.readFileSync(file, 'utf8')); return { file, pub: pub[0] }; };
    const good = keys('certa.txt'), wrong = keys('errada.txt');
    const s3env = (p, bucket, who) => ({ [`${p}_S3_URL`]: info.url, [`${p}_S3_BUCKET`]: bucket, [`${p}_S3_KEY`]: info.keys[who][0], [`${p}_S3_SECRET`]: info.keys[who][1], [`${p}_S3_REGION`]: 'us-east-1' });
    const origin = (url = process.env.LKS_HOSTING_URL, key = 'chave-que-so-le', p = 'LKS_SITES') => ({ [`${p}_HOSPEDAGEM_URL`]: url, [`${p}_HOSPEDAGEM_CHAVE`]: key });
    const base = { PATH: process.env.PATH, HOME: dir, LKS_BACKUP_DETALHES: process.env.LKS_BACKUP_DETALHES || '', LKS_PG_BIN: db.pgBin, ...(db.pgEnv.LD_LIBRARY_PATH ? { LD_LIBRARY_PATH: db.pgEnv.LD_LIBRARY_PATH } : {}), ...s3env('LKS_BACKUP', 'lks-copias', 'copias'), ...origin(), LKS_BACKUP_CHAVE_PUBLICA: good.pub };
    const script = (name, args, extra = {}) => new Promise((ok) => { const p = spawn('node', [path.join(ROOT, 'scripts/backup', name), ...args], { env: { ...base, ...extra } }); let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('close', (code) => ok({ code, out })); });
    const copy = (extra) => script('copiar.js', [], { LKS_BACKUP_DB_URL: db.dbUrl('lks_backup'), ...extra }), back = (args, extra) => script('restaurar.js', args, { LKS_BACKUP_CHAVE_ARQUIVO: good.file, ...extra });
    const store = (bucket, who) => { Object.assign(process.env, s3env('X', bucket, who)); return C.store('X'); };
    const vault = store('lks-copias', 'copias'), hosted = async (...o) => { Object.assign(process.env, origin(...o, 'Y')); return (await C.store('Y').list()).map((o2) => o2.key); };

    const ana = await db.signUp('ana@teste.dev', 'senha-da-ana-ção'), dona = await db.signUp('dona@teste.dev'), bia = await db.signUp('bia@teste.dev');
    db.sql(`insert into public.lks_admins (user_id, role) values ('${dona.id}', 'proprietario')`); await L.panel(dona);
    const id = (await api(ana, 'POST', 'projetos', { acao: 'salvar', project: project('Pão & "Café" d\'Ana 🥐') })).json.id;
    const photo = png(200, 80, 10, 40), ref = (await api(ana, 'POST', 'projetos', { acao: 'foto', id, data: dataUrl(photo) })).json;
    assert(ref, 'foto'); await api(ana, 'POST', 'publicacao', { acao: 'endereco', id, nome: 'pao-da-ana' });
    L.pay(id); await api(ana, 'POST', 'publicacao', { acao: 'publicar', id }); await L.queue();
    const slug = L.host('pao-da-ana'), before = await L.visit(slug); assert.equal(before.status, 200, 'site no ar antes da cópia');
    await api(bia, 'POST', 'projetos', { acao: 'salvar', project: project('Projeto da Bia') });
    const originals = await hosted(process.env.LKS_HOSTING_URL, 'chave-que-so-le');
    const state = () => db.one('select public.lks_backup_state() s').s;
    let first;

    /* ---------- papel que só lê ---------- */
    await t('o papel da cópia nasce sem poder entrar e só consegue ler', async () => {
      assert.throws(() => execFileSync('psql', [db.dbUrl('lks_backup'), '-c', 'select 1'], { stdio: 'pipe' }), /not permitted to log in/);
      db.sql('alter role lks_backup login');
      const ask = (sql) => execFileSync('psql', [db.dbUrl('lks_backup'), '-v', 'ON_ERROR_STOP=1', '-qAt', '-c', 'set default_transaction_read_only = off', '-c', sql], { stdio: 'pipe', encoding: 'utf8' }).trim();
      assert.equal(ask('select count(*) from auth.users'), '3');
      for (const sql of ['delete from public.lks_projects', 'update auth.users set email = null', "insert into public.lks_admins (user_id) select id from auth.users", 'create table public.x ()', 'drop table public.lks_orders', "select public.lks_set_team(null, 'x', 'y')"]) assert.throws(() => ask(sql), /permission denied|must be owner/, sql);
    });
    await t('antes da primeira cópia o painel diz que não existe nenhuma', async () => { assert.equal(state().estado, 'nunca'); });

    /* ---------- cópia ---------- */
    await t('copia, restaura em banco descartável, confere, cifra e guarda', async () => {
      const r = await copy(); assert.equal(r.code, 0, r.out); assert.match(r.out, /conferida: idêntica/);
      const cards = await vault.list('fichas/'); assert.equal(cards.length, 1); first = cards[0].key.slice(7, -8);
      const s = state(); assert.equal(s.estado, 'ok'); assert.equal(s.detalhe.prova, 'identica'); assert(s.detalhe.tabelas > 40 && s.detalhe.arquivos >= 3, JSON.stringify(s));
      for (const secret of [db.dbUrl('lks_backup'), 'ana@teste.dev', info.keys.copias[1], '127.0.0.1', id]) assert(!r.out.includes(secret), 'nada sensível nos registros');
    });
    await t('nada legível no armazenamento: sem e-mail, senha, título ou foto', async () => {
      for (const o of await vault.list()) {
        const data = await vault.get(o.key), text = (o.key.endsWith('.json.gz') ? zlib.gunzipSync(data) : data).toString('latin1');
        if (o.key.endsWith('.age')) assert(text.startsWith('age-encryption.org/v1'), o.key);
        for (const s of ['teste.dev', '$2a$', 'Padaria', 'PNG\r\n', 'PGDMP', 'pao-da-ana']) assert(!text.includes(s), `${o.key}: ${s}`);
      }
    });
    await t('a segunda cópia só envia arquivos novos', async () => {
      const r = await copy(); assert.equal(r.code, 0, r.out); assert.match(r.out, / 0 novos/);
    });
    await t('gente usando o site durante a cópia não a estraga', async () => {
      let on = true; const busy = (async () => { while (on) await api(bia, 'POST', 'projetos', { acao: 'salvar', project: project(`Projeto ${Math.random()}`) }); })();
      const r = await copy(); on = false; await busy; assert.equal(r.code, 0, r.out);
    });

    /* ---------- restauração ---------- */
    await t('conferir: abre a cópia com a chave guardada e compara tudo', async () => { const r = await back(['conferir', first]); assert.equal(r.code, 0, r.out); assert.match(r.out, /3 contas/); });
    await t('chave errada não abre; pacote adulterado ou inexistente é recusado', async () => {
      let r = await back(['conferir', first], { LKS_BACKUP_CHAVE_ARQUIVO: wrong.file }); assert.equal(r.code, 1); assert.match(r.out, /chave não abre/);
      const key = `banco/${first}.tar.gz.age`, data = await vault.get(key), bad = Buffer.from(data); bad[Math.floor(bad.length / 2)] ^= 1;
      await vault.put(key, bad); r = await back(['conferir', first]); assert.equal(r.code, 1); assert.match(r.out, /não confere/); await vault.put(key, data);
      assert.equal((await back(['conferir', '2020-01-01T000000Z'])).code, 1);
    });
    await t('nunca restaura por cima de um banco com dados', async () => {
      const n = db.sql('select count(*) from public.lks_projects'), r = await back(['banco', first], { LKS_RESTAURAR_DB_URL: db.dbUrl() });
      assert.equal(r.code, 1); assert.match(r.out, /não está vazio/); assert.equal(db.sql('select count(*) from public.lks_projects'), n);
    });
    const other = await startDb({ vazio: true }); stops.push(() => other.stop());
    await t('restaura em um projeto novo do Supabase, sem superusuário, e fica idêntico', async () => {
      /* permissões abertas de fábrica, como em projetos novos: a restauração não pode herdar isso */
      other.sql('alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role');
      const r = await back(['banco', first], { LKS_RESTAURAR_DB_URL: other.dbUrl() }); assert.equal(r.code, 0, r.out); assert.match(r.out, /Tudo idêntico/);
    });
    await t('cada pessoa entra com a mesma senha e só vê o que é seu', async () => {
      await new Promise((ok) => { setTimeout(ok, 1500); }); const a = await other.signIn('ana@teste.dev', 'senha-da-ana-ção'), b = await other.signIn('bia@teste.dev');
      const mine = await other.rest(a.token, 'GET', 'lks_projects?select=title'); assert.deepEqual(mine.data.map((p) => p.title), ['Pão & "Café" d\'Ana 🥐']);
      assert.deepEqual((await other.rest(b.token, 'GET', 'lks_projects?select=title')).data.map((p) => p.title), ['Projeto da Bia']); assert((await other.rest(null, 'GET', 'lks_projects')).status >= 401);
      await assert.rejects(other.signIn('ana@teste.dev', 'senha-errada-123'));
    });
    await t('o celular cadastrado continua valendo', async () => {
      const d = await other.signIn('dona@teste.dev'), h = { apikey: other.anon, authorization: `Bearer ${d.token}`, 'content-type': 'application/json' };
      const c = await (await fetch(`${other.url}/auth/v1/factors/${dona.factor}/challenge`, { method: 'POST', headers: h, body: '{}' })).json();
      const v = await fetch(`${other.url}/auth/v1/factors/${dona.factor}/verify`, { method: 'POST', headers: h, body: JSON.stringify({ challenge_id: c.id, code: totp(dona.secret, 1) }) }); assert.equal(v.status, 200, await v.text());
    });
    await t('conta nova no banco restaurado ainda ganha perfil (gatilho do login)', async () => { const n = await other.signUp('nova@teste.dev'); assert.equal(other.sql(`select count(*) from public.profiles where id='${n.id}'`), '1'); });
    await t('os arquivos voltam e o mesmo site abre em outra hospedagem', async () => {
      const { Miniflare, convertV4MiniflareOptions } = require(path.join(ROOT, 'hospedagem/node_modules/miniflare')), mf = new Miniflare(convertV4MiniflareOptions({ modules: [{ type: 'ESModule', path: 'worker.mjs', contents: fs.readFileSync(path.join(ROOT, 'hospedagem/worker.mjs'), 'utf8') }], compatibilityDate: '2026-08-01', d1Databases: ['BANCO'], port: 0, bindings: { ADMIN_TOKEN: 'chave-nova', BACKUP_TOKEN: 'so-le', ADMIN_HOST: '127.0.0.1' } }));
      stops.push(() => mf.dispose()); const where = (await mf.ready).href, novo = origin(where, 'chave-nova');
      const no = await back(['arquivos', first], origin(where, 'so-le')); assert.equal(no.code, 1, 'a chave de leitura não grava'); assert.deepEqual(await hosted(where, 'so-le'), []);
      const r = await back(['arquivos', first], novo); assert.equal(r.code, 0, r.out);
      assert.deepEqual((await hosted(where, 'so-le')).sort(), [...originals].sort());
      const page = await mf.dispatchFetch(`http://${slug}/`); assert.equal(page.status, 200); assert.equal(await page.text(), before.text); assert.match(before.text, /Café/);
      const again = await back(['arquivos', first], novo); assert.match(again.out, / 0 devolvidos/);
    });

    /* ---------- falhas ---------- */
    await t('banco com defeito que a cópia não reproduz reprova a prova', async () => {
      const a = { partes: Object.fromEntries(['colunas', 'regras', 'indices', 'funcoes', 'gatilhos', 'politicas', 'rls', 'tipos', 'contadores', 'permissoes'].map((k) => [k, ['x']])), tabelas: { 'public.a': { linhas: 2, resumo: 'k' } } }, clone = () => JSON.parse(JSON.stringify(a));
      assert.deepEqual(C.differences(a, clone()), []); for (const k of Object.keys(a.partes)) { const b = clone(); b.partes[k] = []; assert.equal(C.differences(a, b).length, 1, k); }
      for (const v of [{ linhas: 1, resumo: 'k' }, { linhas: 2, resumo: 'z' }]) { const b = clone(); b.tabelas['public.a'] = v; assert.equal(C.differences(a, b).length, 1); }
    });
    const files = async () => (await vault.list()).map((o) => o.key).sort();
    await t('armazenamento recusado: falha, registra, não apaga nada e avisa por e-mail uma vez', async () => {
      const had = await files(), r = await copy({ LKS_BACKUP_S3_SECRET: 'chave-errada' }); assert.equal(r.code, 1); assert.match(r.out, /etapa armazenamento/); assert(!r.out.includes('chave-errada'));
      assert.deepEqual(await files(), had); assert.equal(state().estado, 'falhou');
      L.mail.state.sent.length = 0; db.sql("delete from public.lks_rate where key='copias'"); await L.queue(); db.sql("delete from public.lks_rate where key='copias'"); await L.queue();
      const sent = L.mail.state.sent.filter((m) => /cópia de segurança falhou/.test(m.subject)); assert.equal(sent.length, 1); assert.deepEqual(sent[0].to, ['dona@teste.dev']);
    });
    await t('programa de cópia que esquece dados em silêncio é pego pela prova, e nada é guardado', async () => {
      const bad = fs.mkdtempSync(path.join(require('os').tmpdir(), 'lks-ruim-')); fs.chmodSync(bad, 0o755); stops.push(() => fs.rmSync(bad, { recursive: true })); for (const f of fs.readdirSync(db.pgBin)) if (f !== 'pg_dump') fs.symlinkSync(path.join(db.pgBin, f), path.join(bad, f));
      fs.writeFileSync(path.join(bad, 'pg_dump'), `#!/bin/sh\nexec ${db.pgBin}/pg_dump --exclude-table-data=public.lks_audit "$@"\n`, { mode: 0o755 });
      const had = await files(), r = await copy({ LKS_PG_BIN: bad }); assert.equal(r.code, 1); assert.match(r.out, /etapa prova: a cópia restaurada tem 1 diferenças/); assert.deepEqual(await files(), had);
    });
    await t('arquivo estragado na origem interrompe a cópia', async () => {
      const key = `assets/${id}/${'a'.repeat(64)}.png`; const d1 = await L.mf.getD1Database('BANCO'); await d1.prepare("INSERT INTO arquivos VALUES (?, 0, 4, 'x', 1, unhex('01020304'))").bind(key).run(); const r = await copy(); assert.equal(r.code, 1); assert.match(r.out, /etapa arquivos/); await d1.prepare('DELETE FROM arquivos WHERE chave = ?').bind(key).run();
    });
    await t('falta de configuração é dita sem começar', async () => {
      assert.match((await copy({ LKS_BACKUP_CHAVE_PUBLICA: '' })).out, /age1/); assert.match((await copy({ ...s3env('LKS_BACKUP', 'lks-copias', 'copias'), ...s3env('LKS_SITES', 'lks-copias', 'copias'), ...origin('', '') })).out, /balde diferente/); assert.match((await copy({ LKS_BACKUP_S3_URL: '' })).out, /falta preencher/);
    });
    await t('cópia boa volta o painel ao normal; parada por 2 dias vira "atrasada" e avisa', async () => {
      const r = await copy(); assert.equal(r.code, 0, r.out); assert.equal(state().estado, 'ok');
      db.sql("update public.lks_backups set finished_at = finished_at - interval '2 days'"); assert.equal(state().estado, 'atrasada');
      L.mail.state.sent.length = 0; db.sql("delete from public.lks_rate where key='copias'"); await L.queue(); assert.equal(L.mail.state.sent.filter((m) => /atrasada/.test(m.subject)).length, 1);
    });
    await t('visitante e cliente não leem nem escrevem o registro das cópias', async () => {
      for (const token of [null, ana.token]) { assert((await db.rest(token, 'GET', 'lks_backups')).status >= 401); assert((await db.rest(token, 'POST', 'rpc/lks_backup_state', {})).status >= 401); assert((await db.rest(token, 'POST', 'rpc/lks_backup_add', { p: { name: 'x', ok: true } })).status >= 401); }
    });

    /* ---------- retenção ---------- */
    await t('o código entra na cópia cifrado, só é reenviado quando muda, e volta inteiro', async () => {
      const src = path.join(dir, 'projeto'), git = (at, ...a) => execFileSync('git', ['-C', at, '-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { stdio: 'pipe', encoding: 'utf8' }).trim(), codes = async () => (await vault.list('codigo/')).map((o) => o.key);
      fs.mkdirSync(src); git(src, 'init', '-q'); fs.writeFileSync(path.join(src, 'a.txt'), 'um'); git(src, 'add', '.'); git(src, 'commit', '-qm', 'um'); fs.writeFileSync(path.join(src, 'a.txt'), 'dois'); git(src, 'commit', '-qam', 'dois');
      const env = { LKS_BACKUP_CODIGO: src }; let r = await copy(env); assert.equal(r.code, 0, r.out); const one = await codes(); assert.equal(one.length, 1); assert((await vault.get(one[0])).toString('latin1').startsWith('age-encryption.org/v1')); assert.equal(state().detalhe.codigo, true);
      assert.equal((await copy(env)).code, 0); assert.deepEqual(await codes(), one, 'nada mudou, nada reenviado');
      const last = (await vault.list('fichas/')).map((o) => o.key).sort().pop().slice(7, -8), cwd = process.cwd(); fs.mkdirSync(path.join(dir, 'volta')); process.chdir(path.join(dir, 'volta'));
      try { r = await back(['codigo', last]); assert.equal(r.code, 0, r.out); execFileSync('git', ['clone', '-q', `lks-codigo-${last}.bundle`, 'lks'], { stdio: 'pipe' }); assert.equal(git('lks', 'log', '--format=%s'), 'dois\num'); assert.equal(fs.readFileSync('lks/a.txt', 'utf8'), 'dois'); assert.equal((await back(['codigo', last])).code, 1, 'não escreve por cima'); } finally { process.chdir(cwd); }
      execFileSync('git', ['clone', '-q', '--depth', '1', `file://${src}`, path.join(dir, 'raso')], { stdio: 'pipe' }); r = await copy({ LKS_BACKUP_CODIGO: path.join(dir, 'raso') }); assert.equal(r.code, 1); assert.match(r.out, /histórico completo/); assert.equal((await copy(env)).code, 0);
    });
    await t('retenção: 7 dias, 4 semanas e 6 meses', async () => {
      const names = Array.from({ length: 400 }, (_, i) => `${new Date(Date.UTC(2026, 11, 22) - i * 864e5).toISOString().slice(0, 10)}T061700Z`), keep = [...C.retention(names)].sort().reverse();
      assert.deepEqual(keep.slice(0, 7), names.slice(0, 7)); assert(keep.length >= 13 && keep.length <= 17, keep.length); assert.equal(new Set(keep.map((n) => n.slice(0, 7))).size, 6);
      const day = ['01', '02', '03', '04', '05'].map((h) => `2026-12-22T${h}0000Z`); assert.deepEqual([...C.retention(day)].sort(), day.slice(2), 'as 3 últimas ficam sempre');
    });
    await t('faxina apaga só cópias vencidas e arquivos que nenhuma cópia usa', async () => {
      const old = '2025-01-01T061700Z', ghost = `assets/${id}/${'b'.repeat(64)}.png`;
      await vault.put(`banco/${old}.tar.gz.age`, 'x'); await vault.put(`arquivos/${ghost}.age`, 'x'); await vault.put(`fichas/${old}.json.gz`, zlib.gzipSync(JSON.stringify({ nome: old, arquivos: [ghost] })));
      assert.equal((await copy()).code, 0); assert((await files()).some((k) => k.includes('bbbbbbbb')), 'cópia mensal ainda no prazo fica, com os arquivos dela');
      const r = await copy({ LKS_BACKUP_DIAS: '1', LKS_BACKUP_SEMANAS: '0', LKS_BACKUP_MESES: '0' }); assert.equal(r.code, 0, r.out); const now = await files(); assert(!now.some((k) => k.includes(old) || k.includes('bbbbbbbb')));
      const last = now.filter((k) => k.startsWith('fichas/')).pop().slice(7, -8); assert.equal((await back(['conferir', last])).code, 0);
    });
    assert(mp);
  } finally { for (const s of stops.reverse()) await s(); fs.rmSync(dir, { recursive: true, force: true }); await L.stop(); }
  end();
})().catch((e) => { console.error(e); process.exit(1); });
