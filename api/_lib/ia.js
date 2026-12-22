'use strict';
/** Chamada única à API da Anthropic, usada por todas as funções de IA da LKS. */

const { DEFAULT_MODEL, NO_EFFORT, OPERATIONS, MAX_INPUT_TOKENS, cost, estimate } = require('./ia-config');
const C = require('./controle');
const { unreachable } = require('./rede');

const RETRY = new Set([408, 429, 500, 502, 503, 504, 529]);
/* A conexão nem abriu: o pedido não chegou à Anthropic e não pode ser cobrado. */
const UNSENT = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'EPROTO', 'CERT']);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * kind: a operação em ia-config.js, que define o tamanho e o tempo. op: o pedido aberto por controle.run(); sem ele nada é chamado.
 * O modelo pensa antes de escrever, e esse raciocínio conta dentro de maxTokens: o limite precisa ter folga além do tamanho da resposta.
 * Cada tentativa é reservada no orçamento antes e acertada depois. Falha passageira é tentada mais uma vez, se couber no tempo.
 * Devolve { ok, status, reason, limit, text, stop, usage }. reason: limit | account | busy | error.
 * Falha de rede ou tempo esgotado lança erro.
 */
async function askAI({ op, kind, model, system, messages, maxTokens, effort = 'low', timeoutMs }) {
  const spec = OPERATIONS[kind], fail = (status, reason, limit) => ({ ok: false, status, reason, limit, text: '', stop: null, usage: null });
  const chosen = model || process.env.LKS_AI_MODEL || DEFAULT_MODEL, room = Math.min(maxTokens || spec.maxTokens, spec.maxTokens);
  const body = { model: chosen, max_tokens: room, system, messages };
  if (!NO_EFFORT.test(chosen)) body.output_config = { effort };
  const deadline = Date.now() + Math.min(timeoutMs || spec.timeoutMs, spec.timeoutMs), guess = estimate(system, messages);
  if (guess > MAX_INPUT_TOKENS) { console.error('[ia] pedido grande demais:', spec.label, guess); return fail(0, 'error'); }

  for (let attempt = 1; ; attempt++) {
    const held = await C.reserve(op, { label: spec.label, model: chosen, usd: cost(chosen, guess, room) });
    if (held.state !== 'ok') { console.error('[ia] chamada não feita:', held.state); return fail(0, 'limit', held.state); }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(1, deadline - Date.now()));
    let settled = false;
    const settle = (...args) => { settled = true; return C.settle(held.call, ...args); };
    try {
      const res = await fetch(process.env.ANTHROPIC_API_URL || 'https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify(body),
      });
      const gone = unreachable(res);
      if (gone) throw Object.assign(new TypeError('sem conexão com a IA'), { cause: { code: gone } });
      if (!res.ok) {
        const detail = await res.json().catch(() => null);
        await settle('recusada', { http: res.status }); /* resposta de erro não é cobrada */
        const error = (detail && detail.error) || {};
        // Só o tipo do erro vai para o registro, nunca a chave nem a conversa.
        console.error('[ia] erro do provedor, status', res.status, typeof error.type === 'string' ? error.type : '');
        const account = [401, 402, 403].includes(res.status) || /credit balance|billing/i.test(String(error.message || ''));
        if (account) {
          console.error('[ia] confira a chave ANTHROPIC_API_KEY e o crédito em platform.claude.com');
          return fail(res.status, 'account');
        }
        const pause = Math.min((Number(res.headers.get('retry-after')) || 1) * 1000, 60000);
        if (attempt === 1 && RETRY.has(res.status) && Date.now() + pause + 5000 < deadline) { await wait(pause); continue; }
        return fail(res.status, res.status === 429 || res.status === 529 ? 'busy' : 'error');
      }
      const data = await res.json(), u = data.usage;
      let usage = null;
      if (u && Number.isFinite(u.input_tokens) && Number.isFinite(u.output_tokens)) {
        const input = u.input_tokens + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
        usage = { input, output: u.output_tokens, usd: cost(chosen, input, u.output_tokens) };
      }
      await settle('concluida', { ...usage, http: 200 }); /* sem tokens informados, fica a estimativa */
      if (process.env.LKS_AI_LOG !== '0' && usage) console.log(`[ia] ${spec.label}: ${usage.input} tokens de entrada, ${usage.output} de saída, US$ ${usage.usd.toFixed(5)}`);
      // A resposta pode começar com blocos de raciocínio: lê só os de texto.
      const text = (Array.isArray(data.content) ? data.content : [])
        .filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n').trim();
      return { ok: true, status: 200, reason: null, text: data.stop_reason === 'refusal' ? '' : text, stop: data.stop_reason || null, usage };
    } catch (err) {
      /* Sem resposta não dá para saber se foi cobrado: conta pela estimativa. */
      if (!settled) await settle(UNSENT.has(err && err.cause && err.cause.code) ? 'recusada' : 'sem_resposta');
      const network = !err || err.name !== 'AbortError';
      if (network && attempt === 1 && Date.now() + 6000 < deadline) { await wait(500); continue; }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Mensagem para o cliente conforme o motivo da falha: [status, código, texto]. */
function failure(answer, action) {
  if (answer.reason === 'limit') return C.refusal(answer.limit);
  if (answer.reason === 'account') return [503, 'ai_unavailable', 'A IA está fora do ar no momento. Seu projeto continua guardado. Fale com a LKS pelo formulário de contato.'];
  if (answer.reason === 'busy') return [502, 'upstream_busy', 'A IA está com muitos pedidos agora. Tente de novo em instantes.'];
  return [502, 'upstream_error', `Não foi possível ${action} agora. Tente novamente.`];
}

/** Lê o objeto JSON da resposta, mesmo cercado por texto ou Markdown. Retorna null se não houver. */
function readJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  const raw = text.slice(start, end + 1);
  try { return JSON.parse(raw); } catch (_) { /* vírgula sobrando é o erro mais comum */ }
  try { return JSON.parse(raw.replace(/,\s*([}\]])/g, '$1')); } catch (_) { return null; }
}

module.exports = { askAI, readJson, failure, cost, spent: C.spent, DEFAULT_MODEL };
