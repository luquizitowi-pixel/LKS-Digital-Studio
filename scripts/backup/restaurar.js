#!/usr/bin/env node
'use strict';
/**
 * Restauração da cópia de segurança. Nunca escreve por cima: só aceita banco vazio e nunca troca arquivo que já existe.
 *   node scripts/backup/restaurar.js listar
 *   node scripts/backup/restaurar.js conferir [nome]   abre a cópia em um banco descartável e compara tudo
 *   node scripts/backup/restaurar.js banco [nome]      para um projeto NOVO do Supabase (LKS_RESTAURAR_DB_URL)
 *   node scripts/backup/restaurar.js arquivos [nome]   devolve os arquivos dos sites ao balde da hospedagem (LKS_SITES_S3_*)
 *   node scripts/backup/restaurar.js codigo [nome]     grava lks-codigo-NOME.bundle nesta pasta; abra com "git clone"
 * Passo a passo em docs/plataforma/BACKUP.md
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const C = require('./comum');

async function names(vault) { return (await vault.list('fichas/')).map((o) => o.key.slice(7, -8)).filter((n) => C.STAMP.test(n)).sort(); }
async function open(vault, wanted) {
  const all = await names(vault), name = wanted || all.at(-1);
  if (!name || !all.includes(name)) throw new C.Problem('escolha', 'esta cópia não existe; use "listar" para ver os nomes');
  const card = JSON.parse(zlib.gunzipSync(await vault.get(`fichas/${name}.json.gz`))), pack = await vault.get(`banco/${name}.tar.gz.age`);
  if (!pack || C.sha256(pack) !== card.sha256) throw new C.Problem('integridade', 'o pacote guardado não confere com a ficha: escolha outra cópia');
  const dir = C.tmp();
  try {
    await C.run('pacote', 'tar', ['-C', dir, '-xzf', '-'], { input: await C.unlock(pack) });
    const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    return { name, dir, code: card.codigo, picture: read('retrato.json'), hosting: read('hospedagem.json'), close: () => fs.rmSync(dir, { recursive: true, force: true }) };
  } catch (e) { fs.rmSync(dir, { recursive: true, force: true }); throw e; }
}
function verdict(diff) {
  if (!diff.length) return;
  console.error(diff.slice(0, 40).map((d) => `  ${d}`).join('\n'));
  throw new C.Problem('conferencia', `${diff.length} diferenças entre a cópia e o que foi restaurado`);
}
const summary = (p) => `${Object.keys(p.tabelas).length} tabelas, ${Object.values(p.tabelas).reduce((n, t) => n + t.linhas, 0)} linhas, ${(p.tabelas['auth.users'] || { linhas: 0 }).linhas} contas, ${p.partes.politicas.length} políticas, ${p.partes.funcoes.length} funções, ${p.partes.gatilhos.length} gatilhos, ${p.partes.indices.length} índices`;

const file = async (vault, key) => {
  const box = await vault.get(`arquivos/${key}.age`), data = box && await C.unlock(box);
  if (!data || C.sha256(data) !== /([0-9a-f]{64})\.\w+$/.exec(key)[1]) throw new C.Problem('integridade', `o arquivo ${key} está faltando ou estragado na cópia`);
  return data;
};
async function check(vault, copy) {
  const test = await C.scratch();
  try { await C.restoreScratch(test.address, copy.dir, copy.picture); verdict(C.differences(copy.picture, await C.look(test.address, 'prova'))); } finally { await test.stop(); }
  C.say(`Banco: ${summary(copy.picture)}. Tudo idêntico.`);
  await C.pool(copy.hosting.arquivos, 4, (k) => file(vault, k));
  C.say(`Arquivos dos sites: ${copy.hosting.arquivos.length} abertos e conferidos.`);
}
async function database(copy) {
  C.need('LKS_RESTAURAR_DB_URL');
  const to = C.env('LKS_RESTAURAR_DB_URL'), db = C.session(to, 'destino'), dump = path.join(copy.dir, 'banco.dump');
  try {
    if ((await db.ask("select to_regclass('auth.users') is not null")) !== 't') throw new C.Problem('destino', 'o destino não é um projeto do Supabase');
    const busy = Number(await db.ask("select (select count(*) from auth.users) + (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v'))"));
    if (busy) throw new C.Problem('destino', 'o destino não está vazio. A restauração só aceita um projeto novo, para nunca apagar dados');
    for (const r of copy.picture.papeis.filter((x) => /^lks_/.test(x.nome))) {
      if ((await db.ask(`select count(*) from pg_roles where rolname = '${r.nome.replace(/'/g, "''")}'`)) !== '0') continue;
      await db.ask(`create role ${C.quote(r.nome)} nologin ${r.ignora_rls ? 'bypassrls' : 'nobypassrls'}`);
      for (const g of r.membro_de) await db.ask(`grant ${C.quote(g)} to ${C.quote(r.nome)}`);
      for (const c of r.config || []) { const [k, v] = [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)]; await db.ask(`alter role ${C.quote(r.nome)} set ${k} = '${v.replace(/'/g, "''")}'`); }
    }
    C.say('1/4 Contas e senhas...');
    await C.restore(to, path.join(copy.dir, 'contas.dump'), () => true, ['--no-owner']);
    C.say('2/4 Tabelas, dados, regras e permissões da LKS...');
    /* sem isto, o projeto novo daria ao visitante permissões que o original não dá */
    await db.ask('alter default privileges in schema public revoke all on tables from anon, authenticated, service_role; alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role; alter default privileges in schema public revoke all on functions from public, anon, authenticated, service_role');
    await C.restore(to, dump, (l) => / public | SCHEMA public /.test(l) && !/ SCHEMA - public | DEFAULT ACL | - SCHEMA public /.test(l), ['--no-owner']);
    C.say('3/4 Ligações com o login e histórico de migrações...');
    for (const t of copy.picture.gatilhos_auth) await db.ask(t);
    if ((await db.ask("select to_regnamespace('supabase_migrations') is null")) === 't') await C.restore(to, dump, (l) => / supabase_migrations /.test(l), ['--no-owner', '--no-privileges']);
    await C.restore(to, dump, (l) => / DEFAULT ACL public .* postgres$/.test(l));
    await db.ask("notify pgrst, 'reload schema'"); /* a API do Supabase passa a enxergar as tabelas */
    C.say('4/4 Comparando com a cópia...');
    verdict(C.differences(copy.picture, await C.look(to, 'destino'), { supabase: true }));
  } finally { db.close(); }
  C.say(`Banco restaurado: ${summary(copy.picture)}. Tudo idêntico.`);
}
async function source(vault, copy) {
  const box = copy.code && await vault.get(copy.code), to = `lks-codigo-${copy.name}.bundle`;
  if (!box) throw new C.Problem('escolha', 'esta cópia não tem o código do projeto');
  try { fs.writeFileSync(to, await C.unlock(box), { flag: 'wx' }); } catch (e) { if (e.code === 'EEXIST') throw new C.Problem('destino', `o arquivo ${to} já existe e não foi tocado`); throw e; }
  C.say(`Código gravado em ${to}. Para abrir: git clone ${to} lks`);
}
async function files(vault, copy) {
  const to = C.store('LKS_SITES'), have = new Set((await to.list()).map((o) => o.key));
  let put = 0, kept = 0;
  const send = async (key, data) => { if (have.has(key)) { kept += 1; return; } await to.put(key, await data()); put += 1; };
  await C.pool(copy.hosting.arquivos, 4, (k) => send(k, () => file(vault, k)));
  /* o endereço só volta depois que todos os arquivos dele já estão lá */
  for (const part of ['sites/', 'assets/', 'hosts/']) await C.pool(Object.keys(copy.hosting.soltos).filter((k) => k.startsWith(part)), 8, (k) => send(k, () => copy.hosting.soltos[k]));
  C.say(`Arquivos dos sites: ${put} devolvidos, ${kept} já existiam e não foram tocados.`);
}

async function main() {
  const [what, name] = process.argv.slice(2);
  if (!['listar', 'conferir', 'banco', 'arquivos', 'codigo'].includes(what)) { C.say('Use: node scripts/backup/restaurar.js listar | conferir | banco | arquivos | codigo [nome da cópia]'); process.exitCode = 1; return; }
  const vault = C.store('LKS_BACKUP');
  if (what === 'listar') { const all = await names(vault); C.say(all.length ? all.join('\n') : 'Nenhuma cópia guardada.'); return; }
  const copy = await open(vault, name);
  C.say(`Cópia: ${copy.name}`);
  try { await (what === 'conferir' ? check(vault, copy) : what === 'banco' ? database(copy) : what === 'codigo' ? source(vault, copy) : files(vault, copy)); } finally { copy.close(); }
  C.say('Concluído.');
}
main().catch((e) => { if (C.env('LKS_BACKUP_DETALHES')) console.error(e); console.error(`NÃO DEU CERTO na etapa ${e.step || 'interno'}: ${e.step ? e.message : 'erro inesperado'}.`); process.exitCode = 1; });
