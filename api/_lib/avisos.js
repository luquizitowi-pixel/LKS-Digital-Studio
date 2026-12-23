'use strict';
/**
 * E-mails da plataforma, enviados pela Resend. O banco anota o que aconteceu (lks_notices); a fila envia a cada minuto.
 * São só avisos do próprio site do cliente, nunca propaganda. Sem RESEND_API_KEY e LKS_EMAIL_FROM nada é enviado.
 */
const D = require('./plataforma');
const { slugHost, publicUrl, isFinal } = require('./publicacao');

const configured = () => Boolean(D.env('RESEND_API_KEY') && /@/.test(D.env('LKS_EMAIL_FROM')));
const base = () => (D.env('RESEND_API_URL') || 'https://api.resend.com').replace(/\/$/, ''); /* outro endereço só nos testes */
const escape = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (cents) => `R$ ${(Number(cents || 0) / 100).toFixed(2).replace('.', ',')}`;
const day = (v) => new Date(v).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
const home = () => D.env('LKS_PUBLIC_URL').replace(/\/$/, '');
const account = (label) => [label, `${home()}/#conta`], panel = (n) => ['Abrir no painel', `${home()}/admin#projeto/${n.project_id}`];
const grace = () => (/^\d{1,2}$/.test(D.env('LKS_GRACE_DAYS')) ? Number(D.env('LKS_GRACE_DAYS')) : 7);

const MOTIVOS = { fila_parada: 'a fila automática não deu sinal de vida', hosting_down: 'a hospedagem não respondeu', hosting_refused: 'a hospedagem recusou os arquivos' };
const why = (code) => { const c = String(code || ''); return MOTIVOS[c] || (/^(endereco|not_reachable)/.test(c) ? `o endereço do site não abriu (${c.split(':')[1] || 'sem detalhe'})` : c || 'motivo não informado'); };

