'use strict';
/**
 * Preços e catálogo de cobranças. O valor cobrado sai sempre daqui; a tela só mostra.
 * O proprietário muda no painel (tabela lks_prices). Estes são os valores iniciais, iguais aos de js/config.js (um teste confere).
 */
const D = require('./plataforma');
const DEFAULT = Object.freeze({ publicacao: 2990, mes: 1200, ano: 7990 });

const catalog = (p) => ({
  publicacao: { centavos: p.publicacao + p.mes, nome: 'Publicação do site + 1º mês de hospedagem' },
  mensalidade: { centavos: p.mes, nome: 'Hospedagem do site por 1 mês' },
  publicacao_dominio: { centavos: p.publicacao + p.ano, nome: 'Publicação do site + 1 ano com domínio próprio' },
  dominio: { centavos: p.ano, nome: 'Site com domínio próprio por 1 ano' },
});

let kept = null;
/** Preços em vigor. Sem resposta do banco dá erro: a LKS não cobra um valor que pode estar velho. */
async function load(fresh) {
  if (!fresh && kept && Date.now() - kept.at < 60000) return kept.value;
  let value;
  try { value = await D.rpc('lks_prices_get'); } catch (e) {
    if (e.detail !== 'PGRST202') throw e; /* banco ainda sem a migração 010: valem os iniciais */
    value = DEFAULT;
  }
  kept = { at: Date.now(), value };
  return value;
}
/** Para mostrar: se o banco não responder, usa o último valor conhecido. */
const show = async () => { try { return D.configured() ? await load() : DEFAULT; } catch (_) { return kept ? kept.value : DEFAULT; } };
const forget = () => { kept = null; };
const money = (cents) => `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`;

module.exports = { DEFAULT, catalog, load, show, forget, money };
