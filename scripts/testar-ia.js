'use strict';
/**
 * Mede o custo real da IA com a sua chave: faz uma conversa, as perguntas, um site e uma mudança.
 * Uso: node scripts/testar-ia.js   (lê ANTHROPIC_API_KEY do ambiente ou do arquivo .env.local)
 * Gasta crédito de verdade: normalmente menos de US$ 0,02 no total.
 */
const fs = require('fs');
const path = require('path');

const env = path.join(__dirname, '..', '.env.local');
if (fs.existsSync(env)) {
  for (const line of fs.readFileSync(env, 'utf8').split('\n')) {
    const m = /^\s*([A-Z_]+)\s*=\s*"?([^"\r\n]*?)"?\s*$/.exec(line);
    if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('Falta a ANTHROPIC_API_KEY no arquivo .env.local. Nada foi gasto.');
  process.exit(1);
}
process.env.LKS_AI_LOG = '0';
delete process.env.SUPABASE_URL; /* a medição não entra no orçamento nem no banco do site */
process.env.LKS_AI_CONTROL = 'memoria';
const { spent } = require('../api/_lib/ia');

/* Chama a mesma função que o site usa. */
function call(file, body) {
  return new Promise((resolve, reject) => {
    let status = 200;
    const res = { setHeader() {}, status(s) { status = s; return this; }, json(data) { resolve({ status, data }); } };
    Promise.resolve(require(`../api/${file}`)({ method: 'POST', headers: { 'content-type': 'application/json' }, body, socket: {} }, res)).catch(reject);
  });
}
async function step(name, file, body, show) {
  const before = spent.usd, start = Date.now();
  const { status, data } = await call(file, body);
  const line = `${name}: US$ ${(spent.usd - before).toFixed(5)} em ${((Date.now() - start) / 1000).toFixed(1)} s`;
  if (status !== 200) throw new Error(`${line}\n  Falhou (${status}): ${data.error && data.error.message}`);
  console.log(`${line}\n  ${show(data)}`);
  return data;
}

(async () => {
  const prompt = 'Quero um site para minha padaria em Bauru, com pães artesanais, bolos e encomendas.';
  await step('Conversa', 'conversa.js', { message: prompt }, (d) => `Resposta: ${d.reply}`);
  const { questions } = await step('Perguntas', 'builder.js', { step: 'questions', prompt }, (d) => d.questions.map((q) => q.text).join(' / '));
  const answers = questions.slice(0, 5).map((q) => ({ question: q.text, answer: q.options[0] || 'Pode escolher por mim' }));
  const { project } = await step('Criar o site', 'builder.js', { prompt, answers }, (d) => `${d.project.title}, ${d.project.sections.length} seções: ${d.project.sections.map((s) => s.heading).join('; ')}`);
  const request = 'Deixe as cores mais claras e inclua uma seção explicando como encomendar.';
  await step('Mudar o site', 'builder.js', { step: 'edit', request, said: request, project }, (d) => `${d.reply} (${d.changes ? Object.keys(d.changes).join(', ') : 'nada mudou'})`);
  console.log(`\nTotal medido: US$ ${spent.usd.toFixed(5)}. Com US$ 5 de crédito, cerca de ${Math.floor(5 / spent.usd)} projetos como este.`);
})().catch((e) => { console.error(e.message); process.exit(1); });
