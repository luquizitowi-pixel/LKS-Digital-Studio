'use strict';
/**
 * Consumo e custo do mês. Cada linha diz de onde vem o número:
 *   medido     contado pela LKS (acessos no Worker, bancos de dados, publicações);
 *   estimado   conta feita com números medidos e a tabela de preços do provedor.
 * A fatura do provedor é sempre a palavra final. Preços consultados em dezembro de 2026; fontes em docs/plataforma/CUSTOS.md.
 */
const GB = 1e9;
const PRICES = Object.freeze({
  workersMes: 5, workersInclusos: 10e6, workersMilhao: 0.30,
  r2InclusoGb: 10, r2Gb: 0.0185, /* preço a partir de janeiro de 2027 */ r2EscritaInclusa: 1e6, r2EscritaMilhao: 4.5, r2LeituraInclusa: 10e6, r2LeituraMilhao: 0.36,
  dominiosInclusos: 100, dominio: 0.10,
});
/* Acima disto no mês, o site aparece como alerta para a equipe. */
const LIMITS = Object.freeze({ acessos: 300000, bytes: 20 * GB });
const over = (n, free) => Math.max(0, n - free);
const usd = (n) => Math.round(n * 10000) / 10000;

function report(m) {
  const stored = (m.fotos_bytes + m.publicados_bytes) / GB, writes = m.arquivos_enviados + m.publicacoes * 4, reads = m.acessos * 2;
  const fees = Object.entries(m.por_meio).reduce((t, [kind, cents]) => t + cents * (kind === 'bank_transfer' ? 0.0099 : 0.0499), 0);
  const services = [
    { servico: 'Cloudflare Workers', usd: usd(PRICES.workersMes + over(m.acessos, PRICES.workersInclusos) / 1e6 * PRICES.workersMilhao), nota: 'Assinatura de US$ 5 com 10 milhões de acessos. O plano gratuito vale até 100 mil acessos por dia.' },
    { servico: 'Cloudflare R2', usd: usd(over(stored, PRICES.r2InclusoGb) * PRICES.r2Gb + over(writes, PRICES.r2EscritaInclusa) / 1e6 * PRICES.r2EscritaMilhao + over(reads, PRICES.r2LeituraInclusa) / 1e6 * PRICES.r2LeituraMilhao), nota: 'Leituras e gravações calculadas pelo máximo provável. Transferência não é cobrada.' },
    { servico: 'Domínios próprios (Cloudflare for SaaS)', usd: usd(over(m.dominios, PRICES.dominiosInclusos) * PRICES.dominio), nota: 'Os 100 primeiros estão incluídos.' },
    { servico: 'Inteligência artificial', usd: usd(Number(m.ia.usd)), nota: 'Tokens medidos em cada resposta, com o preço de tabela do modelo.' },
  ];
  return {
    medidos: { acessos: m.acessos, bytes_transferidos: m.bytes, bytes_guardados: m.fotos_bytes + m.publicados_bytes, banco_bytes: m.banco_bytes, publicacoes: m.publicacoes, falhas: m.falhas, ia_chamadas: m.ia.chamadas, ia_tokens: m.ia.entrada + m.ia.saida,
      projetos: m.projetos, clientes: m.clientes, no_ar: m.no_ar, suspensos: m.suspensos, dominios: m.dominios, recebido_centavos: m.recebido_centavos },
    estimados: { servicos: services, total_usd: usd(services.reduce((t, s) => t + s.usd, 0)), taxa_pagamento_centavos: Math.round(fees), nota_taxa: 'Pix a 0,99% e cartão a 4,99%. A taxa real depende da sua conta no Mercado Pago.' },
    fora_da_medicao: ['Vercel e Supabase: veja a fatura no painel de cada um. O tamanho do banco acima é medido.'],
    limites: LIMITS,
  };
}
module.exports = { report, PRICES, LIMITS };
