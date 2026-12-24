'use strict';
/**
 * Tudo o que decide quanto a IA pode gastar, em um lugar só: modelo, preços, tamanho de cada operação e limites de uso.
 * O orçamento em dólares fica no banco (lks_ai_config) e o proprietário muda pelo painel.
 */
const DEFAULT_MODEL = 'claude-haiku-5-5';
/* Modelos antigos recusam o nível de esforço. */
const NO_EFFORT = /claude-(3|haiku-4|sonnet-4-5|sonnet-4-2|opus-4-[012])/;
/* US$ por milhão de tokens [entrada, saída]. Modelo fora da lista conta pelo preço mais alto dela. */
const PRICES = [[/haiku-5/, 0.1, 0.5], [/haiku/, 1, 5], [/sonnet-5/, 2, 10], [/opus-5/, 5, 25], [/./, 10, 50]];

/**
 * Cada operação: nome no registro de gasto, resposta máxima (o raciocínio conta junto), tempo e quantos pedidos por pessoa.
 * with: operações contadas juntas. Os números valem por conta ou visita; ver rules() para endereço de internet e projeto.
 */
const OPERATIONS = Object.freeze({
  chat: { label: 'atendimento', maxTokens: 2000, timeoutMs: 25000, minute: 6, hour: 60, day: 150, month: 1000 },
  conversa: { label: 'conversa', maxTokens: 2500, timeoutMs: 45000, minute: 8, hour: 60, day: 200, month: 1500, with: ['anexos'] },
  anexos: { label: 'conversa', maxTokens: 2500, timeoutMs: 45000, hour: 15, day: 40, month: 200, also: 'conversa' },
  resumo: { label: 'resumo', maxTokens: 8500, timeoutMs: 55000, hour: 6, day: 12, month: 60 },
  perguntas: { label: 'perguntas', maxTokens: 3000, timeoutMs: 55000, minute: 3, hour: 20, day: 40, month: 250 },
  site: { label: 'site', maxTokens: 12000, timeoutMs: 55000, minute: 3, hour: 20, day: 40, month: 200 },
  edicao: { label: 'edição', maxTokens: 7000, timeoutMs: 55000, minute: 6, hour: 40, day: 150, month: 1000 },
  conferencia: { label: 'conferencia', maxTokens: 400, timeoutMs: 20000, hour: 30, day: 100, month: 1000 },
});
const WINDOWS = { minute: 60, hour: 3600, day: 86400, month: 30 * 86400 };
/* Pedidos ao mesmo tempo. O estúdio deixa trabalhar em mais de uma conversa. */
const OPEN = Object.freeze({ user: 3, session: 3, ip: 6 });
/* Nenhuma chamada passa disto na entrada, qualquer que seja a rota. */
const MAX_INPUT_TOKENS = 250000;

/* Pesquisa na internet: preço de cada uma e o quanto os textos achados podem somar na entrada. Só conta quando está ligada (equipe.js). */
const SEARCH_USD = 0.01, SEARCH_TOKENS = 20000;

/** Regras que o banco confere antes de aceitar o pedido. */
function rules(kind, logged) {
  const list = [], op = OPERATIONS[kind];
  const add = (scope, spec, kinds, factor = 1, windows = ['minute', 'hour', 'day', 'month']) => {
    for (const w of windows) if (spec[w]) list.push({ scope, kinds, seconds: WINDOWS[w], max: spec[w] * factor });
  };
  const all = (spec, kinds) => {
    if (logged) {
      add('user', spec, kinds);
      add('project', spec, kinds, 1, ['hour', 'day', 'month']);
      add('ip', spec, kinds, 4, ['minute', 'hour']); /* escritório ou família na mesma internet */
    } else {
      add('session', spec, kinds);
      add('ip', spec, kinds, 1, ['minute', 'hour']);
      add('ip', spec, kinds, 2, ['day']); /* no celular, várias pessoas saem pelo mesmo endereço */
    }
  };
  all(op, [kind, ...(op.with || [])]);
  if (op.also) all(OPERATIONS[op.also], [op.also, ...OPERATIONS[op.also].with]);
  return list;
}

function cost(model, input, output) {
  const [, i, o] = PRICES.find((p) => p[0].test(model));
  // Haiku 5.5 cobra 5 vezes mais quando o pedido passa de 100 mil tokens.
  const factor = /haiku-5/.test(model) && input > 100000 ? 5 : 1;
  return ((input * i + output * o) / 1e6) * factor;
}
/**
 * Tokens de entrada, estimados para mais antes da chamada: em português, um token tem de 3 a 4 letras.
 * Serve só para reservar; o valor que fica é o que a Anthropic informa na resposta.
 */
function estimate(system, messages) {
  let n = String(system || '').length / 3;
  for (const m of messages) {
    for (const b of typeof m.content === 'string' ? [{ type: 'text', text: m.content }] : m.content) {
      if (b.type === 'text') n += b.text.length / 3;
      else if (b.type === 'image') n += 5000;
      else n += b.source && b.source.type === 'text' ? b.source.data.length / 3 : 50000; /* PDF de até 15 páginas */
    }
  }
  return Math.ceil(n) + 50;
}

module.exports = { DEFAULT_MODEL, NO_EFFORT, OPERATIONS, OPEN, MAX_INPUT_TOKENS, rules, cost, estimate, SEARCH_USD, SEARCH_TOKENS };
