'use strict';
/** Equipe e permissões, avisos por e-mail (Resend simulada) e a conferência "Pronto para vender". */
const assert = require('assert/strict');
const { start, project } = require('./plataforma');
const { runner, freePort } = require('./ambiente');
const mock = require('../mock-upstream');
const real = console.error, logs = [];
console.error = (...a) => { logs.push(a.join(' ')); if (process.env.VERBOSE) real(...a); };
const quiet = console.log; console.log = (...a) => { if (!String(a[0]).startsWith('[ia]')) quiet(...a); };

(async () => {
  const L = await start({ env: { LKS_OWNER_EMAIL: 'Dona@teste.dev' } }), { t, end } = runner(), { api, db, mp, mail } = L;
  let after = () => {};
  try {
    const [dona, ana, beto, caio] = await Promise.all(['dona', 'ana', 'beto', 'caio'].map((n) => db.signUp(`${n}@teste.dev`)));
    const see = (who, acao, more) => api(who, 'GET', 'admin', { acao, ...more }), act = (who, acao, more) => api(who, 'POST', 'admin', { acao, ...more });
    const team = (who, email, papel) => act(who, 'equipe_mudar', { email, papel });
    const novo = async (slug) => { const { id } = (await api(ana, 'POST', 'projetos', { acao: 'salvar', project: project(slug) })).json; await api(ana, 'POST', 'publicacao', { acao: 'endereco', id, nome: slug }); return id; };
    const buy = async (id, plano, value) => { const r = await api(ana, 'POST', 'pagamentos', { acao: 'criar', id, plano }); assert.equal(r.status, 200, r.body.toString()); const p = mp.pay(r.json.order.id, value); await L.notify(p); return p; };
    const inbox = (to) => mail.state.sent.filter((m) => m.to.includes(to)), last = (to) => inbox(to).at(-1);

    /* ---------- Equipe ---------- */
    await t('ninguém entra antes do proprietário; o e-mail dele abre a porta uma única vez', async () => {
      assert.equal((await see(ana, 'eu')).status, 403);
      db.sql(`update auth.users set email_confirmed_at=null where id='${dona.id}'`); assert.equal((await see(dona, 'eu')).status, 403, 'e-mail não confirmado não entra'); db.sql(`update auth.users set email_confirmed_at=now() where id='${dona.id}'`);
      assert.deepEqual((await see(dona, 'eu')).json, { passo: 'cadastrar' }, 'sem o código, só o próximo passo'); await L.panel(dona);
      const r = await see(dona, 'eu'); assert.equal(r.json.papel, 'proprietario', r.body.toString()); assert(r.json.pode.includes('equipe_mudar'));
      process.env.LKS_OWNER_EMAIL = 'ana@teste.dev'; assert.equal((await see(ana, 'eu')).status, 403, 'já existe proprietário'); process.env.LKS_OWNER_EMAIL = 'Dona@teste.dev';
    });
    await t('o proprietário inclui, troca a função e retira; sempre sobra um', async () => {
      assert.equal((await team(dona, 'ninguem@teste.dev', 'equipe')).code, 'person_not_found'); assert.equal((await team(dona, 'beto@teste.dev', 'chefe')).status, 400); assert.equal((await team(dona, 'beto@teste.dev')).status, 400);
      assert.equal((await team(dona, ' Beto@teste.dev ', 'equipe')).json.equipe.length, 2); await team(dona, 'caio@teste.dev', 'suporte');
      assert.equal((await team(dona, 'dona@teste.dev', 'suporte')).code, 'last_owner'); assert.equal((await team(dona, 'dona@teste.dev', null)).code, 'last_owner');
      await team(dona, 'ana@teste.dev', 'suporte'); await L.panel(ana); assert.equal((await see(ana, 'eu')).json.papel, 'suporte'); await team(dona, 'ana@teste.dev', null); assert.equal((await see(ana, 'eu')).status, 403);
      assert(Number(db.sql("select count(*) from public.lks_audit where action='equipe_mudou'")) >= 5);
    });
    await t('cada função só faz o que é dela, e a recusa fica na auditoria', async () => {
      const id = await novo('permissoes'), GET = ['resumo', 'projetos', 'clientes', 'pagamentos', 'publicacoes', 'dominios', 'eventos', 'ia', 'equipe', 'pronto'], POST = ['suspender', 'reativar', 'despublicar', 'ia_liberar', 'email_teste', 'equipe_mudar', 'equipe_celular', 'ia_mudar']; await L.panel(caio); await L.panel(beto);
      const denied = async (who) => { const out = []; for (const a of GET) if ((await see(who, a)).code === 'role_denied') out.push(a); for (const a of POST) if ((await act(who, a, { id, motivo: 'teste', email: 'ana@teste.dev', papel: 'proprietario' })).code === 'role_denied') out.push(a); return out; };
      assert.deepEqual(await denied(caio), ['resumo', 'pagamentos', 'eventos', 'ia', 'equipe', 'pronto', 'suspender', 'reativar', 'despublicar', 'ia_liberar', 'email_teste', 'equipe_mudar', 'equipe_celular', 'ia_mudar']);
      assert.equal(L.site(id).status, 'nao_publicado', 'o suporte não suspendeu'); assert.deepEqual(await denied(beto), ['equipe', 'pronto', 'email_teste', 'equipe_mudar', 'equipe_celular', 'ia_mudar']);
      assert.equal((await see(caio, 'projeto', { id })).status, 200); assert.equal((await see(caio, 'clientes')).json.clientes[0].pago_centavos, undefined); assert.notEqual((await see(beto, 'clientes')).json.clientes[0].pago_centavos, undefined);
      assert.equal(db.sql(`select count(*) from public.lks_audit where actor_id='${caio.id}' and result='negado'`), '14'); assert.equal((await see(ana, 'eu')).status, 403);
    });
    await t('nem com o token do cliente direto no banco alguém entra na equipe ou lê os avisos', async () => {
      for (const [fn, args] of [['lks_first_owner', { p_user: ana.id }], ['lks_set_team', { p_actor: dona.id, p_email: 'ana@teste.dev', p_role: 'proprietario' }], ['lks_team', {}], ['lks_notices_next', {}]]) assert((await db.rest(ana.token, 'POST', `rpc/${fn}`, args)).status >= 401, fn);
      assert((await db.rest(ana.token, 'GET', 'lks_notices?select=*')).status >= 401); assert((await db.rest(ana.token, 'GET', 'lks_admins?select=*')).status >= 401); assert((await db.rest(null, 'GET', 'lks_notices?select=*')).status >= 401);
    });

    /* ---------- Avisos ---------- */
    let id;
    await t('o cliente paga, o site vai ao ar e os dois são avisados, uma vez só', async () => {
      db.sql('delete from public.lks_notices'); mail.state.sent.length = 0; /* tira os avisos de celular cadastrado */ id = await novo('com-aviso'); await buy(id, 'mensal', 74.8); await L.queue(); await L.queue(); await L.queue();
      assert.equal(L.site(id).status, 'publicado'); assert.deepEqual(inbox('ana@teste.dev').map((x) => x.subject.split(':')[0]), ['Pagamento confirmado', 'Seu site está no ar']); assert.match(inbox('ana@teste.dev')[0].text, /R\$ 74,80/); const m = last('ana@teste.dev');
      assert.match(m.subject, /está no ar/); assert(m.text.includes(`com-aviso.${L.DOMAIN}`)); assert.equal(m.from, 'LKS Digital Studio <avisos@lks.teste>'); assert.equal(m.reply_to, 'Dona@teste.dev');
      assert.equal(inbox('dona@teste.dev').length, 1); assert.match(last('dona@teste.dev').subject, /Venda: R\$ 74,80/); assert.equal(inbox('beto@teste.dev').length, 0, 'só o proprietário recebe vendas');
      await api(ana, 'POST', 'projetos', { acao: 'salvar', id, project: project('com-aviso', { tagline: 'Mudou' }) }); await api(ana, 'POST', 'publicacao', { acao: 'publicar', id }); await L.queue(); assert.equal(L.site(id).live_version, 2); assert.equal(inbox('ana@teste.dev').length, 2, 'atualizar não manda e-mail');
    });
    await t('plano perto de vencer, vencido, suspenso e de volta', async () => {
      const until = async (v) => { db.sql(`update public.lks_sites set paid_until=${v} where project_id='${id}'`); await L.queue(); await L.queue(); return last('ana@teste.dev').subject; };
      const n = inbox('ana@teste.dev').length; await until("now()+interval '6 days'"); assert.equal(inbox('ana@teste.dev').length, n, 'cedo demais');
      assert.match(await until("now()+interval '2 days 12 hours'"), /vence em/); assert.match(await until("now()-interval '1 day'"), /em atraso/); assert.equal(inbox('ana@teste.dev').length, n + 2);
      assert.match(await until("now()-interval '8 days'"), /saiu do ar/); assert.equal(L.site(id).status, 'suspenso'); await buy(id, 'mensal', 14.9); await L.queue(); assert.deepEqual(inbox('ana@teste.dev').slice(-2).map((x) => /voltou|Pagamento confirmado/.exec(x.subject)[0]).sort(), ['Pagamento confirmado', 'voltou']); assert.equal(L.site(id).status, 'publicado');
    });
    await t('serviço de e-mail fora do ar: tenta de novo depois e não atrapalha nada', async () => {
      const n = inbox('dona@teste.dev').length; mail.state.fail = [429, 'daily_quota_exceeded']; const twice = mp.pay(db.sql("select id from public.lks_orders where kind='publicacao' and status='aprovado' limit 1"), 74.8); await L.notify(twice);
      const q = await L.queue(); assert.equal(q.json.etapas.avisos, 'ok'); assert.equal(db.sql("select error_code || attempts from public.lks_notices where kind='conferir_pagamento'"), 'daily_quota_exceeded1'); assert.equal(inbox('dona@teste.dev').length, n);
      mail.state.fail = null; await L.queue(); assert.equal(inbox('dona@teste.dev').length, n, 'respeita a espera'); db.sql("update public.lks_notices set next_at=now() where status='pendente'"); await L.queue(); assert.match(last('dona@teste.dev').text, /pagou duas vezes/);
    });
    await t('problema passageiro e problema do conteúdo dizem coisas diferentes', async () => {
      const { compose } = require('../../api/_lib/avisos'), base = { title: '<b>Loja</b>', project_id: id, slug: 'x', detail: {} };
      assert.match(compose({ ...base, kind: 'falha', audience: 'cliente', detail: { motivo: 'hosting_down' } }).text, /não precisa fazer nada/); assert.match(compose({ ...base, kind: 'falha', audience: 'cliente', detail: { motivo: 'asset_missing' } }).text, /diz o que ajustar/);
      const kinds = [['pago', 'cliente'], ['pedido', 'cliente'], ['no_ar', 'cliente'], ['falha', 'dono'], ['suspenso', 'cliente'], ['suspenso_pagamento', 'cliente'], ['voltou', 'cliente'], ['dominio_ativo', 'cliente'], ['vence', 'cliente'], ['vence_hoje', 'cliente'], ['venceu', 'cliente'], ['dominio_vence', 'cliente'], ['dominio_venceu', 'cliente'], ['dominio_parou', 'cliente'], ['dominio_renova', 'cliente'], ['venda', 'dono'], ['conferir_pagamento', 'dono'], ['registrar_dominio', 'dono'], ['cobranca_segurada', 'dono']];
      for (const [kind, audience] of kinds) { const m = compose({ ...base, kind, audience, paid_until: new Date().toISOString(), domain_until: new Date().toISOString(), detail: { ate: new Date().toISOString(), dominio: 'www.x.com', centavos: 100, resultado: 'duplicado', pagamento: '1', motivo: 'fila_parada', codigo: 'ABC234' } }); assert(m.subject && !/undefined|NaN|null/.test(m.subject + m.text), kind + m.text); assert(!m.html.includes('<b>'), 'o nome do projeto não vira HTML'); }
      const used = db.sql("select pg_get_functiondef('public.lks_notice_from_audit'::regproc) || pg_get_functiondef('public.lks_notice_due'::regproc) || pg_get_functiondef('public.lks_notice_paid'::regproc) || pg_get_functiondef('public.lks_shop_buy'::regproc)"); for (const [kind] of kinds) assert(used.includes(`'${kind}'`) || used.includes(`'${kind}:`), kind);
    });
    await t('e-mail de entrega traz tudo o que o cliente precisa; modelos do login estão em dia', () => {
      const { compose } = require('../../api/_lib/avisos'), m = compose({ kind: 'no_ar', audience: 'cliente', title: 'Padaria <i>Ana</i>', slug: 'padaria-ana', plan: 'mensal', project_id: id, detail: {} });
      for (const part of ['Obrigado', 'Padaria <i>Ana</i>', L.host('padaria-ana'), 'Endereço da LKS', '#conta', 'Baixar os arquivos do site', 'Abrir o site']) assert(m.text.includes(part), part); assert(m.html.includes('Padaria &lt;i&gt;Ana') && !/<img|<script|<link/.test(m.html)); assert.match(m.html, /background:#0a0b0c/);
      const { MODELS, make, DIR } = require('../../scripts/modelos-email'); for (const n of Object.keys(MODELS)) { const saved = require('fs').readFileSync(`${DIR}/${n}.html`, 'utf8'); assert.equal(saved, make(n)); assert(saved.includes('href="{{ .ConfirmationURL }}"')); }
    });
    await t('aviso antigo não é enviado quando o e-mail é ligado depois', async () => {
      db.sql(`insert into public.lks_notices (key, kind, audience, project_id, created_at) values ('velho', 'voltou', 'cliente', '${id}', now()-interval '2 days')`); const n = mail.state.calls; await L.queue(); assert.equal(mail.state.calls, n);
      const k = process.env.RESEND_API_KEY; delete process.env.RESEND_API_KEY; assert.equal((await L.queue()).json.etapas.avisos, 'ok'); assert.equal((await act(dona, 'email_teste')).code, 'email_not_configured'); process.env.RESEND_API_KEY = k;
      assert.equal((await act(dona, 'email_teste')).status, 200); assert.match(last('dona@teste.dev').subject, /Teste/); mail.state.fail = [403, 'validation_error']; assert.equal((await act(dona, 'email_teste')).code, 'email_refused'); mail.state.fail = null;
    });

    /* ---------- Pronto para vender ---------- */
    const ai = await freePort(), up = await mock.start(ai);
    after = () => { up.server.closeAllConnections(); up.server.close(); };
    Object.assign(process.env, { ANTHROPIC_API_KEY: 'chave-ia', ANTHROPIC_API_URL: `http://localhost:${ai}/v1/messages`, PEXELS_API_KEY: 'chave-fotos', PEXELS_API_URL: `http://localhost:${ai}/v1/search` });
    const check = async () => { const r = await see(dona, 'pronto'); assert.equal(r.status, 200, r.body.toString()); return { ready: r.json.ready, body: r.body.toString(), of: Object.fromEntries(r.json.items.map((i) => [i.key, i.state])), say: Object.fromEntries(r.json.items.map((i) => [i.key, `${i.text} ${i.fix || ''}`])) }; };
    await t('tudo ligado: pronto, e cada item foi testado de verdade', async () => {
      db.sql("select public.lks_backup_add(jsonb_build_object('name', 'teste', 'ok', true, 'started_at', now(), 'bytes', 1000, 'detail', jsonb_build_object('arquivos', 3)))"); await L.queue(); const calls = up.state.chatCalls.length, r = await check();
      assert.deepEqual(r.of, { contas: 'aviso', site: 'ok', hospedagem: 'ok', enderecos: 'ok', fila: 'ok', pagamento: 'ok', ia: 'ok', fotos: 'ok', dominios: 'ok', email: 'ok', copias: 'ok' }, JSON.stringify(r.say)); assert.equal(r.ready, true);
      assert.equal(up.state.chatCalls.length, calls + 1, 'a IA foi chamada de verdade'); for (const s of ['chave-ia', 'chave-fotos', mp.TOKEN, mail.TOKEN, db.service, L.CRON, process.env.LKS_HOSTING_TOKEN]) assert(!r.body.includes(s));
    });
    await t('cada defeito é apontado no item certo, com o que fazer', async () => {
      const cases = [
        ['hospedagem', 'erro', () => { const v = process.env.LKS_HOSTING_TOKEN; process.env.LKS_HOSTING_TOKEN = 'outro'; return () => { process.env.LKS_HOSTING_TOKEN = v; }; }],
        ['enderecos', 'erro', () => { const v = process.env.LKS_SITES_URL; process.env.LKS_SITES_URL = 'http://{host}:1'; return () => { process.env.LKS_SITES_URL = v; }; }],
        ['fila', 'erro', () => { db.sql("update public.lks_rate set started_at=now()-interval '20 minutes' where key='fila-viva'"); return () => L.queue(); }],
        ['pagamento', 'erro', () => { const v = process.env.MP_ACCESS_TOKEN; process.env.MP_ACCESS_TOKEN = 'errado'; return () => { process.env.MP_ACCESS_TOKEN = v; }; }],
        ['pagamento', 'falta', () => { const v = process.env.MP_WEBHOOK_SECRET; delete process.env.MP_WEBHOOK_SECRET; return () => { process.env.MP_WEBHOOK_SECRET = v; }; }],
        ['pagamento', 'aviso', () => { mp.state.pix = false; return () => { mp.state.pix = true; }; }],
        ['ia', 'falta', () => { const v = process.env.ANTHROPIC_API_KEY; delete process.env.ANTHROPIC_API_KEY; return () => { process.env.ANTHROPIC_API_KEY = v; }; }],
        ['site', 'erro', () => { const v = process.env.LKS_PUBLIC_URL; process.env.LKS_PUBLIC_URL = 'http://localhost:1'; return () => { process.env.LKS_PUBLIC_URL = v; }; }],
        ['dominios', 'erro', () => { L.cf.state.down = true; return () => { L.cf.state.down = false; }; }],
        ['copias', 'falta', () => { db.sql('create table public.guarda as select * from public.lks_backups; delete from public.lks_backups'); return () => { db.sql('insert into public.lks_backups overriding system value select * from public.guarda; drop table public.guarda'); }; }],
        ['copias', 'erro', () => { db.sql("update public.lks_backups set finished_at = finished_at - interval '3 days'"); return () => { db.sql("update public.lks_backups set finished_at = finished_at + interval '3 days'"); }; }],
        ['copias', 'aviso', () => { db.sql("update public.lks_backups set detail = '{\"arquivos\": null}'"); return () => { db.sql("update public.lks_backups set detail = '{\"arquivos\": 3}'"); }; }],
        ['email', 'erro', () => { mail.state.verified = false; return () => { mail.state.verified = true; }; }],
      ];
      for (const [key, state, damage] of cases) {
        const undo = damage(), r = await check(); await undo();
        assert.equal(r.of[key], state, `${key}: ${r.say[key]}`); assert(r.say[key].length > 40, key); assert.equal(r.ready, state === 'aviso' || ['dominios', 'email'].includes(key), key);
      }
      assert.equal((await check()).ready, true);
    });
    await t('cada orientação fala do painel certo: Vercel ou Cloudflare', async () => {
      const names = ['LKS_PUBLIC_URL', 'LKS_CRON_SECRET', 'MP_ACCESS_TOKEN', 'ANTHROPIC_API_KEY', 'PEXELS_API_KEY', 'LKS_CF_API_TOKEN', 'RESEND_API_KEY'], kept = Object.fromEntries([...names, 'LKS_PROXY'].map((n) => [n, process.env[n]]));
      const { diagnose } = require('../../api/_lib/diagnostico');
      try {
        for (const n of names) delete process.env[n];
        for (const [proxy, right, wrong] of [['vercel', /na Vercel, em Settings > Environment Variables/i, /Worker da LKS/], ['cloudflare', /na Cloudflare, no Worker da LKS, em Settings > Variables and Secrets/i, /Vercel/]]) {
          process.env.LKS_PROXY = proxy; const { items } = await diagnose(dona.id);
          for (const key of ['site', 'fila', 'pagamento', 'ia', 'fotos', 'dominios', 'email']) { const i = items.find((x) => x.key === key); assert.equal(i.state, 'falta', key); assert.match(i.fix, right, `${proxy} ${key}`); assert.doesNotMatch(i.fix, wrong, `${proxy} ${key}`); }
        }
      } finally { for (const [n, v] of Object.entries(kept)) if (v === undefined) delete process.env[n]; else process.env[n] = v; }
    });
    await t('nenhuma mensagem promete atendimento humano', () => {
      const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..'), bad = /fal(?:e|ar) com a (?:LKS|equipe)|avise a LKS|responda este e-mail|pelo formulário de contato|equipe (?:responde|pode registrar)|Ela fala com você/i;
      const files = ['api', 'js'].flatMap((d) => fs.readdirSync(path.join(root, d), { recursive: true }).filter((f) => f.endsWith('.js') && !f.includes('vendor')).map((f) => path.join(d, f))); assert(files.length > 40);
      for (const f of ['index.html', ...files]) { const hit = bad.exec(fs.readFileSync(path.join(root, f), 'utf8')); assert(!hit, `${f}: ${hit && hit[0]}`); }
      const { compose } = require('../../api/_lib/avisos'); for (const kind of ['suspenso', 'devolucao_recusada']) assert.match(compose({ kind, audience: 'cliente', title: 'x', slug: 'x', project_id: id, detail: { resposta: 'não' } }).text, /pergunte à IA da LKS/, kind);
    });
    await t('nada sigiloso nos registros', async () => { const text = logs.join('\n') + db.sql('select row_to_json(n) from public.lks_notices n') + db.sql('select detail from public.lks_audit'); for (const s of ['ana@teste.dev', mail.TOKEN, mp.TOKEN, db.service, 'chave-ia', ana.token]) assert(!text.includes(s), s); });
  } finally { after(); await L.stop(); }
  end();
  setTimeout(() => process.exit(), 200).unref();
})().catch((e) => { real(e); process.exit(1); });
