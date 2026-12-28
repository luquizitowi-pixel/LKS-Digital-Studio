'use strict';
/**
 * Preços e catálogo de cobranças. O valor cobrado sai sempre daqui; a tela só mostra.
 * O proprietário muda no painel (tabela lks_prices). Estes são os valores iniciais, iguais aos de js/config.js (um teste confere).
 */
const D = require('./plataforma');
const DEFAULT = Object.freeze({ publicacao: 5990, mes: 1490, ano: 14990 });

const catalog = (p) => ({
  publicacao: { centavos: p.publicacao + p.mes, nome: 'Publicação do site + 1º mês de hospedagem' },
  mensalidade: { centavos: p.mes, nome: 'Hospedagem do site por 1 mês' },
  /* o domínio é anual e se soma à hospedagem, que continua mensal */
  publicacao_dominio: { centavos: p.publicacao + p.mes + p.ano, nome: 'Publicação do site + 1º mês de hospedagem + 1 ano de domínio próprio' },
  dominio: { centavos: p.ano, nome: 'Domínio próprio por 1 ano' },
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
  /* Banco ainda sem a migração 013: guarda preços e regras antigos. Mostra os aprovados e não cobra ninguém (veja charge). */
  if (value.modelo !== 2) value = DEFAULT;
  kept = { at: Date.now(), value };
  return value;
}
/** Preços para cobrar. Só com o banco que separa hospedagem e domínio: cobrar um valor e liberar outra coisa seria pior que não vender. */
async function charge() {
  const value = await load(true);
  if (value.modelo !== 2) { console.error('preços', 'falta a migração 013'); throw new D.AppError('payment_not_configured'); }
  return catalog(value);
}
/** Para mostrar: se o banco não responder, usa o último valor conhecido. */
const show = async () => { try { return D.configured() ? await load() : DEFAULT; } catch (_) { return kept ? kept.value : DEFAULT; } };
const forget = () => { kept = null; };
const money = (cents) => `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`;

module.exports = { DEFAULT, catalog, load, charge, show, forget, money };
