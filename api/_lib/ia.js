'use strict';
/** Chamada única à API da Anthropic, usada por todas as funções de IA da LKS. */

const DEFAULT_MODEL = 'claude-haiku-5-5';
/* Modelos antigos recusam o nível de esforço. */
const NO_EFFORT = /claude-(3|haiku-4|sonnet-4-5|sonnet-4-2|opus-4-[012])/;
/* US$ por milhão de tokens [entrada, saída]. Modelo fora da lista conta pelo preço mais alto dela. */
const PRICES = [[/haiku-5/, 0.1, 0.5], [/haiku/, 1, 5], [/sonnet-5/, 2, 10], [/opus-5/, 5, 25], [/./, 10, 50]];
const DEFAULT_DAILY_USD = 1;
const RETRY = new Set([408, 429, 500, 502, 503, 504, 529]);

/* Gasto do dia nesta instância. É uma trava de segurança; a garantia final é o crédito pré-pago da Anthropic. */
const spent = { day: '', usd: 0, calls: 0 };
function today() {
  const day = new Date().toISOString().slice(0, 10);
  if (spent.day !== day) Object.assign(spent, { day, usd: 0, calls: 0 });
  return spent;
}
function dailyLimit() {
  const n = Number(process.env.LKS_AI_DAILY_USD);
  return process.env.LKS_AI_DAILY_USD && Number.isFinite(n) && n >= 0 ? n : DEFAULT_DAILY_USD;
}
function cost(model, input, output) {
  const [, i, o] = PRICES.find((p) => p[0].test(model));
  // Haiku 5.5 cobra 5 vezes mais quando o pedido passa de 100 mil tokens.
  const factor = /haiku-5/.test(model) && input > 100000 ? 5 : 1;
  return ((input * i + output * o) / 1e6) * factor;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * O modelo pensa antes de escrever, e esse raciocínio conta dentro de maxTokens:
 * o limite precisa ter folga além do tamanho da resposta.
 * Falha passageira do provedor é tentada mais uma vez, se couber no tempo.
 * Devolve { ok, status, reason, text, stop, usage }. reason: limit | account | busy | error.
 * Falha de rede ou tempo esgotado lança erro.
 */
async function askAI({ model, system, messages, maxTokens, effort = 'low', timeoutMs, label = 'ia' }) {
  const fail = (status, reason) => ({ ok: false, status, reason, text: '', stop: null, usage: null });
  if (today().usd >= dailyLimit()) {
    console.error('[ia] limite diário de gasto atingido (LKS_AI_DAILY_USD)');
    return fail(0, 'limit');
  }
  const chosen = model || process.env.LKS_AI_MODEL || DEFAULT_MODEL;
  const body = { model: chosen, max_tokens: maxTokens, system, messages };
  if (!NO_EFFORT.test(chosen)) body.output_config = { effort };
  const deadline = Date.now() + timeoutMs;

  for (let attempt = 1; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(1, deadline - Date.now()));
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
      if (!res.ok) {
        const detail = await res.json().catch(() => null);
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
      const data = await res.json();
      const u = data.usage || {};
      const input = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
      const usage = { input, output: u.output_tokens || 0, usd: cost(chosen, input, u.output_tokens || 0) };
      const total = today();
      total.usd += usage.usd; total.calls += 1;
      if (process.env.LKS_AI_LOG !== '0' && data.usage) {
        console.log(`[ia] ${label}: ${usage.input} tokens de entrada, ${usage.output} de saída, US$ ${usage.usd.toFixed(5)}; hoje US$ ${total.usd.toFixed(4)} em ${total.calls} chamadas`);
      }
      // A resposta pode começar com blocos de raciocínio: lê só os de texto.
      const text = (Array.isArray(data.content) ? data.content : [])
        .filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n').trim();
      if (data.usage && process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        await require('./plataforma').rpc('lks_put_ai', { p_label: label, p_input: usage.input, p_output: usage.output, p_usd: usage.usd }).catch(() => { /* a medição nunca atrapalha a resposta */ });
      }
      return { ok: true, status: 200, reason: null, text: data.stop_reason === 'refusal' ? '' : text, stop: data.stop_reason || null, usage };
    } catch (err) {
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
  if (answer.reason === 'limit') return [503, 'daily_limit', 'A IA chegou ao limite de uso de hoje. Tente de novo amanhã ou fale com a LKS pelo formulário de contato.'];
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

module.exports = { askAI, readJson, failure, cost, spent, DEFAULT_MODEL };
