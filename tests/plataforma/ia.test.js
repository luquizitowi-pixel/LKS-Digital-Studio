'use strict';
process.env.LKS_CHAT_ANTIGO = 'sim'; /* a rota antiga serve aqui para medir os limites da IA; em produção fica fechada */
/**
 * Controle da IA com banco de verdade: tentativas de burlar os limites, orçamento em chamadas simultâneas, repetição, falhas e painel.
 * A IA é simulada aqui mesmo, para cada teste decidir a demora, os tokens e o defeito.
 */
const assert = require('assert/strict');
const crypto = require('crypto');
const http = require('http');
const { start, runner, freePort, sleep } = require('./ambiente');

const provider = { calls: 0, wait: 0, mode: 'ok', usage: { input_tokens: 1000, output_tokens: 200 } };
const server = http.createServer((req, res) => {
  req.resume().on('end', async () => {
    const n = ++provider.calls, { mode, usage } = provider;
    if (provider.wait) await sleep(provider.wait);
    if (mode === 'cut') return res.destroy();
    if (mode === '529') { res.writeHead(529); return res.end('{"error":{"type":"overloaded_error"}}'); }
    if (mode === '500') { res.writeHead(500); return res.end('{}'); }
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify({ content: [{ type: 'text', text: `Resposta ${n}` }], stop_reason: 'end_turn', ...(usage ? { usage } : {}) }));
  });
});

