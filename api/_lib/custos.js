'use strict';
/**
 * Consumo e custo do mês. Cada linha diz de onde vem o número:
 *   medido     contado pela LKS (acessos no Worker, bancos de dados, publicações);
 *   estimado   conta feita com números medidos e a tabela de preços do provedor.
 * A fatura do provedor é sempre a palavra final. Preços consultados em dezembro de 2026; fontes em docs/plataforma/CUSTOS.md.
 */
const GB = 1e9;
/* A LKS foi feita para caber nos planos grátis. Tetos de cada um; ao chegar neles o serviço para ou avisa, sem cobrar. */
const FREE = Object.freeze({ acessosDia: 100000, arquivos: 450 * 1024 * 1024, banco: 500 * 1024 * 1024, emailsDia: 100, emailsMes: 3000 });
/* Acima disto no mês, o site aparece como alerta para a equipe. */
const LIMITS = Object.freeze({ acessos: 300000, bytes: 20 * GB });
const usd = (n) => Math.round(n * 10000) / 10000;

/** Quanto de cada plano grátis já foi usado. files: { used, max } da hospedagem, ou null se ela não respondeu. */
function free(u, files) {
  const row = (nome, usado, teto, tipo) => ({ nome, usado, teto, tipo, parte: usado === null ? null : Math.round(usado / teto * 1000) / 10 });
  return [row('Acessos aos sites hoje', u.acessos_hoje, FREE.acessosDia, 'numero'), row('Arquivos dos sites', files ? files.used : null, (files && files.max) || FREE.arquivos, 'bytes'), row('Banco de dados', u.banco_bytes, FREE.banco, 'bytes'),
    row('E-mails nas últimas 24 horas', u.emails_hoje, FREE.emailsDia, 'numero'), row('E-mails em 30 dias', u.emails_mes, FREE.emailsMes, 'numero')];
}
function report(m) {
  const fees = Object.entries(m.por_meio).reduce((t, [kind, cents]) => t + cents * (kind === 'bank_transfer' ? 0.0099 : 0.0499), 0);
  const services = [
    { servico: 'Cloudflare (sites, arquivos, domínios e fila)', usd: 0, nota: 'Plano grátis, sem cartão. Ao passar do teto diário, os sites param até o dia virar em Londres (21 h em Brasília), sem cobrança.' },
    { servico: 'Supabase (contas e dados)', usd: 0, nota: 'Plano grátis. Acima de 500 MB o banco aceita só leitura, sem cobrança.' },
    { servico: 'Resend (e-mails)', usd: 0, nota: 'Plano grátis. Acima do limite os avisos esperam a vez; na tela aparecem sempre.' },
    { servico: 'Inteligência artificial', usd: usd(Number(m.ia.usd)), nota: 'Tokens medidos em cada resposta, com o preço de tabela do modelo.' },
  ];
  return {
    medidos: { acessos: m.acessos, bytes_transferidos: m.bytes, bytes_guardados: m.fotos_bytes + m.publicados_bytes, banco_bytes: m.banco_bytes, publicacoes: m.publicacoes, falhas: m.falhas, ia_chamadas: m.ia.chamadas, ia_tokens: m.ia.entrada + m.ia.saida,
      projetos: m.projetos, clientes: m.clientes, no_ar: m.no_ar, suspensos: m.suspensos, dominios: m.dominios, recebido_centavos: m.recebido_centavos },
    estimados: { servicos: services, total_usd: usd(services.reduce((t, s) => t + s.usd, 0)), taxa_pagamento_centavos: Math.round(fees), nota_taxa: 'Pix a 0,99%, o único meio aceito. A taxa real depende da sua conta no Mercado Pago.' },
    fora_da_medicao: ['Os acessos ao site da LKS e à fila também contam no teto diário da Cloudflare: veja o total no painel dela.'],
    limites: LIMITS,
  };
}
module.exports = { report, free, FREE, LIMITS };
