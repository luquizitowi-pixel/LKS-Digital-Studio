'use strict';
/**
 * Base da plataforma de publicação: quem está pedindo, banco (Supabase, por REST) e respostas de erro.
 * O token do cliente vai nas consultas dele, então as regras do banco (RLS) valem mesmo se a API errar.
 * A chave de serviço só é usada pelo servidor e nunca aparece em resposta nem em registro.
 */
const crypto = require('crypto');
const S = require('./security');
const { unreachable } = require('./rede');

const MESSAGES = {
  login_required: [401, 'Entre na sua conta para continuar.'],
  code_required: [403, 'Digite o código do seu celular em Minha conta para continuar.'],
  forbidden: [403, 'Esta área é só para a equipe da LKS.'],
  not_found: [404, 'Projeto não encontrado na sua conta.'],
  version_not_found: [404, 'Essa versão não existe mais.'],
  conflict: [409, 'Este projeto foi alterado em outro aparelho. Abra a versão mais nova antes de salvar.'],
  too_many_projects: [409, 'Sua conta chegou a 20 projetos. Exclua um para criar outro.'],
  storage_full: [409, 'O espaço de fotos deste projeto ou da sua conta acabou. Tire fotos que não usa.'],
  invalid_project: [400, 'O projeto não pôde ser lido.'],
  invalid_image: [400, 'Use uma foto JPG, PNG ou WebP de até 3 MB.'],
  invalid_request: [400, 'Pedido inválido.'],
  rate_limited: [429, 'Muitos pedidos em pouco tempo. Espere um pouco e tente de novo.'],
  not_configured: [503, 'A publicação pela conta ainda não está configurada.'],
  unavailable: [503, 'O serviço está indisponível agora. Tente de novo em instantes.'],
};
class AppError extends Error {
  constructor(code, detail) { super(code); this.code = code; this.detail = detail; }
}
const env = (name) => String(process.env[name] || '').trim();
const config = () => ({ url: env('SUPABASE_URL').replace(/\/$/, ''), anon: env('SUPABASE_ANON_KEY'), service: env('SUPABASE_SERVICE_ROLE_KEY') });
const configured = () => { const c = config(); return Boolean(c.url && c.anon && c.service && env('LKS_HOSTING_URL') && env('LKS_HOSTING_TOKEN') && env('LKS_SITES_DOMAIN')); };

