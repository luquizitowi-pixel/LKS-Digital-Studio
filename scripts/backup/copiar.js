#!/usr/bin/env node
'use strict';
/**
 * Cópia de segurança completa: banco (estrutura, dados, contas, permissões) e arquivos dos sites.
 * Só dá certo se a cópia for restaurada em um banco descartável e ficar idêntica ao original. Passo a passo em docs/plataforma/BACKUP.md
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const C = require('./comum');

const number = (name, fallback, min) => { const v = C.env(name); if (!v) return fallback; if (!/^\d{1,3}$/.test(v) || Number(v) < min) throw new C.Problem('configuracao', `${name} precisa ser um número a partir de ${min}`); return Number(v); };

async function copy() {
  C.need('LKS_BACKUP_DB_URL');
  const vault = C.store('LKS_BACKUP'), sites = C.env('LKS_SITES_HOSPEDAGEM_URL') || C.env('LKS_SITES_S3_URL') ? C.store('LKS_SITES') : null, address = C.env('LKS_BACKUP_DB_URL');
  if (sites && sites.id === vault.id) throw new C.Problem('configuracao', 'as cópias precisam ficar em um balde diferente do balde dos sites');
  const limits = { dias: number('LKS_BACKUP_DIAS', 7, 1), semanas: number('LKS_BACKUP_SEMANAS', 4, 0), meses: number('LKS_BACKUP_MESES', 6, 0) };
  await C.lock('teste'); /* chave pública errada é descoberta antes do trabalho */
  const dir = C.tmp(), name = new Date().toISOString().replace(/\.\d{3}|:/g, '');
  try {
    /* 1. banco: retrato e cópia do mesmo instante, mesmo com gente usando o site */
    const db = C.session(address);
    let picture;
    try {
      await db.ask(`${C.READY}; begin isolation level repeatable read read only`);
      const snapshot = await db.ask('select pg_export_snapshot()');
      picture = await C.portrait(db);
      const dump = (file, extra) => C.run('banco', C.bin('pg_dump'), ['-Fc', '--no-publications', '--no-subscriptions', `--snapshot=${snapshot}`, '-f', path.join(dir, file), ...extra], { env: C.pgEnv(address) });
      await dump('banco.dump', ['-n', 'public', '-n', 'auth', '-n', 'supabase_migrations']);
      await dump('contas.dump', ['--data-only', '-n', 'auth', '-T', 'auth.schema_migrations']); /* na ordem certa para um projeto novo do Supabase */
    } finally { db.close(); }
    const tables = Object.values(picture.tabelas), rows = tables.reduce((n, t) => n + t.linhas, 0);
    C.say(`Banco copiado: ${tables.length} tabelas.`);

    /* 2. prova: a cópia abre e fica igual */
    const test = await C.scratch();
    try {
      await C.restoreScratch(test.address, dir, picture);
      const diff = C.differences(picture, await C.look(test.address, 'prova'));
      if (diff.length) { if (C.env('LKS_BACKUP_DETALHES')) console.error(diff.join('\n')); throw new C.Problem('prova', `a cópia restaurada tem ${diff.length} diferenças`); }
    } finally { await test.stop(); }
    C.say('Cópia restaurada em um banco descartável e conferida: idêntica.');

    /* 3. arquivos dos sites: o nome vem do conteúdo, então só os novos são enviados */
    const small = {}, files = [];
    let sent = 0;
    if (sites) {
      const all = (await sites.list()).filter((o) => /^(assets|sites|hosts)\//.test(o.key)), known = new Set((await vault.list('arquivos/')).map((o) => o.key));
      const fixed = all.filter((o) => /\/[0-9a-f]{64}\.\w+$/.test(o.key));
      await C.pool(all.filter((o) => !fixed.includes(o)), 8, async (o) => { const data = await sites.get(o.key); if (data) small[o.key] = data.toString('utf8'); }); /* endereços e listas de publicação */
      await C.pool(fixed, 4, async (o) => {
        const to = `arquivos/${o.key}.age`;
        if (!known.has(to)) {
          const data = await sites.get(o.key);
          if (!data) return; /* apagado no meio do caminho */
          if (C.sha256(data) !== /([0-9a-f]{64})\.\w+$/.exec(o.key)[1]) throw new C.Problem('arquivos', 'um arquivo dos sites está estragado na origem');
          await vault.put(to, await C.lock(data)); sent += 1;
        }
        files.push(o.key);
      });
      C.say(`Arquivos dos sites: ${files.length} guardados, ${sent} novos.`);
    }

    /* o código do projeto, com todo o histórico: se o GitHub se perder, ele também volta */
    let code = null;
    if (C.env('LKS_BACKUP_CODIGO')) {
      const git = (args) => C.run('codigo', 'git', args, {}), from = C.env('LKS_BACKUP_CODIGO'), text = async (...a) => String(await git(['-C', from, ...a])).trim();
      if (await text('rev-parse', '--is-shallow-repository') !== 'false') throw new C.Problem('codigo', 'o projeto veio sem o histórico completo');
      code = `codigo/${C.sha256(Buffer.from(`${await text('rev-parse', 'HEAD')}\n${await text('for-each-ref', '--format=%(objectname) %(refname)')}`))}.bundle.age`;
      if (!(await vault.list('codigo/')).some((o) => o.key === code)) {
        const bundle = path.join(dir, 'codigo.bundle'), proof = path.join(dir, 'codigo-prova');
        await git(['-C', from, 'bundle', 'create', '-q', bundle, 'HEAD', '--all']);
        await git(['clone', '-q', '--bare', bundle, proof]); /* prova: a cópia abre sozinha, inteira e na mesma versão */
        await git(['-C', proof, 'fsck', '--full', '--no-dangling', '--no-progress']);
        if (String(await git(['-C', proof, 'rev-parse', 'HEAD'])).trim() !== await text('rev-parse', 'HEAD')) throw new C.Problem('codigo', 'a cópia do código não confere');
        await vault.put(code, await C.lock(fs.readFileSync(bundle)));
      }
      C.say('Código do projeto guardado e conferido.');
    }

    /* 4. pacote cifrado, enviado e lido de volta */
    fs.writeFileSync(path.join(dir, 'retrato.json'), JSON.stringify(picture));
    fs.writeFileSync(path.join(dir, 'hospedagem.json'), JSON.stringify({ soltos: small, arquivos: files.sort() }));
    const pack = await C.lock(await C.run('pacote', 'tar', ['-C', dir, '-czf', '-', 'banco.dump', 'contas.dump', 'retrato.json', 'hospedagem.json'], {}));
    const sum = C.sha256(pack);
    await vault.put(`banco/${name}.tar.gz.age`, pack);
    const back = await vault.get(`banco/${name}.tar.gz.age`);
    if (!back || C.sha256(back) !== sum) throw new C.Problem('envio', 'o arquivo guardado voltou diferente do enviado');
    /* a ficha vai por último: cópia sem ficha é cópia que não terminou */
    await vault.put(`fichas/${name}.json.gz`, zlib.gzipSync(JSON.stringify({ nome: name, bytes: pack.length, sha256: sum, arquivos: files, codigo: code })));
    C.say(`Pacote cifrado guardado e conferido: ${Math.ceil(pack.length / 1024)} KB.`);

    /* 5. faxina, só depois de tudo certo */
    const names = (await vault.list('fichas/')).map((o) => o.key.slice(7, -8)).filter((n) => C.STAMP.test(n)), keep = C.retention(names, limits), used = new Set(), codes = new Set();
    keep.add(name);
    for (const n of names.filter((x) => keep.has(x))) { const card = JSON.parse(zlib.gunzipSync(await vault.get(`fichas/${n}.json.gz`))); for (const f of card.arquivos) used.add(`arquivos/${f}.age`); codes.add(card.codigo); }
    let refused = 0;
    const drop = async (key) => { try { await vault.del(key); } catch (_) { refused += 1; } }; /* balde com trava contra apagar: a cópia continua valendo */
    for (const n of names.filter((x) => !keep.has(x))) { await drop(`fichas/${n}.json.gz`); await drop(`banco/${n}.tar.gz.age`); }
    for (const o of await vault.list('banco/')) { const n = o.key.slice(6, -11); if (C.STAMP.test(n) && n < name && !names.includes(n)) await drop(o.key); }
    if (sites) for (const o of await vault.list('arquivos/')) if (!used.has(o.key)) await drop(o.key);
    if (code) for (const o of await vault.list('codigo/')) if (!codes.has(o.key)) await drop(o.key);
    C.say(`Cópias guardadas: ${keep.size}.`);
    const outside = Object.entries(picture.fora).filter(([, n]) => n !== 0).map(([k]) => k);
    if (outside.length) C.say(`ATENÇÃO, fora desta cópia: ${outside.join(', ')}.`);
    return { name, ok: true, bytes: pack.length, detail: { tabelas: tables.length, linhas: rows, arquivos: sites ? files.length : null, codigo: Boolean(code), novos: sent, guardadas: keep.size, prova: 'identica', ...(refused ? { nao_apagados: refused } : {}), ...(outside.length ? { fora: outside } : {}) } };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/** O resultado vai para o painel da LKS, que avisa por e-mail quando falha ou atrasa. */
async function report(result, started) {
  const db = C.session(C.env('LKS_BACKUP_DB_URL'), 'registro');
  try { await db.ask(`set default_transaction_read_only = off; select public.lks_backup_add($lks$${JSON.stringify({ ...result, started_at: started }).replace(/\$/g, '')}$lks$::jsonb)`); } finally { db.close(); }
}
async function main() {
  const started = new Date().toISOString();
  let result;
  try { result = await copy(); } catch (e) {
    const step = e.step || 'interno', text = e instanceof C.Problem ? e.message : 'erro inesperado';
    if (!(e instanceof C.Problem) && C.env('LKS_BACKUP_DETALHES')) console.error(e);
    console.error(`A CÓPIA FALHOU na etapa ${step}: ${text}.`);
    result = { name: started, ok: false, detail: { etapa: step }, error: `${step}: ${text}` };
  }
  try { await report(result, started); } catch (e) { console.error(`Não deu para registrar o resultado no painel: ${e.message}.`); if (result.ok) result.unreported = true; }
  process.exitCode = result.ok && !result.unreported ? 0 : 1;
  if (result.ok) C.say(result.unreported ? 'A cópia está guardada, mas o painel não ficou sabendo.' : 'Cópia de segurança concluída.');
}
main();
