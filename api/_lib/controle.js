'use strict';
/**
 * Controle do uso da IA. Quem decide é o banco (supabase/migrations/007), em uma operação única: nada depende da memória de um servidor,
 * de um cabeçalho escolhido pelo visitante nem de um número enviado pelo navegador.
 *   run()     abre o pedido, confere os limites, executa uma vez só e encerra;
 *   reserve() segura o valor máximo de uma chamada antes de ela acontecer;
 *   settle()  troca a reserva pelo valor real.
 * Se o banco não responder, a IA não é chamada.
 */
const crypto = require('crypto');
const S = require('./security');
const D = require('./plataforma');
const { OPERATIONS, OPEN, rules } = require('./ia-config');

const ready = () => { const c = D.config(); return Boolean(c.url && c.service); };
/* Só para trabalhar no próprio computador, sem banco. Em uma hospedagem de verdade é ignorado. */
const memory = () => process.env.LKS_AI_CONTROL === 'memoria' && !ready() && !process.env.VERCEL && S.proxy() !== 'cloudflare';
const cap = (name) => { const v = D.env(name), n = Number(v); return v && Number.isFinite(n) && n >= 0 ? n : null; };

/* Gasto do dia no modo de memória. */
const spent = { day: '', usd: 0, calls: 0 };
const DEFAULT_DAILY_USD = 1;
function today() {
  const day = new Date().toISOString().slice(0, 10);
  if (spent.day !== day) Object.assign(spent, { day, usd: 0, calls: 0 });
  return spent;
}

/* ---------- Quem está pedindo ---------- */
const COOKIE = 'lks_visita', DAYS = 30;
/**
 * Visita: um número sorteado e assinado pelo servidor, em um cookie que o JavaScript não lê.
 * Apagar o cookie não dá mais uso: o limite por endereço de internet continua valendo.
 */
