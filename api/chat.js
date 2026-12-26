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
const { ASSISTANTS } = require('./_lib/assistants');
const S = require('./_lib/security');
const { askAI, failure } = require('./_lib/ia');
const control = require('./_lib/controle');

const MAX_MESSAGES = 20;
const MAX_CHARS = 1000;
const MAX_REPLY_CHARS = 4000;
const MAX_TOTAL_CHARS = 8000;

module.exports = async function handler(req, res) {
  /* Conversa antiga, sem tela desde 25/12/2026. Fica fechada para não gastar IA à toa. */
  if (process.env.LKS_CHAT_ANTIGO !== 'sim') return S.sendError(res, 404, 'not_found', 'Endereço não encontrado.');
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

  if (!process.env.ANTHROPIC_API_KEY) {
    return S.sendError(res, 503, 'not_configured',
      'A conversa por IA está indisponível no momento. Você pode criar o seu site em "Criar meu site".');
  }

  // As falas da IA voltam pelo navegador: só vale o que este servidor assinou.
  for (let i = 1; i < messages.length; i += 2) {
    if (!S.validReply(assistant.id, messages[i - 1].content, messages[i].content, body.messages[i].sig)) {
      return S.sendError(res, 400, 'invalid_history',
        'Não foi possível retomar esta conversa. Inicie uma nova conversa para continuar.');
    }
  }

  return control.run(req, res, 'chat', body, (op, reply) => talk(op, reply, assistant, messages));
};

async function talk(op, res, assistant, messages) {
  try {
    const answer = await askAI({ op, kind: 'chat', system: assistant.system, messages });
    if (!answer.ok) {
      if (answer.reason === 'limit') return S.sendError(res, ...failure(answer));
      // Não repassa detalhes do provedor ao visitante.
      return S.sendError(res, 502, answer.reason === 'busy' ? 'upstream_busy' : 'upstream_error',
        'A IA não conseguiu responder agora. Tente novamente ou fale com a equipe pelo formulário de contato.');
    }
    const reply = S.clean(S.clean(answer.text).slice(0, MAX_REPLY_CHARS));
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
  }
}
