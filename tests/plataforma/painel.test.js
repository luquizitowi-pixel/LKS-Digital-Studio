'use strict';
/** Porta do painel: segundo fator, tentativas repetidas, código reaproveitado, validade, encerramento e troca de celular. Login real do Supabase (GoTrue). */
const assert = require('assert/strict');
const { start, project } = require('./plataforma');
const { runner, totp } = require('./ambiente');
const real = console.error, logs = [];
console.error = (...a) => { logs.push(a.join(' ')); if (process.env.VERBOSE) real(...a); };

(async () => {
  const L = await start(), { t, end } = runner(), { api, db, mail } = L;
  const see = (who, acao, more) => api(who, 'GET', 'admin', { acao, ...more }), act = (who, acao, more) => api(who, 'POST', 'admin', { acao, ...more });
  const again = () => db.sql("delete from public.lks_rate where key like 'codigo:%'; update public.lks_admins set tries = 0, tries_from = null");
  const gotrue = async (who, method, path, body) => { const r = await fetch(`${db.url}/auth/v1${path}`, { method, headers: { apikey: db.anon, authorization: `Bearer ${who.token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: r.status, json: await r.json().catch(() => null) }; };
  const code = (who, next = 0) => act(who, 'codigo', { codigo: totp(who.secret, next), fator: who.factor });
  const last = () => db.one('select action, result, actor_id, detail from public.lks_audit order by id desc limit 1');
  try {
    const [dona, beto, ana] = await Promise.all(['dona', 'beto', 'ana'].map((n) => db.signUp(`${n}@teste.dev`)));
    db.sql(`insert into public.lks_admins (user_id, role) values ('${dona.id}', 'proprietario'), ('${beto.id}', 'equipe')`);
    const id = (await api(ana, 'POST', 'projetos', { acao: 'salvar', project: project('Padaria') })).json.id;

    await t('primeiro acesso: só a senha não mostra nada, nem a função da pessoa', async () => {
      assert.deepEqual((await see(dona, 'eu')).json, { passo: 'cadastrar' }); assert.equal((await see(dona, 'resumo')).code, 'panel_locked'); assert.equal((await act(dona, 'suspender', { id, motivo: 'teste' })).code, 'panel_locked');
      for (const a of ['codigo_novo', 'codigo']) { assert.equal((await act(null, a)).status, 401); assert.equal((await act(ana, a, { codigo: '123456' })).status, 403, 'cliente não chega nem à tela do código'); }
    });
    await t('cadastra o celular: o desenho e a chave aparecem uma vez, e só o primeiro código certo faz valer', async () => {
      const made = await act(dona, 'codigo_novo'); assert.equal(made.status, 200, made.body.toString()); assert.match(made.json.desenho, /<svg[\s\S]+<\/svg>/); assert.doesNotMatch(made.json.desenho, /<script/i); assert.match(made.json.chave, /^[A-Z2-7]{32}$/); assert.match(made.headers.get('cache-control'), /no-store/);
      const abandoned = made.json; const second = await act(dona, 'codigo_novo'); assert.equal(second.status, 200, 'quem fechou a tela no meio pode recomeçar'); Object.assign(dona, { secret: second.json.chave, factor: second.json.fator });
      assert.equal((await act(dona, 'codigo', { codigo: totp(abandoned.chave), fator: abandoned.fator })).code, 'factor_missing', 'o cadastro abandonado morreu'); assert.equal((await see(dona, 'eu')).json.passo, 'cadastrar');
      again(); const r = await code(dona); assert.equal(r.status, 200, r.body.toString()); assert.equal(r.json.papel, 'proprietario'); dona.token = r.json.sessao.access_token; dona.refresh = r.json.sessao.refresh_token;
      assert.equal((await see(dona, 'resumo')).status, 200); assert.equal(last().action, 'celular_cadastrado'); assert(mail.state.sent.some((m) => m.to.includes('dona@teste.dev') && /Celular cadastrado/.test(m.subject)));
      assert.equal((await act(dona, 'codigo_novo')).code, 'already_enrolled'); await L.panel(beto);
    });
    await t('renovar o login mantém o acesso; entrar de novo pede o código', async () => {
      const r = await fetch(`${db.url}/auth/v1/token?grant_type=refresh_token`, { method: 'POST', headers: { apikey: db.anon, 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: dona.refresh }) }), d = await r.json();
      assert.equal(r.status, 200); dona.token = d.access_token; assert.equal((await see(dona, 'resumo')).status, 200);
      const thief = await db.signIn('dona@teste.dev'); assert.deepEqual((await see(thief, 'eu')).json, { passo: 'codigo' }); assert.equal((await see(thief, 'clientes')).code, 'panel_locked'); assert.equal((await act(thief, 'codigo_novo')).code, 'already_enrolled', 'quem tem só a senha não troca o celular');
    });
    await t('5 códigos errados travam por 15 minutos, mesmo com o certo e em qualquer aparelho', async () => {
      const thief = await db.signIn('beto@teste.dev'), other = await db.signIn('beto@teste.dev'), n = mail.state.sent.length; again();
      const wrong = (i) => String((Number(totp(beto.secret)) + 1000 + i) % 1e6).padStart(6, '0');
      const all = await Promise.all(Array.from({ length: 12 }, (_, i) => act(i % 2 ? thief : other, 'codigo', { codigo: wrong(i) })));
      /* pedidos no mesmo instante para o mesmo celular podem travar um ao outro dentro do login (GoTrue): sai 'unavailable', que também conta como tentativa */
      assert.equal(all.filter((r) => ['wrong_code', 'unavailable'].includes(r.code)).length, 5, all.map((r) => r.code).join()); assert.equal(all.filter((r) => r.code === 'code_locked').length, 7);
      assert.equal((await act(thief, 'codigo', { codigo: totp(beto.secret) })).code, 'code_locked'); assert.equal((await see(thief, 'eu')).json.passo, 'codigo');
      assert.equal((await see(beto, 'projetos')).status, 200, 'quem já estava dentro continua'); const warned = mail.state.sent.slice(n); assert.equal(warned.length, 1, 'um aviso só'); assert.match(warned[0].subject, /Códigos errados/);
      assert.equal(db.sql("select count(*) from public.lks_audit where action='painel_codigo' and result='bloqueado'"), '1');
      db.sql("update public.lks_admins set tries_from = now() - interval '16 minutes'"); const ok = await act(thief, 'codigo', { codigo: totp(beto.secret) }); assert.equal(ok.status, 200, 'depois de 15 minutos volta');
    });
    await t('o mesmo código não serve duas vezes', async () => {
      again(); const early = await db.signIn('dona@teste.dev'), a = await db.signIn('dona@teste.dev'), now = totp(dona.secret);
      assert.equal((await act(a, 'codigo', { codigo: now })).status, 200); assert.equal((await see(early, 'eu')).status, 401, 'confirmar o código derruba os outros logins que estavam só com a senha');
      const b = await db.signIn('dona@teste.dev'); assert.equal((await act(b, 'codigo', { codigo: now })).code, 'code_used'); assert.equal((await see(b, 'eu')).json.passo, 'codigo');
    });
    await t('formato inválido nem conta como tentativa', async () => { again(); const a = await db.signIn('dona@teste.dev'); for (const codigo of [null, '', '12345', '1234567', 'abcdef', { a: 1 }, ['123456', 'x']]) assert.equal((await act(a, 'codigo', { codigo })).code, 'wrong_code'); assert.equal(db.sql(`select tries from public.lks_admins where user_id='${dona.id}'`), '0'); });
    await t('outro celular cadastrado direto no Supabase, por fora da LKS, não abre o painel', async () => {
      again(); const thief = await db.signIn('beto@teste.dev');
      const refused = await gotrue(thief, 'POST', '/factors', { factor_type: 'totp', friendly_name: 'invasor' }); assert.equal(refused.status, 403, 'o Supabase exige o código para cadastrar outro');
      /* mesmo com o login já confirmado, o segundo aparelho não vale */
      const extra = (await gotrue(beto, 'POST', '/factors', { factor_type: 'totp', friendly_name: 'invasor' })).json; assert(extra && extra.totp, JSON.stringify(extra));
      const r = await act(thief, 'codigo', { codigo: totp(extra.totp.secret), fator: extra.id }); assert.equal(r.code, 'wrong_code'); assert.equal((await see(thief, 'eu')).json.passo, 'codigo');
    });
    await t('o acesso vence com 12 horas ou 30 minutos parado', async () => {
      const age = (col, v) => db.sql(`update public.lks_panel_sessions set ${col} = now() - interval '${v}'`);
      age('seen_at', '29 minutes'); assert.equal((await see(dona, 'resumo')).status, 200); assert.equal(db.sql("select count(*) from public.lks_panel_sessions where seen_at > now() - interval '5 seconds'"), '1', 'usar renova');
      age('seen_at', '31 minutes'); assert.equal((await see(dona, 'resumo')).code, 'panel_locked'); assert.equal((await see(dona, 'eu')).json.passo, 'codigo');
      await L.panel(dona); assert.equal((await see(dona, 'resumo')).status, 200); age('opened_at', '12 hours'); assert.equal((await see(dona, 'resumo')).code, 'panel_locked'); await L.panel(dona); await L.panel(beto);
    });
    await t('ação crítica pede código recente; consulta não', async () => {
      const recent = (v) => db.sql(`update public.lks_panel_sessions set confirmed_at = now() - interval '${v}'`); recent('11 minutes');
      assert.equal((await see(dona, 'projetos')).status, 200);
      for (const a of ['suspender', 'despublicar', 'equipe_mudar', 'equipe_celular', 'ia_mudar', 'acesso_encerrar']) assert.equal((await act(dona, a, { id, motivo: 'teste', email: 'beto@teste.dev', papel: null })).code, 'confirm_required', a);
      assert.equal(db.sql('select count(*) from public.lks_admins'), '2'); assert.notEqual(L.site(id).status, 'suspenso');
      await L.panel(dona); assert.equal((await act(dona, 'suspender', { id, motivo: 'teste de suspensão' })).status, 200); assert.equal((await act(dona, 'reativar', { id })).status, 200); recent('9 minutes'); assert.equal((await act(dona, 'ia_mudar', { regras: { month_usd: 4 } })).json.config.month_usd, 4);
    });
    await t('encerrar um acesso vale na hora; cada um encerra os seus e o proprietário todos', async () => {
      await L.panel(beto); await L.panel(dona); const mine = (await see(beto, 'acessos')).json.acessos, all = (await see(dona, 'acessos')).json.acessos;
      assert(mine.length && mine.every((s) => s.email === 'beto@teste.dev')); assert(all.some((s) => s.email === 'beto@teste.dev') && all.filter((s) => s.este).length === 1); const target = mine.find((s) => s.este), hers = all.find((s) => s.este);
      assert.equal((await act(beto, 'acesso_encerrar', { id: hers.id })).status, 404); assert.equal((await act(dona, 'acesso_encerrar', { id: target.id })).status, 200);
      assert.equal((await see(beto, 'projetos')).code, 'panel_locked'); again(); assert.equal((await code(beto)).code, 'login_required', 'encerrado não reabre com o mesmo login');
      Object.assign(beto, await db.signIn('beto@teste.dev')); await L.panel(beto); assert.equal((await see(beto, 'projetos')).status, 200);
    });
    await t('sair de todos os aparelhos derruba o login e o painel na hora', async () => {
      const a = await db.signIn('ana@teste.dev'), b = await db.signIn('ana@teste.dev'); assert.equal((await api(b, 'GET', 'projetos', { acao: 'listar' })).status, 200);
      assert((await gotrue(a, 'POST', '/logout?scope=global')).status < 300); for (const who of [a, b, ana]) assert.equal((await api(who, 'GET', 'projetos', { acao: 'listar' })).status, 401); Object.assign(ana, await db.signIn('ana@teste.dev'));
    });
    await t('celular perdido: o proprietário zera, os acessos caem e a pessoa cadastra outro', async () => {
      await L.panel(dona); assert.equal((await act(dona, 'equipe_celular', { email: 'ninguem@teste.dev' })).code, 'person_not_found'); const old = beto.secret, r = await act(dona, 'equipe_celular', { email: ' Beto@teste.dev' });
      assert.equal(r.status, 200, r.body.toString()); assert.equal(r.json.equipe.find((p) => p.email === 'beto@teste.dev').celular_em, null); assert.equal(last().action, 'celular_zerado'); assert.equal(db.sql(`select count(*) from auth.mfa_factors where user_id='${beto.id}'`), '0');
      assert.notEqual((await see(beto, 'projetos')).status, 200); const now = await db.signIn('beto@teste.dev'); assert.equal((await see(now, 'eu')).json.passo, 'cadastrar'); await L.panel(now); assert.notEqual(now.secret, old); assert.equal((await see(now, 'projetos')).status, 200); Object.assign(beto, now);
    });
    await t('único proprietário sem celular: o comando do guia de segurança devolve o painel', async () => {
      const [, sql] = /```sql\n([\s\S]+?)```/.exec(require('fs').readFileSync(`${__dirname}/../../docs/plataforma/SEGURANCA.md`, 'utf8')), old = dona.secret;
      db.sql(sql.replaceAll('SEU-EMAIL', 'dona@teste.dev')); assert.notEqual((await see(dona, 'resumo')).status, 200, 'o acesso antigo cai');
      const now = await db.signIn('dona@teste.dev'); assert.equal((await see(now, 'eu')).json.passo, 'cadastrar'); await L.panel(now); assert.notEqual(now.secret, old); assert.equal((await see(now, 'resumo')).status, 200); Object.assign(dona, now);
    });
    await t('quem sai da equipe perde o painel na hora, mesmo com o acesso aberto', async () => {
      assert.equal((await act(dona, 'equipe_mudar', { email: 'beto@teste.dev', papel: null })).status, 200); assert.equal((await see(beto, 'projetos')).code, 'forbidden'); assert.equal(db.sql(`select count(*) from public.lks_panel_sessions where user_id='${beto.id}'`), '0');
    });
    await t('nem com o token direto no banco alguém abre, lê ou encerra acessos', async () => {
      for (const who of [null, ana, dona]) {
        assert((await db.rest(who && who.token, 'GET', 'lks_panel_sessions')).status >= 400);
        for (const [fn, args] of [['lks_panel_open', { p_user: dona.id, p_session: dona.id, p_factor: dona.id, p_device: '' }], ['lks_panel_reset', { p_actor: dona.id, p_email: 'dona@teste.dev' }], ['lks_panel_end', { p_actor: dona.id, p_session: dona.id }], ['lks_panel_state', { p_user: dona.id, p_session: dona.id }], ['lks_panel_try', { p_user: dona.id }]]) assert((await db.rest(who && who.token, 'POST', `rpc/${fn}`, args)).status >= 400, fn);
      }
      assert((await db.rest(db.service, 'PATCH', `lks_panel_sessions?user_id=eq.${dona.id}`, { ended_at: null })).status >= 400);
    });
    await t('Supabase fora do ar: o painel fecha, não abre', async () => {
      const url = process.env.SUPABASE_URL; process.env.SUPABASE_URL = 'http://127.0.0.1:1'; assert.equal((await see(dona, 'resumo')).status, 503); process.env.SUPABASE_URL = url;
      db.sql("alter function public.lks_panel_state rename to lks_x; notify pgrst, 'reload schema'"); await new Promise((r) => { setTimeout(r, 400); }); assert.equal((await see(dona, 'resumo')).status, 503); db.sql("alter function public.lks_x rename to lks_panel_state; notify pgrst, 'reload schema'");
    });
    await t('nenhum código, chave ou token nos registros e na auditoria', async () => { const text = logs.join('\n') + db.sql('select detail from public.lks_audit') + db.sql('select key from public.lks_rate'); for (const s of [dona.secret, dona.token, dona.refresh, totp(dona.secret)]) assert(!text.includes(s)); });
  } finally { await L.stop(); }
  end();
  setTimeout(() => process.exit(), 200).unref();
})().catch((e) => { real(e); process.exit(1); });