function session(req, res) {
  const found = new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{22})\\.(\\d{10})\\.([\\w-]{43})(?:;|$)`).exec(String(req.headers.cookie || ''));
  if (found && S.sameSign(found[3], 'visita', `${found[1]}.${found[2]}`) && Date.now() / 1000 - Number(found[2]) < DAYS * 86400) return found[1];
  const id = crypto.randomBytes(16).toString('base64url'), at = Math.floor(Date.now() / 1000);
  res.setHeader('Set-Cookie', `${COOKIE}=${id}.${at}.${S.sign('visita', `${id}.${at}`)}; Path=/api; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Strict`);
  return id;
}
async function identify(req, res) {
  let user = null;
  /* a conta só vale depois de o Supabase confirmar o token */
  if (req.headers.authorization && ready() && D.config().anon) user = await D.currentUser(req).catch((e) => { if (e.code !== 'login_required') throw e; return null; });
  return { user: user && user.id, session: session(req, res), ip: S.sign('ip', S.clientIp(req)).slice(0, 32) };
}

/* ---------- Recusas ---------- */
const CONTACT = 'fale com a LKS pelo formulário de contato';
function refusal(state, { retry_after: retryAfter, window } = {}) {
  const extra = retryAfter ? { retryAfter } : undefined;
  if (state === 'limite') {
    const text = window > 86400 ? `Você chegou ao limite de uso da IA deste mês. Se precisar de mais, ${CONTACT}.` : window > 3600 ? 'Você chegou ao limite de uso da IA de hoje. Volte amanhã: seu projeto continua guardado.' : 'Muitos pedidos em pouco tempo. Aguarde um instante e tente de novo.';
    return [429, 'rate_limited', text, extra];
  }
  if (state === 'em_andamento') return [409, 'in_progress', 'Este pedido já está sendo feito. Aguarde o resultado.', extra];
  if (state === 'simultaneas') return [429, 'too_many_open', 'Você já tem pedidos em andamento. Espere um deles terminar.', extra];
  if (state === 'lotada') return [503, 'busy', 'A IA está atendendo muita gente agora. Tente de novo em instantes.', extra];
  if (state === 'bloqueado') return [429, 'blocked', 'Foram muitos pedidos além do limite, e a IA ficou pausada para você por um tempo. Tente mais tarde.', extra];
  if (state === 'gasto_conta' || state === 'gasto_projeto') return [429, 'account_limit', `${state === 'gasto_conta' ? 'Sua conta' : 'Este projeto'} chegou ao limite de uso da IA deste mês. Se precisar de mais, ${CONTACT}.`];
  if (state === 'gasto_origem') return [429, 'daily_limit', 'Você chegou ao limite de uso da IA de hoje. Volte amanhã: seu projeto continua guardado.'];
  if (state === 'orcamento_dia' || state === 'orcamento_visitantes') return [503, 'daily_limit', `A IA chegou ao limite de uso de hoje. Tente de novo amanhã ou ${CONTACT}.`];
  if (state === 'orcamento_mes') return [503, 'monthly_limit', `A IA chegou ao limite de uso deste mês. Para continuar, ${CONTACT}.`];
  if (state === 'pausada') return [503, 'ai_paused', `A IA está em pausa no momento. Seu projeto continua guardado. Se tiver pressa, ${CONTACT}.`];
  return [503, 'control_down', 'A IA está indisponível agora. Seu projeto continua guardado. Tente de novo em instantes.'];
}
const down = (where, e) => { console.error('[ia] controle fora do ar, nada foi chamado:', where, e.code || e.name); return { state: 'controle' }; };

/* ---------- Abrir, reservar, acertar e encerrar ---------- */
const open = (kind, key, who, project) => D.rpc('lks_ai_begin', { p_kind: kind, p_key: key, p_user: who.user, p_project: project, p_session: who.session, p_ip: who.ip, p_rules: rules(kind, Boolean(who.user)), p_open: OPEN });
const finish = (op, code) => D.rpc('lks_ai_finish', { p_op: op, p_ok: !code, p_error: code }).catch((e) => console.error('[ia] pedido não encerrado:', e.code || e.name));
async function begin(req, res, kind, body) {
  if (!Object.prototype.hasOwnProperty.call(OPERATIONS, kind)) throw new Error('operação desconhecida');
  if (memory()) return { state: 'ok', op: 'memoria' };
  if (!ready()) { console.error('[ia] sem SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY não há controle de gasto: a IA fica desligada'); return { state: 'controle' }; }
  try {
    const who = await identify(req, res), { pedido: asked, projeto: project, ...rest } = body || {};
    /* O aparelho dá um número a cada pedido e repete o número ao tentar de novo. Quem é e o que pediu entram junto na chave. */
    const key = D.isId(asked) ? S.sign('pedido', JSON.stringify([kind, who.user || who.ip, asked, crypto.createHash('sha256').update(JSON.stringify(rest)).digest('base64url')])) : null;
    return await open(kind, key, who, D.isId(project) ? project : null);
  } catch (e) { return down('abrir', e); }
}
/** Chamada feita pela própria LKS em nome de alguém da equipe. work(op) devolve a resposta da IA. */
async function team(userId, kind, work) {
  const start = memory() ? { state: 'ok', op: 'memoria' } : await open(kind, null, { user: userId, session: null, ip: 'painel' }, null).catch((e) => down('abrir', e));
  if (start.state !== 'ok') return { ok: false, reason: 'limit', limit: start.state };
  const answer = await work(start.op).catch((e) => ({ ok: false, reason: 'error', error: e.name }));
  if (start.op !== 'memoria') await finish(start.op, answer.ok ? null : answer.reason);
  return answer;
}
async function reserve(op, { label, model, usd }) {
  if (!op) throw new Error('chamada à IA sem controle');
  if (op === 'memoria') return today().usd >= (cap('LKS_AI_DAILY_USD') ?? DEFAULT_DAILY_USD) ? { state: 'orcamento_dia' } : { state: 'ok', call: 'memoria' };
  try { return await D.rpc('lks_ai_reserve', { p_op: op, p_label: label, p_model: model, p_usd: Number(usd.toFixed(6)), p_month_cap: cap('LKS_AI_MONTHLY_USD'), p_day_cap: cap('LKS_AI_DAILY_USD') }); } catch (e) { return down('reservar', e); }
}
/** status: concluida | recusada (a Anthropic negou e não cobra) | sem_resposta (não se sabe: vale a estimativa). */
async function settle(call, status, { input, output, usd, http } = {}) {
  if (call === 'memoria') { const t = today(); t.usd += usd || 0; t.calls += status === 'concluida' ? 1 : 0; return; }
  const args = { p_call: call, p_status: status, p_input: input ?? null, p_output: output ?? null, p_usd: usd === undefined ? null : Number(usd.toFixed(6)), p_http: http ?? null };
  /* se não der para acertar, a reserva vence sozinha e conta pelo valor máximo */
  for (let i = 0; i < 2; i++) { try { await D.rpc('lks_ai_settle', args); return; } catch (e) { if (i) console.error('[ia] acerto não gravado, vale a estimativa:', e.code || e.name); } }
}

/**
 * Executa um pedido de IA. work(op, reply) escreve a resposta em reply, como faria em res.
 * O mesmo pedido enviado de novo não paga de novo: espera o primeiro ou recebe a resposta dele.
 */
async function run(req, res, kind, body, work) {
  const start = await begin(req, res, kind, body);
  if (start.state === 'pronta') return res.status(200).json(start.result);
  if (start.state !== 'ok') return S.sendError(res, ...refusal(start.state, start));
  const reply = { code: 500, data: null, setHeader: (k, v) => res.setHeader(k, v), status(code) { reply.code = code; return reply; }, json(data) { reply.data = data; return reply; } };
  let failed = null;
  try { await work(start.op, reply); } catch (e) { failed = e; }
  if (start.op !== 'memoria') {
    const ok = !failed && reply.code === 200;
    await D.rpc('lks_ai_finish', { p_op: start.op, p_ok: ok, p_error: ok ? null : (reply.data && reply.data.error && reply.data.error.code) || 'internal', p_result: ok ? reply.data : null }).catch((e) => console.error('[ia] pedido não encerrado:', e.code || e.name));
  }
  if (failed) throw failed;
  return res.status(reply.code).json(reply.data);
}

/**
 * Limite para rotas sem IA (formulário e fotos), no banco. Se ele não responder, vale o limite da memória, que a rota já conferiu:
 * estas rotas não geram cobrança, e o formulário precisa continuar funcionando.
 */
async function allowed(req, name, list) {
  if (!ready()) return true;
  const ip = S.sign('ip', S.clientIp(req)).slice(0, 32);
  try {
    for (const { max, seconds, all } of list) if (!(await D.rpc('lks_hit', { p_key: `${name}:${seconds}:${all ? 'todos' : ip}`, p_max: max, p_seconds: seconds }))) return false;
  } catch (e) { console.error('limite', name, e.code || e.name); }
  return true;
}

module.exports = { run, team, begin, reserve, settle, refusal, allowed, ready, memory, spent, session };
