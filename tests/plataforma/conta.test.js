'use strict';
/** Minha conta: perfil, preferências, avisos, e-mail de contato, acessos, duas etapas e cópia dos dados. Banco e login reais; e-mail e pagamento simulados. */
const assert = require('assert/strict');
const { start, project, png } = require('./plataforma');
const { runner, totp } = require('./ambiente');
const real = console.error, logs = [];
console.error = (...a) => { logs.push(a.join(' ')); if (process.env.VERBOSE) real(...a); };

(async () => {
  const L = await start(), { t, end } = runner(), { api, db, mp, mail } = L;
  try {
    const [ana, bia] = await Promise.all(['ana', 'bia'].map((n) => db.signUp(`${n}@teste.dev`)));
    const ok = (r) => { assert.equal(r.status, 200, r.body.toString()); return r.json; };
    const ver = async (who) => ok(await api(who, 'GET', 'conta', { acao: 'ver' })), post = (who, acao, more) => api(who, 'POST', 'conta', { acao, ...more });
    const auth = async (who, path, method = 'POST', body = {}) => { const r = await fetch(`${db.url}/auth/v1${path}`, { method, headers: { apikey: db.anon, Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); };

    await t('visitante não vê nem muda nada', async () => {
      for (const a of ['ver', 'exportar']) assert.equal((await api(null, 'GET', 'conta', { acao: a })).status, 401, a);
      for (const a of ['perfil', 'foto', 'preferencias', 'avisar', 'avisos_lidos', 'avisos_limpar', 'acesso_encerrar', 'contato_pedir', 'contato_confirmar', 'contato_tirar', 'duas_etapas']) assert.equal((await post(null, a)).status, 401, a);
      assert.equal((await post(ana, 'constructor')).status, 400);
    });
    await t('conta nova: tudo zerado e verdadeiro', async () => {
      const a = await ver(ana); assert.equal(a.email, 'ana@teste.dev'); assert.equal(a.email_confirmado, true); assert.equal(a.duas_etapas, false); assert.equal(a.tem_senha, true);
      assert.deepEqual([a.projetos, a.pedidos, a.avisos, a.assinaturas, a.dominios, a.solicitacoes], [[], [], [], [], [], []]); assert.equal(a.foto, null); assert.equal(a.novidades, null); assert(Date.parse(a.criada) > 0);
    });
    await t('perfil: grava, limpa, confere e não mistura contas', async () => {
      const a = ok(await post(ana, 'perfil', { nome: ' Ana  <b>Sol ', nome_completo: 'Ana Maria Sol', telefone: '(14) 99999-0000', empresa: 'Sol Ltda', nome_comercial: 'Padaria Sol', pais: 'Brasil', estado: 'SP', cidade: 'Bauru', fuso: 'America/Sao_Paulo', user_id: bia.id, two_step: true }));
      assert.deepEqual(a.perfil, { display_name: 'Ana b Sol', full_name: 'Ana Maria Sol', phone: '14999990000', company: 'Sol Ltda', trade_name: 'Padaria Sol', country: 'Brasil', state: 'SP', city: 'Bauru', timezone: 'America/Sao_Paulo' });
      assert.equal(a.duas_etapas, false); assert.equal((await ver(bia)).perfil.full_name, '');
      assert.equal((await post(ana, 'perfil', { nome: ' ' })).code, 'name_required'); assert.equal((await post(ana, 'perfil', { nome: 'A', telefone: '12' })).code, 'invalid_phone'); assert.equal((await post(ana, 'perfil', { nome: 'A', fuso: 'Marte/Base' })).code, 'invalid_zone');
      assert.equal((await ver(ana)).perfil.city, 'Bauru', 'erro não apaga o que já estava salvo');
      assert.equal(ok(await post(ana, 'perfil', { nome: 'Ana Sol', cidade: 'Bauru' })).perfil.phone, '', 'tudo menos o nome pode ficar vazio');
    });
    await t('foto: só imagem de verdade e pequena; dá para tirar', async () => {
      const photo = `data:image/png;base64,${png(200, 10, 10).toString('base64')}`; assert.equal(ok(await post(ana, 'foto', { data: photo })).foto, photo); assert.equal((await ver(bia)).foto, null);
      for (const data of ['data:image/svg+xml;base64,PHN2Zz4=', 'https://exemplo.com/a.png', '', 5, `data:image/png;base64,${Buffer.concat([png(1, 2, 3), Buffer.alloc(120 * 1024)]).toString('base64')}`]) assert.equal((await post(ana, 'foto', { data })).code, 'invalid_photo');
      assert.equal(ok(await post(ana, 'foto', { data: null })).foto, null);
    });
    await t('preferências: só valores conhecidos, e somam sem apagar', async () => {
      ok(await post(ana, 'preferencias', { prefs: { tema: 'claro' } })); ok(await post(ana, 'preferencias', { prefs: { texto: 'grande', invasor: 'x', animacao: 'voar' } }));
      assert.deepEqual((await ver(ana)).preferencias, { tema: 'claro', texto: 'grande' }); assert.equal((await post(ana, 'preferencias', { prefs: { constructor: 'x' } })).code, 'invalid_request'); assert.deepEqual((await ver(bia)).preferencias, {});
    });
    let id;
    await t('projeto, pagamento e publicação aparecem com os números de verdade', async () => {
      id = ok(await api(ana, 'POST', 'projetos', { acao: 'salvar', project: project('Padaria') })).id; ok(await api(ana, 'POST', 'projetos', { acao: 'foto', id, name: 'a.png', data: `data:image/png;base64,${png(1, 2, 3).toString('base64')}` }));
      ok(await api(ana, 'POST', 'publicacao', { acao: 'endereco', id, nome: 'padaria' })); let a = await ver(ana); assert.equal(a.projetos.length, 1); assert.equal(a.projetos[0].no_ar, false); assert.equal(a.projetos[0].fotos, 1); assert(a.projetos[0].bytes > 50); assert.equal(a.projetos[0].paid_until, null);
      const o = ok(await api(ana, 'POST', 'pagamentos', { acao: 'criar', id, plano: 'mensal' })).order; await L.notify(mp.pay(o.id, o.amount_cents / 100)); await L.queue();
      a = await ver(ana); const p = a.projetos[0]; assert.equal(p.no_ar, true); assert.match(p.url, /padaria/); assert.equal(p.plan, 'mensal'); assert(Date.parse(p.paid_until) > Date.now()); assert.equal(a.pedidos[0].status, 'aprovado'); assert.equal(a.pedidos[0].amount_cents, o.amount_cents); assert(a.pedidos[0].payment_id);
      assert.deepEqual(a.avisos.map((n) => n.kind).sort(), ['no_ar', 'pagamento_aprovado']); assert(a.historico.length > 0); assert(!JSON.stringify(a.projetos).includes('storage')); assert.deepEqual((await ver(bia)).avisos, []);
    });
    await t('avisos: marcar como lidos e limpar só os meus', async () => {
      assert(ok(await post(bia, 'avisos_limpar')).avisos.length === 0); assert.equal((await ver(ana)).avisos.length, 2);
      assert(ok(await post(ana, 'avisos_lidos')).avisos.every((n) => n.lido)); assert.deepEqual(ok(await post(ana, 'avisos_limpar')).avisos, []); assert.deepEqual((await ver(ana)).avisos, []);
    });
    await t('avisos por e-mail: o opcional desliga, o essencial não, e a tela recebe os dois', async () => {
      assert.equal((await post(ana, 'avisar', { sites: false })).code, 'invalid_request'); const a = ok(await post(ana, 'avisar', { sites: false, loja: true, dominios: true, novidades: true })); assert.deepEqual(a.email_desligado, ['sites']); assert(a.novidades); assert.equal(ok(await post(ana, 'avisar', { sites: false, loja: true, dominios: true, novidades: true })).novidades, a.novidades, 'a data do aceite não muda sozinha');
      for (const kind of ['no_ar', 'vence']) db.sql(`insert into public.lks_notices (key, kind, audience, project_id) values ('teste:${kind}', '${kind}', 'cliente', '${id}')`);
      assert.equal(db.sql("select string_agg(kind, ' ') from public.lks_notices where key like 'teste:%'"), 'vence'); assert.deepEqual((await ver(ana)).avisos.map((n) => n.kind).sort(), ['no_ar', 'vence']); assert.equal(ok(await post(ana, 'avisar', { sites: true, loja: true, dominios: true, novidades: false })).novidades, null);
    });
    const codeIn = () => /\d{6}/.exec(mail.state.sent.at(-1).subject)[0];
    await t('e-mail de contato: só vale com o código recebido, e passa a receber os avisos', async () => {
      assert.equal((await post(ana, 'contato_pedir', { email: 'errado' })).code, 'invalid_email'); let a = ok(await post(ana, 'contato_pedir', { email: ' Loja@Exemplo.com ' })); assert.equal(a.contato.email, null); assert.equal(a.contato.esperando, 'loja@exemplo.com'); assert.deepEqual(mail.state.sent.at(-1).to, ['loja@exemplo.com']);
      const code = codeIn(); assert(!db.sql('select code_hash from public.lks_accounts').includes(code)); assert.equal((await post(bia, 'contato_confirmar', { codigo: code })).code, 'code_expired'); assert.equal((await post(ana, 'contato_confirmar', { codigo: '000' })).code, 'wrong_code');
      a = ok(await post(ana, 'contato_confirmar', { codigo: code })); assert.equal(a.contato.email, 'loja@exemplo.com'); assert(a.contato.desde); assert.equal(a.email, 'ana@teste.dev', 'o e-mail de entrada não muda'); assert.equal((await post(ana, 'contato_confirmar', { codigo: code })).code, 'code_expired', 'código não serve duas vezes');
      db.sql(`insert into public.lks_notices (key, kind, audience, project_id) values ('teste:contato', 'vence', 'cliente', '${id}')`); await L.queue(); assert.deepEqual(mail.state.sent.at(-1).to, ['loja@exemplo.com']);
      assert.equal(ok(await post(ana, 'contato_tirar')).contato.email, null); ok(await post(ana, 'contato_pedir', { email: 'loja@exemplo.com' })); for (let n = 0; n < 5; n++) assert.equal((await post(ana, 'contato_confirmar', { codigo: 'x' })).code, 'wrong_code');
      assert.equal((await post(ana, 'contato_confirmar', { codigo: codeIn() })).code, 'code_locked'); mail.state.fail = [500, 'application_error']; assert.equal((await post(bia, 'contato_pedir', { email: 'b@exemplo.com' })).code, 'mail_refused'); mail.state.fail = null;
      const k = process.env.RESEND_API_KEY; delete process.env.RESEND_API_KEY; assert.equal((await post(bia, 'contato_pedir', { email: 'b@exemplo.com' })).code, 'mail_off'); assert.equal((await ver(bia)).email_ligado, false); process.env.RESEND_API_KEY = k;
    });
    await t('acessos: mostra os meus, encerra um e avisa sobre um novo', async () => {
      const two = await db.signIn('ana@teste.dev'); db.sql("update auth.users set created_at = now() - interval '1 day' where email = 'ana@teste.dev'"); let a = await ver(ana); assert.equal(a.acessos.length, 2); assert.equal(a.acessos.filter((s) => s.este).length, 1); const other = a.acessos.find((s) => !s.este).id;
      assert(a.avisos.some((n) => n.kind === 'acesso' && n.detail.aparelho)); assert.equal((await ver(ana)).avisos.filter((n) => n.kind === 'acesso').length, a.avisos.filter((n) => n.kind === 'acesso').length, 'o aviso não se repete');
      assert.equal((await post(bia, 'acesso_encerrar', { id: other })).code, 'access_gone'); a = ok(await post(ana, 'acesso_encerrar', { id: other })); assert.equal(a.acessos.length, 1); assert.equal((await api(two, 'GET', 'conta', { acao: 'ver' })).status, 401); assert.equal((await post(ana, 'acesso_encerrar', { id: 'x' })).status, 404);
    });
    await t('cópia dos dados: completa, sem segredos e só a minha', async () => {
      const a = ok(await api(ana, 'GET', 'conta', { acao: 'exportar' })); assert.equal(a.sites.length, 1); assert.equal(a.sites[0].conteudo.title, 'Padaria'); assert.equal(a.conta.pedidos.length, 1); const text = JSON.stringify(a); for (const s of [ana.token, bia.id, 'bia@teste.dev', 'encrypted_password', 'code_hash', 'storage_key']) assert(!text.includes(s), s);
      assert.deepEqual(ok(await api(bia, 'GET', 'conta', { acao: 'exportar' })).sites, []); for (let n = 0; n < 4; n++) ok(await api(bia, 'GET', 'conta', { acao: 'exportar' })); assert.equal((await api(bia, 'GET', 'conta', { acao: 'exportar' })).status, 429);
    });
    await t('duas etapas: com ela ligada, só a senha não abre nada', async () => {
      assert.equal((await post(ana, 'duas_etapas', { ligar: true })).code, 'code_required'); const made = await auth(ana, '/factors', 'POST', { factor_type: 'totp', friendly_name: 'Celular' }); const ch = await auth(ana, `/factors/${made.id}/challenge`), s = await auth(ana, `/factors/${made.id}/verify`, 'POST', { challenge_id: ch.id, code: totp(made.totp.secret) });
      const strong = { ...ana, token: s.access_token }; ok(await post(strong, 'duas_etapas', { ligar: true })); assert.equal((await ver(strong)).duas_etapas, true); const weak = await db.signIn('ana@teste.dev');
      for (const [m, r, d] of [['GET', 'conta', { acao: 'ver' }], ['GET', 'projetos', { acao: 'listar' }], ['GET', 'pagamentos', { acao: 'pedidos', id }], ['POST', 'projetos', { acao: 'conta_encerrar', senha: 'senha-de-teste-1' }], ['POST', 'conta', { acao: 'duas_etapas', ligar: false }]]) assert.equal((await api(weak, m, r, d)).code, 'code_required', `${r} ${d.acao}`);
      for (const table of ['lks_projects', 'lks_sites?select=project_id', 'lks_orders?select=id', 'profiles']) assert.deepEqual((await db.rest(weak.token, 'GET', table)).data, [], `direto no banco: ${table}`); assert(((await db.rest(strong.token, 'GET', 'lks_projects')).data).length === 1);
      for (const [f, b] of [['lks_delete_project', { p_project: id }], ['lks_save_project', { p_project: null, p_title: 'x', p_business: 'x', p_data: {}, p_hash: 'x', p_version: null }]]) assert((await db.rest(weak.token, 'POST', `rpc/${f}`, b)).status >= 400, f); assert.equal(db.sql("select count(*) from public.lks_projects where deleted_at is null"), '1');
      ok(await post(strong, 'duas_etapas', { ligar: false })); assert.equal((await ver(weak)).duas_etapas, false); assert.equal(db.sql(`select count(*) from auth.mfa_factors where user_id='${ana.id}'`), '0');
    });
    await t('o navegador não alcança as tabelas novas', async () => { for (const table of ['lks_accounts', 'lks_inbox']) { assert.equal((await db.rest(ana.token, 'GET', table)).status, 403, table); assert.equal((await db.rest(ana.token, 'POST', table, { user_id: ana.id })).status, 403, table); } assert.equal((await db.rest(ana.token, 'POST', 'rpc/lks_account', { p_user: bia.id })).status, 403); });
    await t('apagar a conta apaga também perfil, avisos e e-mail de contato', async () => { ok(await post(bia, 'perfil', { nome: 'Bia', cidade: 'Lins' })); ok(await api(bia, 'POST', 'projetos', { acao: 'conta_encerrar', senha: 'senha-de-teste-1' })); assert.equal(db.sql(`select count(*) from public.lks_accounts where user_id='${bia.id}'`), '0'); });
    await t('nada sigiloso nos registros', async () => { const text = logs.join('\n') + db.sql('select detail from public.lks_audit'); for (const s of [ana.token, db.service, 'loja@exemplo.com', '14999990000']) assert(!text.includes(s), s.slice(0, 12)); });
  } finally { await L.stop(); }
  end();
})().catch((e) => { real(e); process.exit(1); });
