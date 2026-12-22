'use strict';
/** Chamada única à API da Anthropic, usada por todas as funções de IA da LKS. */

const DEFAULT_MODEL = 'claude-haiku-5-5';
/* Modelos antigos recusam o nível de esforço. */
const NO_EFFORT = /claude-(3|haiku-4|sonnet-4-5|sonnet-4-2|opus-4-[012])/;

/**
 * O modelo pensa antes de escrever, e esse raciocínio conta dentro de maxTokens:
 * o limite precisa ter folga além do tamanho da resposta.
 * Devolve { ok, status, text, stop }. Falha de rede ou tempo esgotado lança erro.
 */
async function askAI({ model, system, messages, maxTokens, effort = 'low', timeoutMs }) {
  const chosen = model || process.env.LKS_AI_MODEL || DEFAULT_MODEL;
  const body = { model: chosen, max_tokens: maxTokens, system, messages };
  if (!NO_EFFORT.test(chosen)) body.output_config = { effort };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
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
      // Só o tipo do erro vai para o registro: ajuda a achar falta de crédito ou chave errada.
      const detail = await res.json().catch(() => null);
      console.error('[ia] erro do provedor, status', res.status, (detail && detail.error && detail.error.type) || '');
      return { ok: false, status: res.status, text: '', stop: null };
    }
    const data = await res.json();
    // A resposta pode começar com blocos de raciocínio: lê só os de texto.
    const text = (Array.isArray(data.content) ? data.content : [])
      .filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n').trim();
    return { ok: true, status: 200, text: data.stop_reason === 'refusal' ? '' : text, stop: data.stop_reason || null };
  } finally {
    clearTimeout(timer);
  }
}

/** Lê o objeto JSON da resposta, mesmo cercado por texto ou Markdown. Retorna null se não houver. */
function readJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch (_) { return null; }
}

module.exports = { askAI, readJson };