/* kind -> [assunto, frases, botão] */
const TEXTS = {
  no_ar: (n) => { const url = publicUrl(slugHost(n.slug)); return [`Seu site está no ar: ${n.title}`, [`Pronto! O site "${n.title}" já abre em ${url.replace(/^https?:\/\//, '')}.`, 'Coloque esse endereço no Instagram, no WhatsApp e no Google.', 'Para mudar um texto ou uma foto, abra o projeto na sua conta, edite e toque em Atualizar o site no ar. Atualizar já está incluído no plano.'], ['Abrir o site', url]]; },
  falha: (n) => (isFinal(n.detail.motivo)
    ? [`Falta um ajuste para publicar: ${n.title}`, [`O site "${n.title}" precisa de uma mudança para ir ao ar. Abra a tela Publicação: ela diz o que ajustar.`], account('Abrir minha conta')]
    : [`Estamos cuidando da publicação: ${n.title}`, [`A publicação de "${n.title}" não terminou por um problema passageiro nosso.`, 'Você não precisa fazer nada: vamos tentar de novo sozinhos até dar certo e avisar quando o site abrir.'], account('Acompanhar')]),
  suspenso_pagamento: (n) => [`Seu site saiu do ar: ${n.title}`, [`O plano de "${n.title}" venceu ou o pagamento foi devolvido, e o site saiu do ar.`, 'Nada foi apagado. Assim que o pagamento for confirmado, ele volta sozinho no mesmo endereço.'], account('Renovar agora')],
  suspenso: (n) => [`Seu site foi suspenso: ${n.title}`, [`A equipe da LKS suspendeu o site "${n.title}". Nada foi apagado.`, 'Responda este e-mail para falar com a equipe.'], null],
  voltou: (n) => [`Seu site voltou: ${n.title}`, [`O site "${n.title}" foi reativado.`], account('Abrir minha conta')],
  dominio_ativo: (n) => [`Domínio ligado: ${n.detail.dominio}`, [`O site "${n.title}" já abre em ${n.detail.dominio}, com certificado de segurança.`], ['Abrir o site', publicUrl(n.detail.dominio)]],
  vence: (n) => [`O plano do seu site vence em ${day(n.paid_until)}`, [`O plano de "${n.title}" vence em ${day(n.paid_until)}.`, 'Para o site continuar no ar, renove pela sua conta com Pix ou cartão. Lá você também pode ligar a renovação automática.'], account('Renovar')],
  venceu: (n) => [`O plano do seu site venceu: ${n.title}`, [`O plano de "${n.title}" venceu em ${day(n.paid_until)}. O site continua no ar até ${day(Date.parse(n.paid_until) + grace() * 864e5)}.`, 'Renove até lá para ele não sair do ar. Nada é apagado.'], account('Renovar agora')],
};
/* Dinheiro: o cliente sempre sabe antes o que vai ser cobrado e depois o que mudou */
Object.assign(TEXTS, {
  renova: (n) => [`Renovação automática em ${day(n.paid_until)}`, [`O plano de "${n.title}" renova sozinho em ${day(n.paid_until)}, por ${money(n.detail.centavos)}, no cartão que você cadastrou no Mercado Pago.`, 'Você não precisa fazer nada. Se não quiser continuar, desligue a renovação na sua conta antes dessa data.'], account('Abrir minha conta')],
  encerra: (n) => [`Seu site sai do ar em ${day(n.paid_until)}`, [`Como você pediu, o plano de "${n.title}" termina em ${day(n.paid_until)} e não será cobrado de novo.`, 'Se mudou de ideia, basta voltar atrás na sua conta e renovar. Nada é apagado.'], account('Abrir minha conta')],
  renovacao_ativa: (n) => [`Renovação automática ligada: ${n.title}`, [`O plano de "${n.title}" passa a renovar sozinho, por ${money(n.detail.centavos)}, a partir de ${day(n.paid_until)}.`, 'Você pode desligar quando quiser, na tela Publicação da sua conta.'], account('Abrir minha conta')],
  renovacao_parou: (n) => [`A renovação automática foi desligada: ${n.title}`, [`O Mercado Pago desligou a renovação automática de "${n.title}". Isso acontece quando o cartão é recusado várias vezes ou quando você cancela por lá.`, `O plano está pago até ${day(n.paid_until)}. Para continuar, renove pela sua conta.`], account('Renovar')],
  renovacao_recusada: (n) => [`O cartão não passou: ${n.title}`, [`A cobrança automática de ${money(n.detail.centavos)} do site "${n.title}" foi recusada. O Mercado Pago tenta de novo sozinho.`, 'Para não correr o risco de o site sair do ar, confira o cartão no Mercado Pago ou pague este período por Pix na sua conta.'], account('Resolver agora')],
  plano_cancelado: (n) => [`Cancelamento confirmado: ${n.title}`, [`O plano de "${n.title}" foi cancelado. Não haverá nova cobrança e o site continua no ar até ${day(n.detail.ate)}.`, 'O projeto continua na sua conta. Se mudar de ideia, é só voltar atrás por lá.'], account('Abrir minha conta')],
  devolvido: (n) => [`Pagamento devolvido: ${n.title}`, [`Devolvemos ${money(n.detail.centavos)} do site "${n.title}" pelo Mercado Pago.`, 'No Pix o dinheiro costuma voltar no mesmo dia. No cartão, o prazo é o da operadora e aparece na fatura.'], account('Abrir minha conta')],
  devolucao_recusada: (n) => [`Resposta sobre a devolução: ${n.title}`, [`A equipe respondeu ao seu pedido de devolução do site "${n.title}":`, n.detail.resposta, 'Se quiser conversar, responda este e-mail.'], account('Abrir minha conta')],
});
/* Os mesmos fatos vistos pelo dono da LKS */
const OWNER = {
  venda: (n) => [`Venda: ${money(n.detail.centavos)}`, [`Pagamento de ${money(n.detail.centavos)} confirmado para "${n.title}". A publicação e a renovação são automáticas: você não precisa fazer nada.`], panel(n)],
  falha: (n) => [`Publicação com problema: ${n.title}`, [`A publicação de "${n.title}" falhou: ${why(n.detail.motivo)}.`, isFinal(n.detail.motivo) ? 'O problema é do conteúdo. O cliente já foi avisado do que ajustar.' : 'A LKS continua tentando sozinha. Se este aviso se repetir amanhã, confira a tela Pronto para vender.'], panel(n)],
  conferir_pagamento: (n) => ['Pagamento para conferir à mão', [`Um pagamento de ${money(n.detail.centavos)} precisa da sua decisão: ${{ duplicado: 'o cliente pagou duas vezes', valor_divergente: 'o valor é diferente do pedido', sem_projeto: 'o projeto foi apagado', reembolso_parcial: 'houve devolução de uma parte' }[n.detail.resultado]}.`, `Procure no Mercado Pago pelo número ${n.detail.pagamento}.`], ['Abrir o painel', `${home()}/admin`]],
  devolucao_pedida: (n) => [`Pedido de devolução: ${money(n.detail.centavos)}`, [`O cliente de "${n.title}" pediu a devolução de ${money(n.detail.centavos)}. Responda pelo painel, na tela Devoluções.`], ['Ver o pedido', `${home()}/admin#devolucoes`]],
  plano_cancelado: (n) => [`Cliente cancelou: ${n.title}`, [`O cliente de "${n.title}" cancelou o plano. O site fica no ar até ${day(n.detail.ate)} e sai sozinho.`], panel(n)],
  registrar_dominio: (n) => [`Pedido de registro: ${n.detail.dominio}`, [`O cliente de "${n.title}" pediu para a LKS registrar ${n.detail.dominio}.`], panel(n)],
  copia_falhou: (n) => ['A cópia de segurança falhou', [`A última tentativa de cópia de segurança não terminou${n.detail.erro ? ` (${n.detail.erro})` : ''}.`, n.detail.horas == null ? 'Ainda não existe nenhuma cópia boa.' : `A última cópia boa tem ${n.detail.horas} horas.`, 'Os sites continuam no ar. Peça ajuda para corrigir ainda hoje.'], ['Ver no painel', `${home()}/admin#pronto`]],
  copia_atrasada: (n) => ['A cópia de segurança está atrasada', [`Faz ${n.detail.horas} horas que nenhuma cópia de segurança termina. O normal é uma por dia.`, 'Abra o GitHub, em Actions, e veja se o agendamento "Cópia de segurança" foi desligado.'], ['Ver no painel', `${home()}/admin#pronto`]],
  cobranca_segurada: (n) => ['A LKS parou de cobrar: algo precisa de atenção', [`Um cliente tentou pagar e o teste antes da cobrança falhou: ${why(n.detail.motivo)}.`, 'Ninguém foi cobrado. Enquanto o problema continuar, novas vendas ficam bloqueadas.'], ['Ver o que está errado', `${home()}/admin#pronto`]],
};
function compose(n) {
  const make = (n.audience === 'dono' ? OWNER : TEXTS)[n.kind];
  const [subject, lines, button] = make({ ...n, title: n.title || 'projeto apagado', detail: n.detail || {} });
  const text = `${lines.join('\n\n')}${button ? `\n\n${button[0]}: ${button[1]}` : ''}\n\nLKS Digital Studio`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#111;max-width:560px;margin:0 auto;padding:24px"><p style="font-weight:bold;margin:0 0 20px">LKS Digital Studio</p>${lines.map((l) => `<p style="margin:0 0 14px">${escape(l)}</p>`).join('')}${button ? `<p style="margin:22px 0"><a href="${escape(button[1])}" style="background:#111;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">${escape(button[0])}</a></p>` : ''}</div>`;
  return { subject: subject.replace(/[\r\n]+/g, ' ').slice(0, 150), text, html };
}