(async () => {
  const db = await start(), { t, end } = runner(), port = await freePort(), quiet = console.error;
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  const real = `http://127.0.0.1:${server.address().port}/v1/messages`;
  Object.assign(process.env, { SUPABASE_URL: db.url, SUPABASE_ANON_KEY: db.anon, SUPABASE_SERVICE_ROLE_KEY: db.service, ANTHROPIC_API_KEY: 'chave-de-teste', ANTHROPIC_API_URL: real, LKS_PROXY: 'cloudflare', LKS_AI_LOG: '0' });
  const S = require('../../api/_lib/security'), C = require('../../api/_lib/controle'), cfg = require('../../api/_lib/ia-config');
  const web = await require('../../scripts/dev-server').start(port);
  if (!process.env.VERBOSE) console.error = () => {};

  let ips = 0;
  const newIp = () => `198.51.${(++ips >> 8) & 255}.${ips & 255}`;
  /* Cada pedido cai em um servidor diferente: a memória do anterior não existe. */
  async function send(body, { ip = '203.0.113.1', cookie, token, headers = {}, route = 'chat', keep = false } = {}) {
    if (!keep) S.resetRateLimits();
    const r = await fetch(`http://localhost:${port}/api/${route}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, ...(cookie ? { cookie } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } });
    const data = await r.json();
    return { status: r.status, data, code: data.error && data.error.code, retry: Number(r.headers.get('retry-after')), cookie: (r.headers.get('set-cookie') || '').split(';')[0], set: r.headers.get('set-cookie') };
  }
  const oi = (extra) => ({ assistant: 'web', messages: [{ role: 'user', content: 'Oi' }], ...extra });
  const clean = () => { db.sql(`truncate public.lks_ai_ops, public.lks_ai_calls, public.lks_ai_totals, public.lks_ai_daily, public.lks_ai_blocks, public.lks_ai_bans; delete from public.lks_ai_config; insert into public.lks_ai_config default values;`); Object.assign(provider, { calls: 0, wait: 0, mode: 'ok', usage: { input_tokens: 1000, output_tokens: 200 } }); };
  const set = (text) => db.sql(`update public.lks_ai_config set ${text}`);
  const total = () => db.one('select coalesce(sum(usd),0)::float as usd, coalesce(sum(estimated_usd),0)::float as estimated, coalesce(sum(visitor_usd),0)::float as visitors from public.lks_ai_totals');
  const calls = () => JSON.parse(db.sql('select coalesce(json_agg(c order by created_at), \'[]\') from public.lks_ai_calls c'));
  const near = (a, b) => assert(Math.abs(a - b) < 0.000002, `${a} deveria ser ${b}`);

  try {
    const [ana, bia, dono] = await Promise.all(['ana', 'bia', 'dono'].map((n) => db.signUp(`${n}@teste.dev`)));
    db.sql(`insert into public.lks_admins (user_id, role) values ('${dono.id}', 'proprietario')`);
    const project = async (who, title) => (await db.rest(who.token, 'POST', 'rpc/lks_save_project', { p_project: null, p_title: title, p_business: '', p_data: { a: 1 } })).data.id;
    const [anaProject, biaProject] = [await project(ana, 'Da Ana'), await project(bia, 'Da Bia')];

    console.log('\nTentativas de burlar os limites');
    await t('trocar cabeçalhos a cada pedido não libera uso, nem em outro servidor', async () => {
      clean();
      const seen = [];
      for (let i = 0; i < 9; i++) seen.push((await send(oi(), { headers: { 'x-vercel-forwarded-for': `10.0.0.${i}`, 'x-real-ip': `10.1.0.${i}`, 'x-forwarded-for': `10.2.0.${i}`, forwarded: `for=10.3.0.${i}`, 'true-client-ip': `10.4.0.${i}` } })).status);
      assert.deepEqual(seen, [200, 200, 200, 200, 200, 200, 429, 429, 429]);
      assert.equal(provider.calls, 6, 'só os 6 aceitos chegaram à IA');
    });
    await t('na Vercel, o limite usa só os cabeçalhos que a borda dela escreve; sem borda conhecida, nenhum', () => {
      const ip = (headers) => S.clientIp({ headers, socket: { remoteAddress: '192.0.2.9' } });
      process.env.LKS_PROXY = 'vercel'; assert.equal(ip({ 'x-vercel-forwarded-for': '203.0.113.5', 'cf-connecting-ip': '1.1.1.1' }), '203.0.113.5');
      process.env.LKS_PROXY = 'nenhum'; assert.equal(ip({ 'x-vercel-forwarded-for': '203.0.113.5', 'cf-connecting-ip': '1.1.1.1' }), '192.0.2.9');
      process.env.LKS_PROXY = 'qualquer coisa'; assert.equal(ip({ 'x-forwarded-for': '1.1.1.1' }), '192.0.2.9');
      process.env.LKS_PROXY = 'cloudflare'; assert.equal(ip({ 'x-vercel-forwarded-for': '1.1.1.1' }), 'desconhecido');
    });
    await t('trocar de rede não ajuda: a visita assinada tem o próprio limite', async () => {
      clean();
      const { cookie, set: header } = await send(oi(), { ip: newIp() });
      assert.match(header, /^lks_visita=[\w-]{22}\.\d{10}\.[\w-]{43}; Path=\/api; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict$/);
      const seen = [];
      for (let i = 0; i < 7; i++) seen.push((await send(oi(), { ip: newIp(), cookie })).status);
      assert.deepEqual(seen, [200, 200, 200, 200, 200, 429, 429]);
    });
    await t('cookie inventado, alterado ou vencido é trocado por um novo', async () => {
      const { cookie } = await send(oi(), { ip: newIp() });
      const [id, , sig] = cookie.slice(11).split('.'), old = Math.floor(Date.now() / 1000) - 31 * 86400;
      for (const bad of ['lks_visita=x', cookie.replace(/=./, (c) => (c === '=a' ? '=b' : '=a')), `lks_visita=${id}.${Math.floor(Date.now() / 1000) + 5}.${sig}`, `lks_visita=${id}.${old}.${S.sign('visita', `${id}.${old}`)}`]) assert((await send(oi(), { ip: newIp(), cookie: bad })).set, bad);
      assert.equal((await send(oi(), { ip: newIp(), cookie })).set, null, 'o verdadeiro é aceito');
    });
    await t('a conta só vale com token confirmado; id enviado pelo navegador é ignorado', async () => {
      clean();
      await send(oi({ user: ana.id, user_id: ana.id, projeto: anaProject }), { ip: newIp(), headers: { 'x-user-id': ana.id } });
      await send(oi({ projeto: anaProject }), { ip: newIp(), token: db.jwt({ sub: ana.id, role: 'authenticated' }).slice(0, -3) + 'abc' });
      await send(oi({ projeto: anaProject }), { ip: newIp(), token: ana.token });
      await send(oi({ projeto: biaProject }), { ip: newIp(), token: ana.token });
      const rows = JSON.parse(db.sql('select json_agg(json_build_object(\'u\', user_id, \'p\', project_id) order by created_at) from public.lks_ai_ops'));
      assert.deepEqual(rows, [{ u: null, p: null }, { u: null, p: null }, { u: ana.id, p: anaProject }, { u: ana.id, p: null }], 'projeto de outra conta não é aceito');
    });
    await t('limite por conta vale em qualquer rede e aparelho, sem atingir a outra conta', async () => {
      clean();
      const seen = [];
      for (let i = 0; i < 8; i++) seen.push((await send(oi(), { ip: newIp(), token: ana.token })).status);
      assert.deepEqual(seen.slice(5), [200, 429, 429]);
      assert.equal((await send(oi(), { ip: newIp(), token: bia.token })).status, 200);
    });
    await t('limites por hora, dia e mês, por projeto e por endereço, contados no banco', async () => {
      const fill = (kind, who, n, age) => db.sql(`insert into public.lks_ai_ops (kind, ip, session, user_id, project_id, status, created_at) select '${kind}', ${who.ip || "'x'||g"}, ${who.session || 'null'}, ${who.user || 'null'}, ${who.project || 'null'}, 'concluida', now() - interval '${age}' from generate_series(1, ${n}) g`);
      const ip = (v) => `'${S.sign('ip', v).slice(0, 32)}'`;
      for (const [n, age, ok] of [[59, '50 minutes', 200], [60, '50 minutes', 429], [60, '70 minutes', 200], [300, '20 hours', 429], [300, '25 hours', 200]]) {
        clean(); fill('chat', { ip: ip('203.0.113.7') }, n, age);
        assert.equal((await send(oi(), { ip: '203.0.113.7' })).status, ok, `endereço ${n} ${age}`);
      }
      for (const [who, n, age, ok] of [['user', 150, '20 hours', 429], ['user', 1000, '20 days', 429], ['user', 1000, '31 days', 200], ['project', 60, '50 minutes', 429], ['project', 1000, '20 days', 429]]) {
        clean(); fill('chat', who === 'user' ? { user: `'${ana.id}'` } : { project: `'${anaProject}'` }, n, age);
        const r = await send(oi({ projeto: anaProject }), { ip: newIp(), token: ana.token });
        assert.equal(r.status, ok, `${who} ${n} ${age}`); if (ok === 429) { assert.equal(r.code, 'rate_limited'); assert(r.retry >= 1); }
      }
    });
    await t('anexo conta no limite próprio e no da conversa', async () => {
      const kinds = (r) => r.map((x) => x.kinds.join('+'));
      assert(kinds(cfg.rules('anexos', false)).includes('anexos') && kinds(cfg.rules('anexos', false)).includes('conversa+anexos') && kinds(cfg.rules('conversa', true)).every((k) => k === 'conversa+anexos'));
      for (const kind of Object.keys(cfg.OPERATIONS)) for (const logged of [true, false]) { const r = cfg.rules(kind, logged); assert(r.length && r.every((x) => x.seconds > 0 && x.max > 0), kind); assert(r.some((x) => x.scope === (logged ? 'user' : 'session') && x.seconds === 86400)); }
    });
    await t('quem insiste depois de recusado fica bloqueado; quem tem conta na mesma internet não', async () => {
      clean(); set('strikes = 5');
      let last;
      for (let i = 0; i < 12; i++) last = await send(oi());
      assert.equal(last.code, 'blocked'); assert(last.retry > 3000 && last.retry <= 3600);
      db.sql("update public.lks_ai_ops set created_at = now() - interval '2 hours'");
      assert.equal((await send(oi())).code, 'blocked', 'o limite já voltou, o bloqueio continua');
      assert.equal((await send(oi(), { token: ana.token })).status, 200);
      const who = db.sql('select who from public.lks_ai_bans');
      assert.equal((await db.rest(db.service, 'POST', 'rpc/lks_ai_unban', { p_actor: ana.id, p_who: who })).data.message, 'role_denied');
      await db.rest(db.service, 'POST', 'rpc/lks_ai_unban', { p_actor: dono.id, p_who: who });
      assert.equal((await send(oi())).status, 200);
    });

    console.log('\nOrçamento');
    const unit = cfg.cost('claude-haiku-5-5', 1000, 200);
    await t('registra modelo, tokens, estimativa, valor real, horário, conta, projeto e operação', async () => {
      clean();
      await send(oi({ projeto: anaProject }), { token: ana.token });
      const row = db.one('select c.*, o.kind, o.user_id, o.project_id, o.status as op from public.lks_ai_calls c join public.lks_ai_ops o on o.id = c.op_id');
      assert.deepEqual([row.model, row.input_tokens, row.output_tokens, row.measured, row.status, row.provider_status, row.kind, row.label, row.user_id, row.project_id, row.op], ['claude-haiku-5-5', 1000, 200, true, 'concluida', 200, 'chat', 'atendimento', ana.id, anaProject, 'concluida']);
      near(row.usd, unit); assert(row.reserved_usd > row.usd, 'a reserva é sempre maior'); assert(row.created_at && row.finished_at);
      near(total().usd, unit); assert.equal(total().visitors, 0); assert.equal(total().estimated, 0);
      assert(!db.sql('select o::text from public.lks_ai_ops o').includes('203.0.113.1'), 'o endereço de internet não é guardado');
    });
    await t('40 pedidos ao mesmo tempo nunca passam do orçamento', async () => {
      clean(); provider.wait = 2500; /* bem mais que o tempo de chegarem os 40, mesmo com o computador ocupado: todos ficam abertos juntos */
      const hold = db.one("select 0.001185::float as x").x; /* só para calcular o tamanho do teste */
      set(`max_open = 500, visitor_percent = 100, visitor_day_usd = 100, day_usd = ${hold * 7.5}`);
      const all = await Promise.all(Array.from({ length: 40 }, () => send(oi(), { ip: newIp(), keep: true })));
      const ok = all.filter((r) => r.status === 200).length, reserved = calls().reduce((n, c) => n + c.reserved_usd, 0);
      assert(ok > 0 && ok < 40); assert.equal(provider.calls, ok); assert(all.filter((r) => r.status !== 200).every((r) => r.code === 'daily_limit'));
      assert(reserved <= hold * 7.5 + 1e-6, `reservou ${reserved}`); assert(reserved + calls()[0].reserved_usd > hold * 7.5, 'e usou tudo o que cabia');
      near(total().usd, ok * unit);
    });
    await t('com o banco lento, 30 reservas simultâneas disputam o último espaço e só cabe o que o orçamento permite', async () => {
      clean(); set('max_open = 500, day_usd = 0.01');
      db.sql(`insert into public.lks_ai_ops (id, kind, ip, user_id) select gen_random_uuid(), 'site', 'x', '${ana.id}' from generate_series(1, 30)`);
      /* a pausa fica entre conferir o saldo e gravar a reserva: é onde duas chamadas passariam juntas */
      db.sql("create function public.lento() returns trigger language plpgsql as $$ begin perform pg_sleep(0.03); return new; end $$; create trigger lento before insert on public.lks_ai_calls for each row execute function public.lento()");
      const all = await Promise.all(db.sql('select id from public.lks_ai_ops').split('\n').map((op) => C.reserve(op, { label: 'site', model: 'm', usd: 0.003 })));
      db.sql('drop trigger lento on public.lks_ai_calls; drop function public.lento()');
      assert.equal(all.filter((r) => r.state === 'ok').length, 3); assert.equal(calls().length, 3); assert.equal(all.filter((r) => r.state === 'orcamento_dia').length, 27);
    });
    await t('mês cheio bloqueia mesmo em um dia novo; mês novo volta', async () => {
      clean(); db.sql("insert into public.lks_ai_totals (day, usd) values (date_trunc('month', public.lks_ai_day())::date, 4.9999) on conflict (day) do update set usd = 4.9999"); set('day_usd = 100');
      const r = await send(oi(), { token: ana.token });
      assert.equal(r.code, 'monthly_limit'); assert.equal(r.status, 503); assert.equal(provider.calls, 0);
      db.sql("update public.lks_ai_totals set day = (date_trunc('month', public.lks_ai_day()) - interval '1 day')::date");
      assert.equal((await send(oi(), { token: ana.token })).status, 200);
    });
    await t('visitantes não gastam a parte guardada para as contas', async () => {
      clean(); set('day_usd = 1, visitor_percent = 10');
      db.sql('insert into public.lks_ai_totals (day, usd, visitor_usd) values (public.lks_ai_day(), 0.0999, 0.0999)');
      assert.equal((await send(oi())).code, 'daily_limit'); assert.equal((await send(oi(), { token: ana.token })).status, 200);
    });
    await t('gasto máximo por conta, por projeto e por endereço de visitante', async () => {
      const spend = (who) => db.sql(`with o as (insert into public.lks_ai_ops (kind, ip, user_id, project_id, status) values ('site', ${who.ip || "'x'"}, ${who.user || 'null'}, ${who.project || 'null'}, 'concluida') returning id) insert into public.lks_ai_calls (op_id, label, model, status, reserved_usd, usd) select id, 'site', 'm', 'concluida', 1, 0.2999 from o`);
      clean(); set('user_month_usd = 0.3'); spend({ user: `'${ana.id}'` });
      assert.equal((await send(oi(), { token: ana.token })).code, 'account_limit'); assert.equal((await send(oi(), { token: bia.token })).status, 200);
      clean(); spend({ project: `'${anaProject}'` });
      assert.match((await send(oi({ projeto: anaProject }), { token: ana.token })).data.error.message, /^Este projeto/); assert.equal((await send(oi(), { token: ana.token })).status, 200);
      clean(); set('visitor_day_usd = 0.3'); spend({ ip: `'${S.sign('ip', '203.0.113.1').slice(0, 32)}'` });
      assert.equal((await send(oi())).code, 'daily_limit'); assert.equal((await send(oi(), { ip: newIp() })).status, 200);
    });
    await t('o servidor pode apertar o orçamento por variável, nunca afrouxar', async () => {
      clean(); process.env.LKS_AI_DAILY_USD = '0.0001';
      assert.equal((await send(oi(), { token: ana.token })).code, 'daily_limit');
      process.env.LKS_AI_DAILY_USD = '1000'; set('day_usd = 0');
      assert.equal((await send(oi(), { token: ana.token })).code, 'daily_limit'); delete process.env.LKS_AI_DAILY_USD;
    });

    console.log('\nErros, retentativas e respostas perdidas');
    await t('erro da Anthropic não conta como gasto; a segunda tentativa é outra linha', async () => {
      clean(); provider.mode = '529'; setTimeout(() => { provider.mode = 'ok'; }, 600);
      assert.equal((await send(oi())).status, 200);
      const rows = calls(); assert.deepEqual(rows.map((c) => [c.status, c.provider_status, c.usd > 0]), [['recusada', 529, false], ['concluida', 200, true]]); near(total().usd, unit);
    });
    await t('conexão cortada no meio conta pela estimativa, marcada como não medida', async () => {
      clean(); provider.mode = 'cut';
      assert.equal((await send(oi())).code, 'upstream_unreachable');
      const rows = calls(); assert.equal(rows.length, 2); assert(rows.every((c) => c.status === 'sem_resposta' && c.usd === c.reserved_usd && !c.measured)); near(total().estimated, total().usd);
    });
    await t('conexão que nem abriu não conta', async () => {
      clean(); process.env.ANTHROPIC_API_URL = `http://127.0.0.1:${await freePort()}/x`;
      assert.equal((await send(oi())).code, 'upstream_unreachable'); process.env.ANTHROPIC_API_URL = real;
      assert.equal(total().usd, 0);
    });
    await t('resposta sem os tokens fica com a estimativa', async () => {
      clean(); provider.usage = null; await send(oi());
      const [c] = calls(); assert.equal(c.usd, c.reserved_usd); assert.equal(c.measured, false); assert.equal(c.input_tokens, null); near(total().estimated, c.usd);
    });
    await t('servidor que caiu no meio: a reserva vence, conta pelo máximo e é corrigida se a resposta aparecer', async () => {
      clean();
      const op = (await db.rest(db.service, 'POST', 'rpc/lks_ai_begin', { p_kind: 'chat', p_key: null, p_user: null, p_project: null, p_session: 's', p_ip: 'i', p_rules: cfg.rules('chat', false), p_open: cfg.OPEN })).data.op;
      const held = await C.reserve(op, { label: 'atendimento', model: 'claude-haiku-5-5', usd: 0.002 });
      db.sql("update public.lks_ai_calls set created_at = now() - interval '4 minutes'; update public.lks_ai_ops set created_at = now() - interval '4 minutes'");
      await send(oi(), { ip: newIp() });
      near(total().usd, 0.002 + unit); near(total().estimated, 0.002);
      await C.settle(held.call, 'concluida', { input: 1000, output: 200, usd: unit, http: 200 });
      near(total().usd, unit * 2); near(total().estimated, 0);
      await C.settle(held.call, 'concluida', { input: 1000, output: 200, usd: 9, http: 200 });
      near(total().usd, unit * 2); /* acertar duas vezes não muda nada */
      assert.equal((await C.reserve(op, { label: 'x', model: 'm', usd: 0.1 })).state, 'encerrada', 'pedido encerrado não chama a IA de novo');
    });

    console.log('\nRepetição e pedidos simultâneos');
    await t('o mesmo pedido enviado de novo não é pago de novo', async () => {
      clean(); provider.wait = 500;
      const body = oi({ pedido: crypto.randomUUID() }), first = send(body); await sleep(200);
      const again = await send(body); assert.equal(again.status, 409); assert.equal(again.code, 'in_progress'); assert(again.retry >= 1);
      const done = await first, later = await send(body);
      assert.equal(done.status, 200); assert.deepEqual(later.data, done.data); assert.equal(provider.calls, 1);
      assert.equal((await send({ ...body, messages: [{ role: 'user', content: 'Outra coisa' }] })).data.reply, 'Resposta 2', 'o número igual com outro conteúdo é outro pedido');
      assert.notEqual((await send(body, { ip: newIp() })).data.reply, done.data.reply, 'outra pessoa não recebe a resposta alheia');
      db.sql("update public.lks_ai_ops set finished_at = now() - interval '16 minutes'"); await send(oi(), { ip: newIp() });
      assert.equal(db.sql("select count(*) from public.lks_ai_ops where result is not null and finished_at < now() - interval '15 minutes'"), '0', 'a resposta guardada some em 15 minutos');
    });
    await t('pedido que falhou pode ser repetido com o mesmo número', async () => {
      clean(); provider.mode = '500'; const body = oi({ pedido: crypto.randomUUID() });
      assert.equal((await send(body)).status, 502); provider.mode = 'ok'; assert.equal((await send(body)).status, 200);
    });
    await t('no máximo 3 pedidos ao mesmo tempo por pessoa e um teto para todos', async () => {
      clean(); provider.wait = 500;
      const all = await Promise.all(Array.from({ length: 5 }, () => send(oi(), { ip: newIp(), token: ana.token, keep: true })));
      assert.deepEqual(all.map((r) => r.status).sort(), [200, 200, 200, 429, 429]); assert(all.some((r) => r.code === 'too_many_open'));
      clean(); provider.wait = 500; set('max_open = 2');
      const many = await Promise.all(Array.from({ length: 4 }, () => send(oi(), { ip: newIp(), keep: true })));
      assert.equal(many.filter((r) => r.status === 200).length, 2); assert(many.some((r) => r.code === 'busy'));
    });

    console.log('\nQuando o controle falha, a IA não é chamada');
    await t('banco fora do ar, sem migração ou sem configuração', async () => {
      clean(); process.env.SUPABASE_URL = `http://127.0.0.1:${await freePort()}`;
      assert.equal((await send(oi())).code, 'control_down'); assert.equal((await send(oi(), { token: ana.token })).code, 'control_down');
      process.env.SUPABASE_URL = db.url;
      db.sql('alter function public.lks_ai_begin rename to lks_ai_begin_x; notify pgrst, \'reload schema\''); await sleep(400);
      assert.equal((await send(oi())).code, 'control_down'); db.sql('alter function public.lks_ai_begin_x rename to lks_ai_begin; notify pgrst, \'reload schema\''); await sleep(400);
      const kept = process.env.SUPABASE_SERVICE_ROLE_KEY; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      assert.equal((await send(oi())).code, 'control_down');
      process.env.LKS_AI_CONTROL = 'memoria'; assert.equal((await send(oi())).code, 'control_down', 'o modo de memória não existe na Cloudflare');
      process.env.LKS_PROXY = 'vercel'; process.env.VERCEL = '1'; assert.equal((await send(oi())).code, 'control_down', 'nem na Vercel');
      delete process.env.VERCEL; delete process.env.LKS_AI_CONTROL; process.env.LKS_PROXY = 'cloudflare'; process.env.SUPABASE_SERVICE_ROLE_KEY = kept;
      assert.equal(provider.calls, 0); assert.equal((await send(oi())).status, 200);
    });
    await t('banco que cai entre abrir e reservar também segura a chamada', async () => {
      clean(); db.sql('alter function public.lks_ai_reserve rename to lks_ai_reserve_x; notify pgrst, \'reload schema\''); await sleep(400);
      const r = await send(oi()); db.sql('alter function public.lks_ai_reserve_x rename to lks_ai_reserve; notify pgrst, \'reload schema\''); await sleep(400);
      assert.equal(r.code, 'control_down'); assert.equal(provider.calls, 0);
    });
    await t('chamar a IA sem abrir pedido é impossível', async () => { await assert.rejects(require('../../api/_lib/ia').askAI({ kind: 'chat', system: '', messages: [] }), /sem controle/); assert.equal(provider.calls, 0); });

    console.log('\nQuem pode mexer');
    await t('cliente e visitante não leem nem mudam limites, orçamento ou registro', async () => {
      for (const who of [null, ana]) {
        for (const table of ['lks_ai_config', 'lks_ai_ops', 'lks_ai_calls', 'lks_ai_totals', 'lks_ai_blocks', 'lks_ai_bans']) {
          assert((await db.rest(who && who.token, 'GET', table)).status >= 400, table); assert((await db.rest(who && who.token, 'PATCH', `${table}?limit=1`, {})).status >= 400, table);
        }
        for (const [fn, args] of [['lks_ai_set', { p_actor: dono.id, p: { month_usd: 999 } }], ['lks_ai_settle', { p_call: crypto.randomUUID(), p_status: 'recusada' }], ['lks_ai_unban', { p_actor: dono.id, p_who: 'x' }], ['lks_ai_report', {}]]) assert((await db.rest(who && who.token, 'POST', `rpc/${fn}`, args)).status >= 400, fn);
      }
      assert((await db.rest(db.service, 'PATCH', 'lks_ai_config?one=is.true', { month_usd: 999 })).status >= 400, 'nem a chave do servidor grava direto na tabela');
    });
    await t('só o proprietário muda o orçamento, com registro na auditoria; valor inválido é recusado', async () => {
      clean(); const change = (actor, p) => db.rest(db.service, 'POST', 'rpc/lks_ai_set', { p_actor: actor, p });
      assert.equal((await change(ana.id, { month_usd: 50 })).data.message, 'role_denied');
      for (const bad of [{ month_usd: -1 }, { month_usd: 'muito' }, { visitor_percent: 101 }, { day_usd: 1e9 }, { month_usd: 'NaN' }]) assert.equal((await change(dono.id, bad)).data.message, 'invalid_request', JSON.stringify(bad));
      assert((await change(dono.id, { month_usd: 8, enabled: false })).status < 300);
      const log = db.one("select detail, actor_id from public.lks_audit where action = 'ia_orcamento' order by id desc limit 1"); assert.equal(log.detail.antes.month_usd, 5); assert.equal(log.detail.depois.month_usd, 8); assert.equal(log.actor_id, dono.id);
      assert.equal((await send(oi())).code, 'ai_paused'); assert.equal(provider.calls, 0);
    });
    await t('a faxina apaga o detalhe antigo e preserva os totais', async () => {
      clean(); await send(oi()); const before = total().usd; db.sql("update public.lks_ai_ops set created_at = now() - interval '101 days'"); db.sql('select public.lks_housekeeping()');
      assert.equal(calls().length, 0); near(total().usd, before);
    });
  } finally {
    console.error = quiet;
    web.closeAllConnections(); web.close(); server.closeAllConnections(); server.close();
    await db.stop();
  }
  end();
})().catch((e) => { console.error(e); process.exit(1); });
