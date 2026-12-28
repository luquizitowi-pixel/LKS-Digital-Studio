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
const last = (v) => day(Date.parse(v) + grace() * 864e5); /* último dia no ar */
const grace = () => (/^\d{1,2}$/.test(D.env('LKS_GRACE_DAYS')) ? Number(D.env('LKS_GRACE_DAYS')) : 7);

const MOTIVOS = { fila_parada: 'a fila automática não deu sinal de vida', hosting_down: 'a hospedagem não respondeu', hosting_refused: 'a hospedagem recusou os arquivos' };
const what = (n) => (n.detail.plano === 'dominio' ? 'O domínio próprio' : 'A hospedagem');
const why = (code) => { const c = String(code || ''); return MOTIVOS[c] || (/^(endereco|not_reachable)/.test(c) ? `o endereço do site não abriu (${c.split(':')[1] || 'sem detalhe'})` : c || 'motivo não informado'); };

/* kind -> [assunto, frases, botão] */
const TEXTS = {
  pago: (n) => [`Pagamento confirmado: ${n.title}`, [`Recebemos ${money(n.detail.centavos)} pelo site "${n.title}". Obrigado!`, n.live ? 'Está tudo em dia e o site continua no ar.' : 'A publicação começa agora, sozinha. O prazo combinado é de até 48 horas, e costuma levar minutos. Quando o site abrir, você recebe outro e-mail com o endereço.', ...(n.paid_until ? [`A hospedagem vale até ${day(n.paid_until)}.`] : []), ...(n.domain_until ? [`O domínio próprio vale até ${day(n.domain_until)}.`] : [])], account('Ver na minha conta')],
  pedido: (n) => [`Pedido novo na sua loja: ${n.detail.codigo}`, [`A loja "${n.title}" recebeu o pedido ${n.detail.codigo}, de ${money(n.detail.centavos)}.`, 'Abra Projetos, Loja, para ver os produtos e os dados da entrega. Se o pagamento for por Pix, confira no seu banco antes de marcar como pago.'], account('Ver o pedido')],
  no_ar: (n) => { const url = publicUrl(slugHost(n.slug)), short = url.replace(/^https?:\/\//, ''); return [`Seu site está no ar: ${n.title}`, ['Obrigado por criar o seu site com a LKS Digital Studio! Ele já está pronto e aberto para o mundo.',
    { Projeto: n.title, Endereço: short, 'Tipo de endereço': n.domain_until ? 'Endereço da LKS. Você também contratou o domínio próprio: ligue o seu em Publicação, na sua conta.' : 'Endereço da LKS, incluído na hospedagem' },
    'Coloque esse endereço no Instagram, no WhatsApp e no Google.',
    `O painel fica em ${home()}/#conta. Entre com este mesmo e-mail. Em Projetos, toque em Abrir para mudar textos e fotos, e depois em Publicação, Atualizar o site no ar. Atualizar já está incluído no plano.`,
    'O código-fonte é seu: para guardar uma cópia, entre na conta, abra Projetos, Publicação, e toque em Baixar os arquivos do site.'], ['Abrir o site', url], account('Abrir o painel e baixar o código')]; },
  falha: (n) => (isFinal(n.detail.motivo)
    ? [`Falta um ajuste para publicar: ${n.title}`, [`O site "${n.title}" precisa de uma mudança para ir ao ar. Abra a tela Publicação: ela diz o que ajustar.`], account('Abrir minha conta')]
    : [`Estamos cuidando da publicação: ${n.title}`, [`A publicação de "${n.title}" não terminou por um problema passageiro nosso.`, 'Você não precisa fazer nada: vamos tentar de novo sozinhos até dar certo e avisar quando o site abrir.'], account('Acompanhar')]),
  suspenso_pagamento: (n) => [`Seu site saiu do ar: ${n.title}`, [`A hospedagem de "${n.title}" venceu ou o pagamento foi devolvido, e o site saiu do ar.`, 'Nada foi apagado. Assim que o pagamento for confirmado, ele volta sozinho no mesmo endereço.'], account('Renovar agora')],
  suspenso: (n) => [`Seu site foi suspenso: ${n.title}`, [`A equipe da LKS suspendeu o site "${n.title}". Nada foi apagado.`, 'O motivo e como regularizar aparecem na sua conta: abra o projeto e toque em Publicação. Depois de corrigir, avise por lá mesmo. Se tiver dúvida, pergunte à IA da LKS em Criar meu site. Ela explica como a suspensão funciona, mas não reativa o site.'], ['Perguntar à IA da LKS', `${home()}/#builder`]],
  voltou: (n) => [`Seu site voltou: ${n.title}`, [`O site "${n.title}" foi reativado e já abre no mesmo endereço de antes.`], account('Abrir minha conta')],
  revisao_aceita: (n) => [`Correção aceita: ${n.title}`, [`A equipe conferiu a correção do site "${n.title}" e retirou a suspensão.`, n.detail.publica ? 'A publicação da versão corrigida já começou. Acompanhe na sua conta.' : 'Para colocar o site no ar, abra a tela Publicação na sua conta e confira o plano e o endereço.'], account('Abrir minha conta')],
  revisao_recusada: (n) => [`Ainda falta corrigir: ${n.title}`, [`A equipe conferiu o site "${n.title}" e ele continua suspenso. O que falta:`, n.detail.resposta, 'Nada foi apagado. Corrija, salve e envie um novo pedido na tela Publicação. Se tiver dúvida, pergunte à IA da LKS em Criar meu site.'], account('Abrir minha conta')],
  dominio_ativo: (n) => [`Domínio ligado: ${n.detail.dominio}`, [`O site "${n.title}" já abre em ${n.detail.dominio}, com certificado de segurança.`], ['Abrir o site', publicUrl(n.detail.dominio)]],
  vence: (n) => [`A hospedagem do seu site vence em ${day(n.paid_until)}`, [`A hospedagem de "${n.title}" vence em ${day(n.paid_until)}.`, 'Para o site continuar no ar, renove pela sua conta com Pix. A confirmação é automática.'], account('Renovar')],
  vence_hoje: (n) => [`A hospedagem vence hoje: ${n.title}`, [`A hospedagem de "${n.title}" vence hoje, ${day(n.paid_until)}, e ainda não recebemos a renovação.`, `Renove hoje para não atrasar. Se já pagou, pode ignorar: a confirmação chega sozinha. Sem pagamento, o site fica no ar até ${last(n.paid_until)}.`], account('Renovar agora')],
  venceu: (n) => [`Hospedagem em atraso: ${n.title}`, [`A hospedagem de "${n.title}" venceu em ${day(n.paid_until)}. O site continua no ar até ${last(n.paid_until)}.`, 'Renove até lá para ele não sair do ar. Nada é apagado.'], account('Renovar agora')],
  dominio_vence: (n) => [n.detail.hoje ? `O seu domínio próprio vence hoje: ${n.title}` : `O seu domínio próprio vence em ${day(n.detail.ate)}`, [`O período anual do domínio próprio de "${n.title}" ${n.detail.hoje ? 'vence hoje' : 'termina'}, ${day(n.detail.ate)}.`, 'Renove pela sua conta para continuar com o seu endereço por mais 12 meses. O domínio é cobrado uma vez por ano, separado da hospedagem mensal.'], account('Renovar o domínio')],
  dominio_venceu: (n) => [`Domínio próprio em atraso: ${n.title}`, [`O período anual do domínio próprio de "${n.title}" venceu em ${day(n.detail.ate)}. O seu endereço continua ligado até ${last(n.detail.ate)}.`, 'Depois disso, o site segue no ar só no endereço da LKS, se a hospedagem estiver em dia.'], account('Renovar o domínio')],
  dominio_parou: (n) => [`O domínio próprio foi desligado do site: ${n.title}`, [`O período anual do domínio próprio de "${n.title}" venceu em ${day(n.detail.ate)} e não foi renovado. O site não abre mais nesse endereço.`, 'Nada foi apagado, e o endereço da LKS não muda. Se você renovar, o domínio volta a abrir, desde que o registro dele continue seu.'], account('Renovar o domínio')],
};
/* Dinheiro: o cliente sempre sabe antes o que vai ser cobrado e depois o que mudou */
Object.assign(TEXTS, {
  renova: (n) => [`Renovação automática em ${day(n.paid_until)}`, [`A hospedagem de "${n.title}" renova sozinha em ${day(n.paid_until)}, por ${money(n.detail.centavos)}, no cartão que você cadastrou no Mercado Pago.`, 'Você não precisa fazer nada. Se não quiser continuar, desligue a renovação na sua conta antes dessa data.'], account('Abrir minha conta')],
  dominio_renova: (n) => [`O seu domínio renova em ${day(n.detail.ate)}`, [`O domínio próprio de "${n.title}" renova sozinho em ${day(n.detail.ate)}, por ${money(n.detail.centavos)}, no cartão que você cadastrou no Mercado Pago. Vale por mais 12 meses.`, 'Você não precisa fazer nada. Se não quiser continuar, desligue a renovação do domínio na sua conta antes dessa data.'], account('Abrir minha conta')],
  encerra: (n) => [`Seu site sai do ar em ${day(n.paid_until)}`, [`Como você pediu, o plano de "${n.title}" termina em ${day(n.paid_until)} e não será cobrado de novo.`, 'Se mudou de ideia, basta voltar atrás na sua conta e renovar. Nada é apagado.'], account('Abrir minha conta')],
  renovacao_ativa: (n) => [`Renovação automática ligada: ${n.title}`, [`${what(n)} de "${n.title}" passa a renovar sem você precisar lembrar, por ${money(n.detail.centavos)} ${n.detail.plano === 'dominio' ? 'por ano' : 'por mês'}, a partir de ${day(n.detail.plano === 'dominio' ? n.domain_until : n.paid_until)}.`, 'Você pode desligar quando quiser, na tela Publicação da sua conta.'], account('Abrir minha conta')],
  renovacao_parou: (n) => [`A renovação automática foi desligada: ${n.title}`, [`O Mercado Pago desligou a renovação automática ${n.detail.plano === 'dominio' ? 'do domínio' : 'da hospedagem'} de "${n.title}". Isso acontece quando o cartão é recusado várias vezes ou quando você cancela por lá.`, `Está pago até ${day(n.detail.plano === 'dominio' ? n.domain_until : n.paid_until)}. Para continuar, renove pela sua conta.`], account('Renovar')],
  renovacao_recusada: (n) => [`O cartão não passou: ${n.title}`, [`A cobrança automática de ${money(n.detail.centavos)} do site "${n.title}" foi recusada. O Mercado Pago tenta de novo sozinho.`, 'Para não correr o risco de o site sair do ar, confira o cartão no Mercado Pago ou pague este período por Pix na sua conta.'], account('Resolver agora')],
  plano_cancelado: (n) => [`Cancelamento confirmado: ${n.title}`, [`O plano de "${n.title}" foi cancelado. Não haverá nova cobrança e o site continua no ar até ${day(n.detail.ate)}.`, 'O projeto continua na sua conta. Se mudar de ideia, é só voltar atrás por lá.'], account('Abrir minha conta')],
  devolvido: (n) => [`Pagamento devolvido: ${n.title}`, [`Devolvemos ${money(n.detail.centavos)} do site "${n.title}" pelo Mercado Pago.`, 'O dinheiro volta por Pix, para a conta que pagou, e costuma chegar no mesmo dia.'], account('Abrir minha conta')],
  devolucao_recusada: (n) => [`Resposta sobre a devolução: ${n.title}`, [`A LKS respondeu ao seu pedido de devolução do site "${n.title}":`, n.detail.resposta, 'Se tiver dúvida, pergunte à IA da LKS em Criar meu site. Ela explica as regras, mas não muda esta resposta.'], account('Abrir minha conta')],
});
/* Os mesmos fatos vistos pelo dono da LKS */
const OWNER = {
  venda: (n) => [`Venda: ${money(n.detail.centavos)}`, [`Pagamento de ${money(n.detail.centavos)} confirmado para "${n.title}". A publicação e a renovação são automáticas: você não precisa fazer nada.`], panel(n)],
  falha: (n) => [`Publicação com problema: ${n.title}`, [`A publicação de "${n.title}" falhou: ${why(n.detail.motivo)}.`, isFinal(n.detail.motivo) ? 'O problema é do conteúdo. O cliente já foi avisado do que ajustar.' : 'A LKS continua tentando sozinha. Se este aviso se repetir amanhã, confira a tela Pronto para vender.'], panel(n)],
  conferir_pagamento: (n) => ['Pagamento para conferir à mão', [`Um pagamento de ${money(n.detail.centavos)} precisa da sua decisão: ${{ duplicado: 'o cliente pagou duas vezes', valor_divergente: 'o valor é diferente do pedido', sem_projeto: 'o projeto foi apagado', reembolso_parcial: 'houve devolução de uma parte' }[n.detail.resultado]}.`, `Procure no Mercado Pago pelo número ${n.detail.pagamento}.`], ['Abrir o painel', `${home()}/admin`]],
  revisao_pedida: (n) => [`Pedido de revisão: ${n.title}`, [`O cliente do site suspenso "${n.title}" avisou que corrigiu. O site continua fora do ar até você conferir no painel, na tela Revisões.`], ['Conferir', `${home()}/admin#revisoes`]],
  devolucao_pedida: (n) => [`Pedido de devolução: ${money(n.detail.centavos)}`, [`O cliente de "${n.title}" pediu a devolução de ${money(n.detail.centavos)}. Responda pelo painel, na tela Devoluções.`], ['Ver o pedido', `${home()}/admin#devolucoes`]],
  plano_cancelado: (n) => [`Cliente cancelou: ${n.title}`, [`O cliente de "${n.title}" cancelou o plano. O site fica no ar até ${day(n.detail.ate)} e sai sozinho.`], panel(n)],
  registrar_dominio: (n) => [`Pedido de registro: ${n.detail.dominio}`, [`O cliente de "${n.title}" pediu para a LKS registrar ${n.detail.dominio}.`], panel(n)],
  copia_falhou: (n) => ['A cópia de segurança falhou', [`A última tentativa de cópia de segurança não terminou${n.detail.erro ? ` (${n.detail.erro})` : ''}.`, n.detail.horas == null ? 'Ainda não existe nenhuma cópia boa.' : `A última cópia boa tem ${n.detail.horas} horas.`, 'Os sites continuam no ar. Peça ajuda para corrigir ainda hoje.'], ['Ver no painel', `${home()}/admin#pronto`]],
  copia_atrasada: (n) => ['A cópia de segurança está atrasada', [`Faz ${n.detail.horas} horas que nenhuma cópia de segurança termina. O normal é uma por dia.`, 'Abra o GitHub, em Actions, e veja se o agendamento "Cópia de segurança" foi desligado.'], ['Ver no painel', `${home()}/admin#pronto`]],
  site_fora: (n) => [n.detail.geral ? 'A hospedagem dos clientes não responde' : `Site fora do ar: ${n.title}`, [n.detail.geral ? `A conferência automática não conseguiu falar com a hospedagem: ${why(n.detail.motivo)}. Os sites dos clientes podem estar fora do ar.` : `O site "${n.title}" estava publicado e parou de abrir: ${why(n.detail.motivo)}. A LKS tentou religar e não conseguiu.`, 'A LKS continua conferindo sozinha. Abra a tela Pronto para vender para ver o que falhou.'], panel(n)],
  cobranca_segurada: (n) => ['A LKS parou de cobrar: algo precisa de atenção', [`Um cliente tentou pagar e o teste antes da cobrança falhou: ${why(n.detail.motivo)}.`, 'Ninguém foi cobrado. Enquanto o problema continuar, novas vendas ficam bloqueadas.'], ['Ver o que está errado', `${home()}/admin#pronto`]],
};
/** Desenho dos e-mails da LKS. Também gera os modelos do login (scripts/modelos-email.js). */
function design(subject, lines, links) {
  const pairs = (l) => Object.entries(l);
  /* Preto e prata da LKS, só com estilos que todo programa de e-mail entende. Sem imagem de fora: nada informa quem abriu. */
  const p = (l) => `<p style="margin:0 0 16px">${escape(l)}</p>`;
  const facts = (l) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 18px;border-top:1px solid #d9dce0">${pairs(l).map(([k, v]) => `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid #d9dce0;color:#5d636b;font-size:14px;vertical-align:top;width:34%">${escape(k)}</td><td style="padding:10px 0;border-bottom:1px solid #d9dce0;font-weight:bold;word-break:break-word">${escape(v)}</td></tr>`).join('')}</table>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(subject)}</title></head><body style="margin:0;padding:0;background:#e9ebee"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9ebee"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#16181b"><tr><td style="background:#0a0b0c;padding:26px 28px;border-bottom:3px solid #b9bfc7"><span style="color:#ffffff;font-size:24px;font-weight:bold;letter-spacing:5px">LKS</span><br><span style="color:#b9bfc7;font-size:12px;letter-spacing:3px">DIGITAL STUDIO</span></td></tr><tr><td style="padding:28px"><h1 style="margin:0 0 18px;font-size:21px;line-height:1.3">${escape(subject)}</h1>${lines.map((l) => (typeof l === 'string' ? p(l) : facts(l))).join('')}${links.map((b, i) => `<p style="margin:${i ? 0 : 8}px 0 14px"><a href="${escape(b[1])}" style="display:inline-block;padding:14px 24px;text-decoration:none;font-weight:bold;${i ? 'color:#0a0b0c;border:1px solid #0a0b0c' : 'color:#ffffff;background:#0a0b0c;border:1px solid #0a0b0c'}">${escape(b[0])}</a></p>`).join('')}</td></tr><tr><td style="padding:18px 28px;background:#f4f5f6;color:#5d636b;font-size:13px">Este é um aviso sobre a sua conta na LKS Digital Studio. A LKS nunca pede senha nem código por e-mail.</td></tr></table></td></tr></table></body></html>`;
}

function compose(n) {
  const make = (n.audience === 'dono' ? OWNER : TEXTS)[n.kind];
  const [subject, lines, button, second] = make({ ...n, title: n.title || 'projeto apagado', detail: n.detail || {} });
  const pairs = (l) => Object.entries(l), links = [button, second].filter(Boolean);
  const text = `${lines.map((l) => (typeof l === 'string' ? l : pairs(l).map(([k, v]) => `${k}: ${v}`).join('\n'))).join('\n\n')}${links.map((b) => `\n\n${b[0]}: ${b[1]}`).join('')}\n\nLKS Digital Studio`;
  const html = design(subject, lines, links);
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
  await D.rpc('lks_notice_due', { p_days: 3 });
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
module.exports = { configured, compose, design, send, deliver, status };