async function call(path, { method = 'GET', body, key, token, timeout = 10000 }) {
  const c = config();
  let response;
  try {
    response = await fetch(c.url + path, {
      method, signal: AbortSignal.timeout(timeout),
      headers: { apikey: key, Authorization: `Bearer ${token || key}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (_) { throw new AppError('unavailable', 'banco'); }
  if (unreachable(response)) throw new AppError('unavailable', 'banco');
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (_) { /* resposta sem JSON */ }
  if (response.ok) return data;
  if (path.startsWith('/auth/v1/') && path !== '/auth/v1/user') throw new AppError('auth_refused', { status: response.status, code: String((data && (data.error_code || data.code)) || '') });
  if (response.status === 401) throw new AppError('login_required');
  /* As funções do banco avisam com um código conhecido; o resto é falha nossa e não vai para a tela. */
  const code = data && data.code === 'P0001' && /^[a-z_]+$/.test(data.message) ? data.message : null;
  if (code) throw new AppError(code, data.details);
  console.error('banco', response.status, data && data.code, path.split('?')[0]);
  if (response.status === 400 && data && data.code === '23514') throw new AppError('invalid_project');
  throw new AppError('unavailable', data && data.code);
}
/* Sem "user", age como servidor. Com "user", age como o próprio cliente. */
const as = (user) => (user ? { key: config().anon, token: user.token } : { key: config().service });
const rpc = (name, args, user) => call(`/rest/v1/rpc/${name}`, { method: 'POST', body: args || {}, ...as(user) });
const select = (query, user) => call(`/rest/v1/${query}`, as(user));

const del = (query) => call(`/rest/v1/${query}`, { method: 'DELETE', ...as() });

async function currentUser(req) {
  const match = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(String(req.headers.authorization || ''));
  if (!match) throw new AppError('login_required');
  const data = await call('/auth/v1/user', { key: config().anon, token: match[1] }).catch((e) => { throw e.detail === 'banco' ? e : new AppError('login_required'); });
  if (!data || !data.id) throw new AppError('login_required');
  /* o login acabou de confirmar a assinatura deste token, então o que está dentro dele pode ser lido */
  const claims = JSON.parse(Buffer.from(match[1].split('.')[1], 'base64url').toString());
  return { id: data.id, email: data.email || '', token: match[1], session: isId(claims.session_id) ? claims.session_id : null, aal: claims.aal || 'aal1',
    factors: (data.factors || []).filter((f) => f.status === 'verified'), etapas: Boolean(data.app_metadata && data.app_metadata.lks_etapas) };
}
async function limit(key, max, seconds) {
  if (!(await rpc('lks_hit', { p_key: key, p_max: max, p_seconds: seconds }))) throw new AppError('rate_limited');
}
function sameSecret(a, b) {
  const h = (v) => crypto.createHash('sha256').update(String(v)).digest();
  return Boolean(a && b) && crypto.timingSafeEqual(h(a), h(b));
}

/**
 * Monta uma função da Vercel a partir de ações: { GET: { listar }, POST: { salvar } }.
 * Confere configuração, origem, tipo, tamanho, conta e limite antes de qualquer ação.
 */
function route(actions, { maxBody = 400 * 1024, messages = {}, open = [], perMinute = 120, guard, ownDoor = false } = {}) {
  const known = { ...MESSAGES, ...messages };
  return async function handler(req, res) {
    S.setCommonHeaders(res);
    try {
      const group = Object.prototype.hasOwnProperty.call(actions, req.method) ? actions[req.method] : null;
      if (!group) { res.setHeader('Allow', Object.keys(actions).join(', ')); return S.sendError(res, 405, 'method_not_allowed', 'Método não permitido.'); }
      let input;
      if (req.method === 'GET') input = Object.fromEntries(new URL(req.url, 'http://x').searchParams);
      else {
        if (!S.originAllowed(req)) return S.sendError(res, 403, 'origin_not_allowed', 'Origem não autorizada.');
        if (!S.isJson(req)) return S.sendError(res, 415, 'unsupported_media_type', 'Envie os dados em JSON.');
        if (S.bodyTooLarge(req, maxBody)) return S.sendError(res, 413, 'payload_too_large', 'Conteúdo grande demais.');
        input = S.readJsonBody(req);
        if (!input) throw new AppError('invalid_request');
      }
      const name = String(input.acao || '');
      const action = Object.prototype.hasOwnProperty.call(group, name) ? group[name] : null;
      if (!action) throw new AppError('invalid_request');
      if (open.includes(name)) return res.status(200).json(await action(input, null, req, res));
      if (!configured()) throw new AppError('not_configured');
      const user = await currentUser(req);
      /* quem ligou as duas etapas não faz nada só com a senha; o painel tem a própria porta */
      if (!ownDoor && user.etapas && user.factors.length && user.aal !== 'aal2') throw new AppError('code_required');
      if (guard) await guard(user, name);
      await limit(`api:${user.id}`, perMinute, 60);
      const result = await action(input, user, req, res);
      return result === undefined ? undefined : res.status(200).json(result);
    } catch (e) {
      const found = known[e.code];
      if (!found) console.error('api', e.code || e.name, e.code ? '' : String(e.message).slice(0, 200));
      const [status, message] = found || [500, 'Algo deu errado aqui. Tente de novo.'];
      const extra = status === 429 ? { retryAfter: 60 } : undefined;
      return S.sendError(res, status, found ? e.code : 'internal', message, extra);
    }
  };
}
const isId = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const needId = (v) => { if (!isId(v)) throw new AppError('not_found'); return v; };

module.exports = { AppError, env, config, configured, call, rpc, select, del, currentUser, limit, sameSecret, route, isId, needId };
