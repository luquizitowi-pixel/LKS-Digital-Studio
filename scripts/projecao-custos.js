'use strict';
/**
 * Quantos clientes cabem nos planos grátis e quanto custa a IA: node scripts/projecao-custos.js [nome=valor ...]
 * Tetos: api/_lib/custos.js. O consumo de cada cliente é HIPÓTESE, porque ainda não há clientes para medir.
 * Troque pelos números do painel quando existirem. Ex.: node scripts/projecao-custos.js visitas=1000 guardadoMb=8
 */
const { FREE } = require('../api/_lib/custos');
const H = {
  visitas: 1000,          // visitas por site, por mês
  pedidos: 4,             // pedidos à hospedagem em cada visita (página, estilo e fotos; o navegador guarda parte)
  filaDia: 7200,          // pedidos por dia da fila da LKS, que divide o mesmo teto da conta
  guardadoMb: 5,          // fotos e publicações guardadas por cliente
  bancoMb: 1,             // espaço no banco por cliente
  emails: 6,              // avisos por cliente, por mês
  projetosIa: 3,          // projetos conversados com a IA por cliente, por mês, contando quem não comprou
  mudancasIa: 10,         // mudanças pedidas à IA por cliente, por mês
  projetoUsd: 0.012,      // conversa, criação e 3 mudanças (estimativa pela tabela de preços; não medida com a IA real)
  mudancaUsd: 0.001,      // uma mudança (idem)
  dolarIa: 6.8287,        // R$ por dólar no crédito da IA, com impostos
  dominioLksAno: 40,      // R$ do domínio da LKS, por ano
};
for (const a of process.argv.slice(2)) { const [k, v] = a.split('='); if (!(k in H) || !Number.isFinite(Number(v))) { console.error(`Não conheço "${a}". Opções: ${Object.keys(H).join(', ')}`); process.exit(1); } H[k] = Number(v); }

const MB = 1024 * 1024;
/** Clientes que cabem em cada teto grátis. O menor deles é o limite da LKS. */
const room = () => ({
  acessos: Math.floor((FREE.acessosDia - H.filaDia) * 30 / (H.visitas * H.pedidos)), arquivos: Math.floor(FREE.arquivos / MB / H.guardadoMb), banco: Math.floor(FREE.banco / MB * 0.8 / H.bancoMb), emails: Math.floor(FREE.emailsMes / H.emails),
});
const month = (n) => { const ia = n * (H.projetosIa * H.projetoUsd + H.mudancasIa * H.mudancaUsd) * H.dolarIa, dominio = H.dominioLksAno / 12; return { servicos: 0, ia, dominio, total: ia + dominio }; };
const br = (n) => `R$ ${n.toFixed(2).replace('.', ',')}`;
if (require.main === module) {
  const r = room(), least = Math.min(...Object.values(r));
  console.log('| Teto grátis | Clientes que cabem |\n|---|---|'); for (const [k, v] of Object.entries(r)) console.log(`| ${k} | ${v} |`);
  console.log(`\nO primeiro teto chega perto de ${least} clientes.\n\n| Clientes | Serviços | IA | Domínio da LKS | Total por mês |\n|---|---|---|---|---|`);
  for (const n of [10, 30, 50, least]) { const m = month(n); console.log(`| ${n} | ${br(m.servicos)} | ${br(m.ia)} | ${br(m.dominio)} | **${br(m.total)}** |`); }
}
module.exports = { room, month, H };
