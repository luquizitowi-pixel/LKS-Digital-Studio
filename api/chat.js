'use strict';
/**
 * POST /api/chat — conversa com as IAs da LKS.
 *
 * Variáveis de ambiente (somente servidor):
 *   ANTHROPIC_API_KEY   (obrigatória) chave da API da Anthropic
 *   LKS_AI_MODEL        (opcional)    modelo; padrão: claude-haiku-5-5
 *   CHAT_SIGNING_SECRET (opcional)    segredo que assina o histórico; padrão: derivado da chave da API
 *   ALLOWED_ORIGINS     (opcional)    origens permitidas, separadas por vírgula
 *   ANTHROPIC_API_URL   (opcional)    sobrescreve a URL da API (usado nos testes)
 */
const { ASSISTANTS, WHATSAPP_LINK } = require('./_lib/assistants');
const S = require('./_lib/security');

const MAX_MESSAGES = 20;
const MAX_CHARS = 1000;
const MAX_REPLY_CHARS = 4000;
const MAX_TOTAL_CHARS = 8000;
const UPSTREAM_TIMEOUT_MS = 25000;

module.exports = async function handler(req, res) {
  S.setCommonHeaders(res);

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return S.sendError(res, 405, 'method_not_allowed', 'Método não permitido.');
  }
  if (!S.originAllowed(req)) {
    return S.sendError(res, 403, 'forbidden_origin', 'Origem não autorizada.');
  }
  if (!S.isJson(req)) {
    return S.sendError(res, 415, 'unsupported_media_type', 'Envie os dados em JSON.');
  }
  if (S.bodyTooLarge(req)) {
    return S.sendError(res, 413, 'payload_too_large', 'Requisição grande demais.');
  }

  const ip = S.clientIp(req);
  const burst = S.rateLimit(`chat:burst:${ip}`, { max: 6, windowMs: 60 * 1000 });
  const hourly = S.rateLimit(`chat:hour:${ip}`, { max: 60, windowMs: 60 * 60 * 1000 });
  if (!burst.ok || !hourly.ok) {
    return S.sendError(res, 429, 'rate_limited',
      'Muitas mensagens em pouco tempo. Aguarde um instante e tente de novo.',
      { retryAfter: Math.max(burst.retryAfter, hourly.retryAfter) });
  }

  const body = S.readJsonBody(req);
  if (!body) return S.sendError(res, 400, 'invalid_body', 'Corpo da requisição inválido.');

  // Só chaves próprias: "constructor" ou "__proto__" chamariam a IA sem instruções.
  const known = typeof body.assistant === 'string' &&
    Object.prototype.hasOwnProperty.call(ASSISTANTS, body.assistant);
  const assistant = known ? ASSISTANTS[body.assistant] : null;
  if (!assistant) return S.sendError(res, 400, 'invalid_assistant', 'Assistente inválido.');

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return S.sendError(res, 400, 'invalid_messages', 'Envie ao menos uma mensagem.');
  }
  if (body.messages.length > MAX_MESSAGES) {
    return S.sendError(res, 400, 'too_many_messages',
      'A conversa ficou longa. Inicie uma nova conversa para continuar.');
  }

  const messages = [];
  let total = 0;
  for (const m of body.messages) {
    if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.content !== 'string') {
      return S.sendError(res, 400, 'invalid_messages', 'Formato de mensagem inválido.');
    }
    const content = S.clean(m.content);
    if (!content) return S.sendError(res, 400, 'empty_message', 'Mensagem vazia.');
    const limit = m.role === 'user' ? MAX_CHARS : MAX_REPLY_CHARS;
    if (content.length > limit) {
      return S.sendError(res, 400, 'message_too_long', `Cada mensagem pode ter até ${limit} caracteres.`);
    }
    total += content.length;
    messages.push({ role: m.role, content });
  }
  if (total > MAX_TOTAL_CHARS) {
    return S.sendError(res, 400, 'conversation_too_long',
      'A conversa ficou longa. Inicie uma nova conversa para continuar.');
  }
  if (messages[0].role !== 'user' || messages[messages.length - 1].role !== 'user') {
    return S.sendError(res, 400, 'invalid_messages', 'A conversa deve começar e terminar com uma mensagem do visitante.');
  }
  for (let i = 1; i < messages.length; i++) {
    if (messages[i].role === messages[i - 1].role) {
      return S.sendError(res, 400, 'invalid_messages', 'As mensagens devem alternar entre visitante e IA.');
    }
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return S.sendError(res, 503, 'not_configured',
      `O atendimento por IA está indisponível no momento. Fale com a equipe pelo formulário de contato: ${WHATSAPP_LINK}`);
  }

  // As falas da IA voltam pelo navegador: só vale o que este servidor assinou.
  for (let i = 1; i < messages.length; i += 2) {
    if (!S.validReply(assistant.id, messages[i - 1].content, messages[i].content, body.messages[i].sig)) {
      return S.sendError(res, 400, 'invalid_history',
        'Não foi possível retomar esta conversa. Inicie uma nova conversa para continuar.');
    }
  }

  const url = process.env.ANTHROPIC_API_URL || 'https://api.anthropic.com/v1/messages';
  const model = process.env.LKS_AI_MODEL || 'claude-haiku-5-5';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const upstream = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({ model, max_tokens: 600, system: assistant.system, messages }),
    });

    if (!upstream.ok) {
      // Não repassa detalhes do provedor ao visitante.
      console.error('[chat] erro do provedor de IA, status', upstream.status);
      const code = upstream.status === 429 ? 'upstream_busy' : 'upstream_error';
      return S.sendError(res, 502, code,
        'A IA não conseguiu responder agora. Tente novamente ou fale com a equipe pelo formulário de contato.');
    }

    const data = await upstream.json();
    const reply = Array.isArray(data.content)
      ? S.clean(S.clean(data.content.filter((b) => b && b.type === 'text').map((b) => b.text).join('\n')).slice(0, MAX_REPLY_CHARS))
      : '';
    if (!reply) {
      return S.sendError(res, 502, 'empty_reply', 'A IA não retornou uma resposta. Tente novamente.');
    }
    const sig = S.signReply(assistant.id, messages[messages.length - 1].content, reply);
    return res.status(200).json({ reply, assistant: assistant.id, sig });
  } catch (err) {
    console.error('[chat] falha na chamada à IA:', err && err.name);
    const timeout = err && err.name === 'AbortError';
    return S.sendError(res, timeout ? 504 : 502, timeout ? 'upstream_timeout' : 'upstream_unreachable',
      'A IA demorou para responder. Tente novamente ou fale com a equipe pelo formulário de contato.');
  } finally {
    clearTimeout(timer);
  }
};
