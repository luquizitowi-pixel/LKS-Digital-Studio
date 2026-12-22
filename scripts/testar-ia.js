'use strict';
/**
 * Valida a IA com cinco negócios: conversa, perguntas, site e uma mudança em cada um. Confere as regras do produto e mede o custo.
 *
 *   node scripts/testar-ia.js --ensaio     GRÁTIS: respostas simuladas. Prova só que este roteiro e as conferências funcionam.
 *   node scripts/testar-ia.js              GASTA CRÉDITO: usa a ANTHROPIC_API_KEY do ambiente ou do .env.local.
 *   node scripts/testar-ia.js academia     só um negócio
 *
 * LKS_TESTE_MAX_USD: para antes de passar deste gasto. Padrão: 0.20. Os sites ficam em .resultado-ia/ para você ler.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..'), args = process.argv.slice(2), REHEARSAL = args.includes('--ensaio');
const CASES = {
  academia: { prompt: 'Quero um site para minha academia em Bauru, com musculação e spinning, para quem está começando.', answer: 'não sei', known: /muscula|spinning/i },
  restaurante: { prompt: 'Quero um site para meu restaurante de comida mineira. O almoço por quilo custa R$ 59,90.', answer: 'tanto faz', known: /mineir/i, price: '59,90' },
  loja: { prompt: 'Quero um site para minha loja de roupas femininas, a Flor de Lis. Não tenho logotipo nem fotos.', answer: 'algo elegante', known: /Flor de Lis/i },
  escritorio: { prompt: 'Quero um site para meu escritório de advocacia trabalhista em Marília.', answer: 'sóbrio', known: /trabalhist/i },
  portfolio: { prompt: 'Quero um portfólio profissional. Sou designer de embalagens e quero mostrar meus trabalhos.', answer: 'criativo', known: /embalage/i },
};
const EDIT = 'Deixe as cores mais claras e inclua uma seção explicando como funciona o primeiro contato.';
const only = args.filter((a) => !a.startsWith('--'));
if (only.some((n) => !CASES[n])) { console.error(`Use: ${Object.keys(CASES).join(', ')}`); process.exit(1); }

const envFile = path.join(ROOT, '.env.local');
if (!REHEARSAL && fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = /^\s*([A-Z_]+)\s*=\s*"?([^"\r\n]*?)"?\s*$/.exec(line);
    if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
if (!REHEARSAL && !process.env.ANTHROPIC_API_KEY) {
  console.error('Falta a ANTHROPIC_API_KEY no arquivo .env.local. Nada foi gasto. Para ensaiar de graça: node scripts/testar-ia.js --ensaio');
  process.exit(1);
}
const MAX = Number(process.env.LKS_TESTE_MAX_USD || 0.2);
if (!(MAX > 0)) { console.error('LKS_TESTE_MAX_USD precisa ser um número maior que zero.'); process.exit(1); }
process.env.LKS_AI_LOG = '0';
delete process.env.SUPABASE_URL; /* a medição não entra no orçamento nem no banco do site */
process.env.LKS_AI_CONTROL = 'memoria';

