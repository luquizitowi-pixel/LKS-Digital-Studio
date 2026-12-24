'use strict';
/**
 * POST /api/contact — suporte técnico (Minha conta, Ajuda). Pedidos de site não passam por aqui: são feitos em "Criar meu site". Encaminha ao Formspree no servidor.
 *
 * Variáveis de ambiente:
 *   FORMSPREE_FORM_ID  (obrigatória p/ o formulário) ID do seu formulário no Formspree
 *   ALLOWED_ORIGINS    (opcional)
 *   FORMSPREE_BASE_URL (opcional) sobrescreve https://formspree.io/f (usado nos testes)
 */
const S = require('./_lib/security');
const control = require('./_lib/controle');

const SERVICES = [
  'Problema técnico', 'Pagamento e publicação', 'Privacidade e meus dados', 'Uso indevido ou direitos autorais', 'Sugestão',
];
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

module.exports = async function handler(req, res) {
  S.setCommonHeaders(res);
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return S.sendError(res, 405, 'method_not_allowed', 'Método não permitido.');
  }
  if (!S.originAllowed(req)) return S.sendError(res, 403, 'forbidden_origin', 'Origem não autorizada.');
  if (!S.isJson(req)) {
    return S.sendError(res, 415, 'unsupported_media_type', 'Envie os dados em JSON.');
  }
  if (S.bodyTooLarge(req)) return S.sendError(res, 413, 'payload_too_large', 'Mensagem grande demais.');

  const ip = S.clientIp(req);
  const rl = S.rateLimit(`contact:${ip}`, { max: 5, windowMs: 60 * 60 * 1000 });
  if (!rl.ok) {
    return S.sendError(res, 429, 'rate_limited', 'Muitos envios. Tente novamente mais tarde.', { retryAfter: rl.retryAfter });
  }

  const body = S.readJsonBody(req);
  if (!body) return S.sendError(res, 400, 'invalid_body', 'Corpo da requisição inválido.');

  // Campo isca (honeypot): robôs costumam preenchê-lo. Finge sucesso e descarta.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return res.status(200).json({ ok: true });
  }

  const name = S.clean(body.name || '');
  const email = S.clean(body.email || '');
  const service = S.clean(body.service || '');
  const message = S.clean(body.message || '');
  /* Projeto do estúdio (js/estudio/arquivo.js). A equipe cola este código em "Abrir projeto". */
  const project = typeof body.project === 'string' && body.project.length <= 40000 && /^LKS1:[A-Za-z0-9+/=]{20,}$/.test(body.project) ? body.project : undefined;
  const fields = {};
  if (name.length < 2 || name.length > 120) fields.name = 'Informe seu nome.';
  if (!EMAIL_RE.test(email) || email.length > 254) fields.email = 'Informe um e-mail válido.';
  if (!SERVICES.includes(service)) fields.service = 'Escolha o assunto.';
  if (message.length < 10 || message.length > 3000) fields.message = 'Conte o que aconteceu com pelo menos 10 caracteres.';
  if (Object.keys(fields).length) {
    return res.status(400).json({ error: { code: 'validation', message: 'Revise os campos.', fields } });
  }

  const formId = process.env.FORMSPREE_FORM_ID;
  if (!formId || !/^[A-Za-z0-9]+$/.test(formId)) {
    return S.sendError(res, 503, 'not_configured', 'O envio ao suporte está indisponível no momento.');
  }
  /* O plano gratuito do Formspree tem uma cota por mês: um robô não pode acabar com ela em minutos. */
  if (!(await control.allowed(req, 'contato', [{ max: 5, seconds: 3600 }, { max: 10, seconds: 86400 }, { max: 40, seconds: 86400, all: true }]))) {
    return S.sendError(res, 429, 'rate_limited', 'Muitos envios. Tente novamente mais tarde.', { retryAfter: 3600 });
  }
  const base = process.env.FORMSPREE_BASE_URL || 'https://formspree.io/f';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const r = await fetch(`${base}/${formId}`, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ name, email, service, message, project, _subject: `Suporte LKS: ${service}` }),
    });
    if (!r.ok) {
      console.error('[contact] Formspree status', r.status);
      return S.sendError(res, 502, 'upstream_error', 'Não foi possível enviar agora.');
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[contact] falha:', err && err.name);
    return S.sendError(res, 502, 'upstream_unreachable', 'Não foi possível enviar agora.');
  } finally {
    clearTimeout(timer);
  }
};
