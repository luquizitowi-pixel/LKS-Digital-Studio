'use strict';
/** Separação entre contas, painel da equipe, medição de consumo e segredos. Percorre tudo o que existe, para uma tabela ou função nova não ficar de fora. */
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { start, project, ROOT } = require('./plataforma');
const { runner, freePort } = require('./ambiente');
const mock = require('../mock-upstream');
const logs = [], real = { log: console.log, error: console.error };
console.error = (...a) => { logs.push(a.join(' ')); if (process.env.VERBOSE) real.error(...a); };

(async () => {
  const ai = await freePort(), { server: aiServer } = await mock.start(ai);
  Object.assign(process.env, { ANTHROPIC_API_KEY: 'chave-de-teste', ANTHROPIC_API_URL: `http://localhost:${ai}/v1/messages` });
  const L = await start(), { t, end } = runner(), { api, db } = L;
  try {
    const [ana, bia, equipe] = await Promise.all(['ana', 'bia', 'equipe'].map((n) => db.signUp(`${n}@teste.dev`)));
    const id = (await api(ana, 'POST', 'projetos', { acao: 'salvar', project: project('Padaria') })).json.id;
    const GET = ['resumo', 'projetos', 'clientes', 'projeto', 'pagamentos', 'publicacoes', 'dominios', 'eventos'], POST = ['suspender', 'reativar', 'despublicar', 'tentar_de_novo', 'conferir_pagamento'];
    const adm = (acao, extra) => api(equipe, 'POST', 'admin', { acao, id, motivo: 'motivo de teste', ...extra });
    const audit = () => db.one('select action, result, actor_kind, actor_id, detail from public.lks_audit order by id desc limit 1');

    await t('todas as tabelas da plataforma têm RLS ligada', async () => {
      assert.equal(db.sql("select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity"), '0');
      assert(Number(db.sql("select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r'")) >= 14);
    });
    await t('visitante não lê nem grava nada; cliente só lê', async () => {
      const grants = db.sql("select string_agg(distinct grantee||':'||table_name||':'||privilege_type, ' ') from information_schema.role_table_grants where table_schema='public' and table_name like 'lks\\_%' and grantee in ('anon','PUBLIC') or (table_schema='public' and table_name like 'lks\\_%' and grantee='authenticated' and privilege_type<>'SELECT')");
      assert.equal(grants, '');
    });
    await t('toda leitura do cliente passa pelo dono da linha', async () => {
      const readable = db.sql("select string_agg(c.relname, ' ' order by c.relname) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname like 'lks\\_%' and has_any_column_privilege('authenticated', c.oid, 'SELECT')").split(' ');
      const policies = JSON.parse(db.sql("select json_object_agg(tablename, qual) from pg_policies where schemaname='public' and tablename like 'lks\\_%' and cmd in ('SELECT','ALL')"));
      for (const table of readable) assert.match(policies[table], /auth\.uid\(\)/, table); assert.deepEqual(readable, ['lks_assets', 'lks_deployments', 'lks_domain_holders', 'lks_domains', 'lks_orders', 'lks_products', 'lks_project_versions', 'lks_projects', 'lks_requests', 'lks_reviews', 'lks_shop_items', 'lks_shop_orders', 'lks_sites', 'lks_stores', 'lks_subscriptions']);
    });
    await t('o navegador só alcança as 5 funções do cliente e a regra das duas etapas', async () => {
      const list = (role) => db.sql(`select coalesce(string_agg(p.proname, ' ' order by p.proname),'') from pg_proc p where p.pronamespace='public'::regnamespace and has_function_privilege('${role}', p.oid, 'EXECUTE')`);
      assert.equal(list('anon'), ''); assert.equal(list('authenticated'), 'lks_delete_project lks_recover_project lks_rename_project lks_restore_version lks_save_project lks_second_step');
    });
    await t('funções com poder do dono têm caminho de busca fixo', async () => assert.equal(db.sql("select count(*) from pg_proc where pronamespace='public'::regnamespace and prosecdef and not coalesce(array_to_string(proconfig, ','),'') like '%search_path=%'"), '0'));
    await t('painel: visitante e cliente são barrados em todas as ações', async () => {
      for (const a of GET) { assert.equal((await api(null, 'GET', 'admin', { acao: a, id })).status, 401, a); assert.equal((await api(ana, 'GET', 'admin', { acao: a, id })).status, 403, a); }
      for (const a of POST) { assert.equal((await api(null, 'POST', 'admin', { acao: a, id })).status, 401, a); assert.equal((await api(ana, 'POST', 'admin', { acao: a, id, motivo: 'teste' })).status, 403, a); }
      assert.equal(audit().result, 'negado'); assert.equal((await db.rest(ana.token, 'POST', 'lks_admins', { user_id: ana.id })).status, 403); assert.equal((await db.rest(ana.token, 'GET', 'lks_admins')).status, 403); assert.equal(L.site(id).status, 'nao_publicado');
    });
    db.sql(`insert into public.lks_admins (user_id) values ('${equipe.id}')`);
    await t('painel: estar na equipe não basta, sem o código do celular nada abre', async () => {
      for (const a of GET) assert.equal((await api(equipe, 'GET', 'admin', { acao: a, id })).code, 'panel_locked', a);
      for (const a of POST) assert.equal((await adm(a)).code, 'panel_locked', a);
      assert.equal(L.site(id).status, 'nao_publicado'); await L.panel(equipe);
    });
    await t('painel: a equipe consulta tudo, e nada sigiloso aparece', async () => {
      for (const a of GET) { const r = await api(equipe, 'GET', 'admin', { acao: a, id }); assert.equal(r.status, 200, a + r.body); assert.doesNotMatch(r.body.toString(), /storage_key|"lease"|"token"|project_data|encrypted_password/, a); }
      const found = async (busca) => (await api(equipe, 'GET', 'admin', { acao: 'projetos', busca })).json.total; assert.equal(await found('ANA@teste'), 1); assert.equal(await found(id), 1); assert.equal(await found("' or 1=1 --"), 0); assert.equal(await found('%'), 0);
      assert.equal((await api(equipe, 'GET', 'admin', { acao: 'projeto', id: ana.id })).status, 404); assert.equal((await api(equipe, 'GET', 'admin', { acao: 'pagamentos', situacao: 'x&select=*' })).status, 200);
    });
    await t('painel: ação recusada também fica na auditoria, com quem e por quê', async () => {
      assert.equal((await adm('tentar_de_novo')).code, 'payment_required'); let e = audit(); assert.deepEqual([e.action, e.result, e.actor_kind, e.actor_id, e.detail.motivo], ['publicacao_pedida', 'recusado', 'equipe', equipe.id, 'payment_required']);
      assert.equal((await adm('suspender', { motivo: ' ' })).code, 'reason_required'); assert.equal((await adm('reativar')).status, 409);
    });
    await t('painel: suspender, reativar, publicar de novo e despublicar', async () => {
      await api(ana, 'POST', 'publicacao', { acao: 'endereco', id, nome: 'padaria-ana' }); L.pay(id); let r = await adm('tentar_de_novo'); assert.equal(r.status, 200, r.body.toString()); await L.queue(); assert.equal(L.site(id).status, 'publicado');
      r = await adm('suspender'); assert.equal(r.json.site.status, 'suspenso'); assert.equal((await api(ana, 'POST', 'publicacao', { acao: 'publicar', id })).status, 409); assert.equal(audit().detail.motivo, 'motivo de teste');
      assert.equal((await adm('reativar')).json.site.status, 'publicado'); assert.equal((await adm('despublicar')).json.site.status, 'despublicado'); assert.equal(audit().action, 'despublicar');
      assert.equal((await api(ana, 'POST', 'publicacao', { acao: 'publicar', id })).status, 200); await L.queue();
    });
    await t('uso da IA fica no banco, por dia e por recurso, sem o texto do cliente', async () => {
      const body = { step: 'edit', request: 'deixe azul segredo-do-cliente', said: '', project: project('Padaria') };
      const r = await fetch(`http://localhost:${L.port}/api/builder`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); assert.equal(r.status, 200, await r.text());
      const row = db.one('select * from public.lks_ai_daily'); assert.equal(row.calls, 1); assert.equal(row.input_tokens, 2000); assert(Number(row.usd) > 0); assert.doesNotMatch(JSON.stringify(row), /segredo/);
      const s = (await api(equipe, 'GET', 'admin', { acao: 'resumo' })).json; assert.equal(s.medidos.ia_chamadas, 1); assert(s.estimados.total_usd > 0 && s.estimados.total_usd < 1); assert.equal(s.gratis.length, 5); assert(s.gratis[1].usado > 0 && s.gratis[2].usado > 0); assert.equal(s.lojas.abertas, 0);
    });
    await t('custo: conta conferida à mão', async () => {
      const { report } = require('../../api/_lib/custos'), m = { acessos: 12e6, bytes: 0, publicacoes: 0, falhas: 0, arquivos_enviados: 0, recebido_centavos: 17480, por_meio: { bank_transfer: 10000, credit_card: 7480 }, ia: { chamadas: 1, entrada: 0, saida: 0, usd: 1.5 }, fotos_bytes: 20e9, publicados_bytes: 10e9, banco_bytes: 0, projetos: 0, no_ar: 0, suspensos: 0, clientes: 0, dominios: 150 };
      const e = report(m).estimados; /* serviços grátis custam zero; IA 1,50; taxa: 100,00 x 0,99% + 74,80 x 4,99% = 4,72 */
      assert.deepEqual(e.servicos.map((x) => x.usd), [0, 0, 0, 1.5]); assert.equal(e.total_usd, 1.5); assert.equal(e.taxa_pagamento_centavos, 472);
      const free = require('../../api/_lib/custos').free({ acessos_hoje: 85000, banco_bytes: 262144000, emails_hoje: 5, emails_mes: 300 }, { used: 47185920, max: 471859200 }); assert.deepEqual(free.map((f) => f.parte), [85, 10, 50, 5, 10]);
      assert.equal(require('../../api/_lib/custos').free({ acessos_hoje: 0, banco_bytes: 0, emails_hoje: 0, emails_mes: 0 }, null)[1].usado, null, 'hospedagem sem resposta não vira zero');
    });
    await t('limite por minuto protege a API', async () => { const all = await Promise.all(Array.from({ length: 130 }, () => api(bia, 'GET', 'projetos', { acao: 'listar' }))); assert(all.some((r) => r.status === 429) && all.some((r) => r.status === 200)); });
    await t('página publicada: política fechada, sem scripts de fora nem moldura', async () => {
      const page = await L.visit(L.host('padaria-ana')); assert.equal(page.status, 200); const csp = page.headers['content-security-policy']; assert.match(csp, /default-src 'none'|default-src 'self'/); assert.match(csp, /script-src 'self'/); assert.doesNotMatch(csp, /unsafe|\*(?!\.)/); assert.match(csp, /frame-ancestors 'none'/); assert.equal(page.headers['x-content-type-options'], 'nosniff'); assert(!page.headers['set-cookie']);
      for (const p of ['/../hosts/x.json', '/%2e%2e/hosts', '/_lks/usage/2026-01-01', '//evil.com', '/%00', '/assets/../../x']) assert.notEqual((await L.visit(L.host('padaria-ana'), p)).status, 200, p);
    });
    await t('nenhum segredo no navegador, nos registros ou no repositório', async () => {
      const secrets = ['LKS_HOSTING_TOKEN', 'LKS_CRON_SECRET', 'SUPABASE_SERVICE_ROLE_KEY', 'MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'LKS_CF_API_TOKEN'];
      const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter((f) => f && fs.existsSync(path.join(ROOT, f)));
      for (const f of files.filter((f) => /^(js|css)\/|\.html$/.test(f))) { const text = fs.readFileSync(path.join(ROOT, f), 'utf8'); for (const s of secrets) assert(!text.includes(s), `${f}: ${s}`); }
      for (const f of files.filter((f) => /\.(js|mjs|json|md|sql|sh|html|example)$/.test(f))) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), 'utf8'), /sk-ant-api\d\d-[\w-]{20}|sb_secret_[\w-]{20}|APP_USR-\d{10}/, f);
      const out = logs.join('\n'); for (const s of secrets) assert(!out.includes(process.env[s]), s); for (const u of [ana, bia, equipe]) assert(!out.includes(u.token) && !out.includes('@teste.dev'));
    });
  } finally { await L.stop(); aiServer.closeAllConnections(); aiServer.close(); }
  end();
})().catch((e) => { real.error(e); process.exit(1); });