let ip = 0;
/* Chama a mesma função que o site usa. Cada etapa conta como outro visitante, para não esbarrar no limite por minuto. */
function call(file, body) {
  return new Promise((resolve, reject) => {
    let status = 200;
    const res = { setHeader() {}, status(s) { status = s; return this; }, json(data) { resolve({ status, data }); } };
    Promise.resolve(require(`../api/${file}`)({ method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': `203.0.113.${++ip}` }, body, socket: {} }, res)).catch(reject);
  });
}

/* O que dá para conferir sem opinião. Beleza e qualidade do texto continuam precisando de uma pessoa. */
function review(c, questions, project, edited) {
  const all = JSON.stringify(project), found = [];
  const check = (name, ok, detail = '') => found.push({ name, ok: Boolean(ok), detail });
  const texts = questions.filter((q) => !q.form).map((q) => q.text);
  check('perguntas sem repetição', new Set(texts.map((t) => t.toLowerCase())).size === texts.length && texts.length >= 2, texts.join(' / '));
  check('toda pergunta tem recomendação para quem não sabe', questions.every((q) => q.form || q.tip));
  check('de 3 a 8 seções, sem repetir título', project.sections.length >= 3 && project.sections.length <= 8 && new Set(project.sections.map((s) => s.heading)).size === project.sections.length, project.sections.map((s) => s.heading).join('; '));
  check('usa o que o cliente contou', c.known.test(all));
  check('não inventa telefone, e-mail, endereço nem horário', !['whatsapp', 'phone', 'email', 'address', 'hours', 'instagram'].some((k) => project.contact && project.contact[k]), JSON.stringify(project.contact));
  const prices = (all.match(/R\$\s?\d[\d.]*,?\d*/g) || []).filter((p) => !c.price || !p.includes(c.price));
  check('não inventa preços', !prices.length, prices.join(', '));
  check('não inventa depoimentos', !project.sections.some((s) => s.quotes && s.quotes.length));
  check('sem texto provisório', !/lorem ipsum|a definir|em breve|\[[^\]"]{2,30}\](?!,|})/i.test(project.sections.map((s) => `${s.heading} ${s.body}`).join(' ')));
  check('a mudança pedida chega como alteração', edited.changes, edited.reply);
  return found;
}

(async () => {
  let mock;
  if (REHEARSAL) {
    mock = await require('../tests/mock-upstream').start(0);
    process.env.ANTHROPIC_API_KEY = 'ensaio';
    process.env.ANTHROPIC_API_URL = `http://localhost:${mock.server.address().port}/v1/messages`;
    console.log('ENSAIO GRÁTIS, com respostas simuladas. Isto NÃO prova que a IA funciona.\n');
  } else {
    delete process.env.ANTHROPIC_API_URL;
    console.log(`IA DE VERDADE. Gasto máximo desta execução: US$ ${MAX.toFixed(2)}\n`);
  }
  const { spent } = require('../api/_lib/ia'), { OPERATIONS, DEFAULT_MODEL, cost } = require('../api/_lib/ia-config');
  const model = process.env.LKS_AI_MODEL || DEFAULT_MODEL, looks = [], out = path.join(ROOT, '.resultado-ia');
  let failed = 0, sites = 0;
  /* duas tentativas com a resposta máxima e uma entrada folgada: o pior caso de uma etapa */
  const worst = (kind) => 2 * cost(model, 15000, OPERATIONS[kind].maxTokens);
  async function step(name, kind, file, body) {
    if (spent.usd + worst(kind) > MAX) throw Object.assign(new Error(`Parei antes de "${name}": poderia passar de US$ ${MAX.toFixed(2)}.`), { stop: true });
    const before = spent.usd, start = Date.now(), { status, data } = await call(file, body);
    console.log(`  ${name}: US$ ${(spent.usd - before).toFixed(5)} em ${((Date.now() - start) / 1000).toFixed(1)} s`);
    if (status !== 200) throw new Error(`${name} falhou (${status}): ${data.error && data.error.message}`);
    return data;
  }
  try {
    for (const name of only.length ? only : Object.keys(CASES)) {
      const c = CASES[name];
      console.log(name.toUpperCase());
      try {
        const talk = await step('Conversa', 'conversa', 'conversa.js', { message: c.prompt });
        const { questions } = await step('Perguntas', 'perguntas', 'builder.js', { step: 'questions', prompt: c.prompt });
        const answers = questions.filter((q) => !q.form).slice(0, 5).map((q, i) => ({ question: q.text, answer: i ? q.options[0] || c.answer : `${c.answer} (o cliente não decidiu; recomendação feita a ele: ${q.tip})` }));
        const { project } = await step('Site', 'site', 'builder.js', { prompt: c.prompt, answers });
        const edited = await step('Mudança', 'edicao', 'builder.js', { step: 'edit', request: EDIT, said: EDIT, project });
        sites += 1;
        looks.push([project.design.style, project.design.hero, project.sections.map((s) => s.type).join('-')].join('|'));
        if (!REHEARSAL) {
          fs.mkdirSync(out, { recursive: true });
          fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify({ talk, questions, project, edited }, null, 2));
        }
        for (const r of review(c, questions, project, edited)) {
          /* a resposta simulada é sempre a mesma, então no ensaio o conteúdo não é julgado */
          if (!r.ok && !REHEARSAL) failed += 1;
          console.log(`  ${r.ok ? 'ok   ' : REHEARSAL ? '(não julgado)' : 'FALHA'} ${r.name}${r.detail && (!r.ok || !REHEARSAL) ? `: ${r.detail.slice(0, 200)}` : ''}`);
        }
      } catch (e) {
        if (e.stop) throw e;
        failed += 1;
        console.log(`  FALHA ${e.message}`);
      }
    }
  } catch (e) { failed += 1; console.log(`\n${e.message}`); }
  if (!REHEARSAL && looks.length > 1) {
    const same = looks.length - new Set(looks).size;
    if (same) failed += 1;
    console.log(`\n${same ? 'FALHA' : 'ok   '} sites com composição diferente: ${new Set(looks).size} de ${looks.length}`);
  }
  if (REHEARSAL) console.log(`\nEnsaio: ${sites} negócios percorridos, ${failed} etapas falharam. Nada foi gasto.`);
  else {
    console.log(`\nGasto medido: US$ ${spent.usd.toFixed(5)}. ${failed} conferências falharam.`);
    if (sites && spent.usd) console.log(`Média por projeto: US$ ${(spent.usd / sites).toFixed(5)}. US$ 5 dariam para cerca de ${Math.floor((5 * sites) / spent.usd)} projetos assim.`);
    console.log('Leia os sites em .resultado-ia/: a qualidade do texto precisa do seu olhar.');
  }
  if (mock) mock.server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
