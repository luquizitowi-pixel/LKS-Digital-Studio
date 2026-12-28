'use strict';
/** Regras do banco: isolamento entre clientes, limites, versões e permissões. Usa os serviços reais de ambiente.js. */
const assert = require('assert/strict');
const { start, runner } = require('./ambiente');

(async () => {
  const db = await start(), { t, end } = runner();
  try {
    const [ana, bia] = await Promise.all([db.signUp('ana@teste.dev'), db.signUp('bia@teste.dev')]);
    const rpc = (who, name, args) => db.rest(who && who.token, 'POST', `rpc/${name}`, args);
    const save = (who, title, data, extra) => rpc(who, 'lks_save_project', { p_project: null, p_title: title, p_business: '', p_data: data, ...extra });
    const error = (r, code) => assert.equal(r.data && r.data.message, code, JSON.stringify(r));
    let id;

    await t('conta nova cria o perfil', async () => assert.equal(db.one(`select display_name from public.profiles where id='${ana.id}'`).display_name, 'ana'));
    await t('cria projeto com versão 1 e situação "não publicado"', async () => {
      const r = await save(ana, 'Padaria', { a: 1 });
      assert.equal(r.status, 200, JSON.stringify(r.data)); id = r.data.id; assert.equal(r.data.version, 1);
      const site = (await db.rest(ana.token, 'GET', `lks_sites?select=status,slug,plan&project_id=eq.${id}`)).data;
      assert.deepEqual(site, [{ status: 'nao_publicado', slug: null, plan: null }]);
    });
    await t('quem não entrou não vê nem grava nada', async () => {
      assert((await db.rest(null, 'GET', 'lks_projects')).status >= 400);
      assert((await save(null, 'X', {})).status >= 400);
    });
    await t('cliente não vê projeto, versão, situação ou foto de outro', async () => {
      db.sql(`insert into public.lks_assets values ('${id}', repeat('a',64)||'.jpg', '${ana.id}', 'image/jpeg', 10, now())`);
      for (const table of ['lks_projects', 'lks_project_versions', 'lks_assets']) {
        assert.equal((await db.rest(ana.token, 'GET', table)).data.length, 1, table);
        assert.deepEqual((await db.rest(bia.token, 'GET', table)).data, [], table);
      }
      assert.deepEqual((await db.rest(bia.token, 'GET', 'lks_sites?select=status')).data, []);
    });
    await t('cliente não altera, apaga, recupera nem renomeia projeto de outro', async () => {
      error(await rpc(bia, 'lks_save_project', { p_project: id, p_title: 'Roubado', p_business: '', p_data: {} }), 'not_found');
      error(await rpc(bia, 'lks_delete_project', { p_project: id }), 'not_found');
      error(await rpc(bia, 'lks_rename_project', { p_project: id, p_name: 'x' }), 'not_found');
      error(await rpc(bia, 'lks_restore_version', { p_project: id, p_version: 1 }), 'not_found');
      const mine = await rpc(ana, 'lks_second_step', { p_user: ana.id }), other = await rpc(bia, 'lks_second_step', { p_user: ana.id });
      assert.equal(mine.data, true); assert.equal(other.data, false, 'a confirmação de uma conta não responde sobre outra');
      assert.equal(db.one(`select title from public.lks_projects where id='${id}'`).title, 'Padaria');
    });
    await t('depois de sair, o acesso antigo não lê nem grava, nem direto no banco; os outros aparelhos continuam', async () => {
      const one = await db.signIn('ana@teste.dev'), two = await db.signIn('ana@teste.dev'), read = async (w) => (await db.rest(w.token, 'GET', 'lks_projects')).data.length;
      assert.equal(await read(one), 1); const out = await fetch(`${db.url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: db.anon, Authorization: `Bearer ${one.token}` } }); assert.equal(out.status, 204);
      assert.equal(await read(one), 0); assert.deepEqual((await db.rest(one.token, 'GET', 'profiles')).data, []); assert.equal((await rpc(one, 'lks_second_step', { p_user: ana.id })).data, false);
      error(await rpc(one, 'lks_rename_project', { p_project: id, p_name: 'Depois de sair' }), 'code_required');
      assert.equal(await read(two), 1); assert.equal(await read(ana), 1);
    });
    await t('gravação direta nas tabelas é recusada, até nas próprias linhas', async () => {
      for (const [m, where, body] of [['PATCH', `lks_sites?project_id=eq.${id}`, { status: 'publicado' }], ['PATCH', `lks_projects?id=eq.${id}`, { title: 'x' }], ['DELETE', `lks_projects?id=eq.${id}`],
        ['POST', 'lks_projects', { user_id: ana.id, title: 'x', project_data: {}, theme: 'light' }], ['POST', 'lks_admins', { user_id: ana.id }], ['DELETE', `lks_project_versions?project_id=eq.${id}`]]) {
        const r = await db.rest(ana.token, m, where, body); assert(r.status === 401 || r.status === 403, `${m} ${where} ${r.status}`);
      }
      for (const table of ['lks_admins', 'lks_audit', 'lks_rate', 'lks_cleanup', 'lks_slug_hold', 'lks_sites?select=storage_key']) assert.equal((await db.rest(ana.token, 'GET', table)).status, 403, table);
    });
    await t('funções do servidor não podem ser chamadas pelo navegador', async () => {
      const open = db.sql(`select p.proname from pg_proc p where p.pronamespace='public'::regnamespace
        and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) order by 1`).split('\n');
      assert.deepEqual(open, ['lks_delete_project', 'lks_recover_project', 'lks_rename_project', 'lks_restore_version', 'lks_save_project', 'lks_second_step']);
      assert.equal(db.sql(`select count(*) from pg_proc p where p.pronamespace='public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')`), '0');
      assert.equal(db.sql(`select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity`), '0');
      assert.equal(db.sql(`select count(*) from pg_proc p where p.pronamespace='public'::regnamespace and proconfig is null`), '0', 'função sem search_path');
    });
    await t('salvar igual não cria versão; salvar diferente cria', async () => {
      assert.equal((await rpc(ana, 'lks_save_project', { p_project: id, p_title: 'Padaria', p_business: '', p_data: { a: 1 } })).data.saved, false);
      assert.equal((await rpc(ana, 'lks_save_project', { p_project: id, p_title: 'Padaria', p_business: '', p_data: { a: 2 } })).data.version, 2);
    });
    await t('aparelho desatualizado não sobrescreve', async () => error(await rpc(ana, 'lks_save_project', { p_project: id, p_title: 'Padaria', p_business: '', p_data: { a: 9 }, p_base: 1 }), 'conflict'));
    await t('voltar versão cria uma nova e guarda o histórico', async () => {
      assert.equal((await rpc(ana, 'lks_restore_version', { p_project: id, p_version: 1 })).data.version, 3);
      assert.deepEqual(db.one(`select project_data d, current_version v from public.lks_projects where id='${id}'`), { d: { a: 1 }, v: 3 });
      assert.equal(db.sql(`select count(*) from public.lks_project_versions where project_id='${id}'`), '3');
      error(await rpc(ana, 'lks_restore_version', { p_project: id, p_version: 77 }), 'version_not_found');
    });
    await t('guarda 50 versões e nunca apaga a que está no ar', async () => {
      db.sql(`update public.lks_sites set live_version = 2 where project_id='${id}'`);
      for (let i = 0; i < 52; i++) await rpc(ana, 'lks_save_project', { p_project: id, p_title: 'Padaria', p_business: '', p_data: { n: i } });
      const rows = db.sql(`select version_number from public.lks_project_versions where project_id='${id}' order by 1`).split('\n').map(Number);
      assert.equal(rows.length, 51); assert.equal(rows[0], 2);
    });
    await t('limites: 20 projetos por conta (mesmo em pedidos simultâneos), título e tamanho', async () => {
      const all = await Promise.all(Array.from({ length: 24 }, (_, i) => save(bia, `P${i}`, { i })));
      assert.equal(all.filter((r) => r.status === 200).length, 20); assert.equal(all.find((r) => r.status !== 200).data.message, 'too_many_projects');
      assert.equal((await rpc(ana, 'lks_save_project', { p_project: id, p_title: 'x'.repeat(101), p_business: '', p_data: {} })).status, 400);
      assert.equal((await rpc(ana, 'lks_save_project', { p_project: id, p_title: 'x', p_business: '', p_data: { x: 'y'.repeat(300001) } })).status, 400);
      error(await save(ana, 'x', [1]), 'invalid_project');
    });
    await t('fotos: dono, limite por projeto e por conta', async () => {
      const service = { token: db.service }, add = (owner, n, bytes) => rpc(service, 'lks_add_asset', { p_owner: owner.id, p_project: id, p_name: `${String(n).padStart(64, '0')}.png`, p_mime: 'image/png', p_bytes: bytes });
      error(await add(bia, 1, 10), 'not_found');
      assert.equal((await add(ana, 1, 3000000)).status, 200); assert.equal((await add(ana, 1, 3000000)).status, 200);
      const all = await Promise.all(Array.from({ length: 20 }, (_, i) => add(ana, i + 2, 3000000)));
      assert(all.some((r) => r.data && r.data.message === 'storage_full'));
      assert(Number(db.sql(`select sum(bytes) from public.lks_assets where project_id='${id}'`)) <= 41943040);
    });
    await t('situação só muda pelos caminhos permitidos', async () => {
      const set = (s) => db.sql(`update public.lks_sites set status='${s}' where project_id='${id}'`);
      assert.throws(() => set('publicado'), /invalid_transition/); assert.throws(() => set('preparando'), /invalid_transition/);
      const before = db.one(`select rev from public.lks_sites where project_id='${id}'`).rev;
      for (const s of ['aguardando_pagamento', 'pago', 'aguardando_processamento', 'preparando', 'publicando', 'verificando', 'publicado', 'suspenso']) set(s);
      assert.throws(() => set('aguardando_processamento'), /invalid_transition/);
      assert.equal(db.one(`select rev from public.lks_sites where project_id='${id}'`).rev, before + 8);
    });
    await t('excluir pede recuperação possível e não tira a suspensão', async () => {
      assert.equal((await rpc(ana, 'lks_delete_project', { p_project: id })).status, 204);
      error(await rpc(ana, 'lks_save_project', { p_project: id, p_title: 'x', p_business: '', p_data: {} }), 'not_found');
      error(await rpc(bia, 'lks_recover_project', { p_project: id }), 'not_found');
      assert.equal((await rpc(ana, 'lks_recover_project', { p_project: id })).status, 204);
      assert.equal(db.one(`select status from public.lks_sites where project_id='${id}'`).status, 'suspenso');
    });
    await t('apagar de vez anota a limpeza e guarda o endereço por 90 dias', async () => {
      db.sql(`update public.lks_sites set slug='padaria-da-ana' where project_id='${id}'; delete from public.lks_projects where id='${id}'`);
      assert.equal(db.sql('select string_agg(kind, \',\' order by kind) from public.lks_cleanup'), 'host,site');
      assert.equal(db.one('select slug, owner_id from public.lks_slug_hold').owner_id, ana.id);
    });
    await t('auditoria não pode ser alterada nem apagada', async () => {
      assert(Number(db.sql('select count(*) from public.lks_audit')) >= 2);
      assert.throws(() => db.sql("update public.lks_audit set result='x'"), /append_only/); assert.throws(() => db.sql('delete from public.lks_audit'), /append_only/);
    });
    await t('limite de uso vale para pedidos simultâneos', async () => {
      const all = await Promise.all(Array.from({ length: 12 }, () => rpc({ token: db.service }, 'lks_hit', { p_key: 'k', p_max: 5, p_seconds: 60 })));
      assert.equal(all.filter((r) => r.data === true).length, 5);
    });
  } finally { await db.stop(); }
  end();
})().catch((e) => { console.error(e); process.exit(1); });