/** Devolve '' se foi aceito, ou o código do problema. A chave repetida impede e-mail em dobro. */
async function send(to, mail, key) {
  const reply = D.env('LKS_OWNER_EMAIL');
  let response;
  try {
    response = await fetch(`${base()}/emails`, {
      method: 'POST', signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${D.env('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
      body: JSON.stringify({ from: D.env('LKS_EMAIL_FROM'), to, ...mail, ...(reply ? { reply_to: reply } : {}) }),
    });
  } catch (_) { return 'sem_resposta'; }
  if (response.ok) return '';
  const data = await response.json().catch(() => null);
  const code = data && /^[a-z_]{3,40}$/.test(data.name) ? data.name : `HTTP_${response.status}`;
  console.error('e-mail', response.status, code); /* nunca o endereço nem o texto */
  return code;
}
async function deliver() {
  await D.rpc('lks_notice_due', { p_days: 5 });
  for (const n of await D.rpc('lks_notices_next')) {
    if (!n.to || !n.to.length) { await D.rpc('lks_notice_done', { p_id: n.id, p_error: 'sem_destinatario', p_final: true }); continue; }
    const error = await send(n.to, compose(n), `lks-aviso-${n.id}`);
    await D.rpc('lks_notice_done', { p_id: n.id, ...(error ? { p_error: error, p_final: ['missing_required_field', 'invalid_idempotent_request'].includes(error) } : {}) });
    if (/quota|rate_limit/.test(error)) return; /* o resto fica para as próximas voltas */
  }
}
/** Domínio de envio conferido na Resend? Chave limitada a envio não deixa consultar. */
async function status() {
  const domain = (/@([^\s>]+)/.exec(D.env('LKS_EMAIL_FROM')) || [])[1];
  let response;
  try { response = await fetch(`${base()}/domains?limit=100`, { headers: { Authorization: `Bearer ${D.env('RESEND_API_KEY')}` }, signal: AbortSignal.timeout(8000) }); } catch (_) { return { error: 'sem_resposta' }; }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) return { error: data.name || `HTTP_${response.status}` };
  const found = (data.data || []).find((d) => domain === d.name || domain.endsWith(`.${d.name}`));
  return { domain, verified: Boolean(found && found.status === 'verified') };
}
module.exports = { configured, compose, send, deliver, status };
