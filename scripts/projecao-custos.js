'use strict';
/**
 * Projeção de custo por quantidade de clientes: node scripts/projecao-custos.js [nome=valor ...]
 * Preços: api/_lib/custos.js. O consumo de cada cliente é HIPÓTESE, porque ainda não há clientes para medir.
 * Troque pelos números do painel quando existirem. Ex.: node scripts/projecao-custos.js visitas=1000 comDominio=0.5
 */
const { PRICES: P } = require('../api/_lib/custos');
const H = {
  visitas: 3000,          // visitas por site, por mês
  arquivos: 6,            // arquivos abertos em cada visita (medido: um site tem 7 arquivos, e o navegador guarda parte)
  guardadoMb: 5,          // fotos e publicações guardadas por cliente
  comDominio: 0.3,        // parte dos clientes no plano com domínio próprio
  projetosIa: 3,          // projetos conversados com a IA por cliente, por mês, contando quem não comprou
  mudancasIa: 10,         // mudanças pedidas à IA por cliente, por mês
  projetoUsd: 0.012,      // conversa, criação e 3 mudanças (estimativa pela tabela de preços; não medida com a IA real)
  mudancaUsd: 0.001,      // uma mudança (idem)
  bancoMb: 1,             // espaço no banco por cliente
  saidaMb: 35,            // saída do Supabase por cliente, por mês: 30 cópias do banco de 1 MB mais 5 MB de uso
  dolar: 5.8617,          // R$ por dólar na assinatura
  dolarIa: 6.8287,        // R$ por dólar no crédito da IA, com impostos
  dominioLksAno: 40,      // R$ do domínio da LKS, por ano
  supabasePro: 25, bancoGratisMb: 500, saidaGratisMb: 5000,
};
for (const a of process.argv.slice(2)) { const [k, v] = a.split('='); if (!(k in H) || !Number.isFinite(Number(v))) { console.error(`Não conheço "${a}". Opções: ${Object.keys(H).join(', ')}`); process.exit(1); } H[k] = Number(v); }

const over = (n, free) => Math.max(0, n - free);
function month(n) {
  const requests = n * H.visitas * H.arquivos, reads = requests * 2, domains = n * H.comDominio;
  const cloud = P.workersMes + over(requests, P.workersInclusos) / 1e6 * P.workersMilhao + over(reads, P.r2LeituraInclusa) / 1e6 * P.r2LeituraMilhao + over(n * H.guardadoMb / 1000, P.r2InclusoGb) * P.r2Gb + over(domains, P.dominiosInclusos) * P.dominio;
  const pro = n * H.bancoMb > H.bancoGratisMb * 0.8 || n * H.saidaMb > H.saidaGratisMb * 0.8;
  const ai = n * (H.projetosIa * H.projetoUsd + H.mudancasIa * H.mudancaUsd);
  const cost = { cloudflare: cloud * H.dolar, supabase: pro ? H.supabasePro * H.dolar : 0, ia: ai * H.dolarIa, dominio: H.dominioLksAno / 12 };
  return { ...cost, total: Object.values(cost).reduce((a, b) => a + b), mensalidades: n * (1 - H.comDominio) * 12 };
}
const br = (n) => `R$ ${n.toFixed(2).replace('.', ',')}`;
if (require.main === module) {
  console.log('| Clientes | Cloudflare | Supabase | IA | Domínio da LKS | Total por mês | Mensalidades recebidas |\n|---|---|---|---|---|---|---|');
  for (const n of [10, 30, 50, 100, 500]) { const m = month(n); console.log(`| ${n} | ${br(m.cloudflare)} | ${br(m.supabase)} | ${br(m.ia)} | ${br(m.dominio)} | **${br(m.total)}** | ${br(m.mensalidades)} |`); }
  const up = (test) => { for (let n = 1; n < 1e5; n++) if (test(month(n), n)) return n; return null; };
  console.log(`\nPassa de R$ 70 por mês: ${up((m) => m.total > 70)} clientes. Supabase Pro: ${up((m) => m.supabase > 0)} clientes. Cloudflare acima dos US$ ${P.workersMes}: ${up((m) => m.cloudflare > P.workersMes * H.dolar + 0.01)} clientes.`);
}
module.exports = { month, H };
