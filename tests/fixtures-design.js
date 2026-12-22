'use strict';
/** Projetos com identidades sorteadas (semente fixa) para os testes de navegador. */
const D = require('../api/_lib/design');
const P = require('../js/site-projeto');
const random = D.seeded(2026);
const pick = (list) => list[Math.floor(random() * list.length)];
const color = () => `#${Math.floor(random() * 0xffffff).toString(16).padStart(6, '0')}`;
const items = ['Atendimento individualizado', 'Projetos sob medida', 'Sustentabilidade', 'Entrega', 'Desenvolvimento', 'Consultoria'];

const projects = Array.from({ length: 42 }, (_, i) => {
  const title = `Empreendimentos ${i + 1}`;
  const design = { style: Object.keys(D.STYLES)[i % 14], angle: Math.floor(random() * 360), palette: {} };
  for (const k of ['primary', 'secondary', 'accent', 'background', 'surface']) design.palette[k] = color();
  for (const k of Object.keys(D.OPTIONS)) design[k] = D.OPTIONS[k][(i + Math.floor(random() * 2)) % D.OPTIONS[k].length];
  const types = Object.keys(D.LAYOUTS).sort(() => random() - 0.5).slice(0, 5);
  const sections = ['hero', ...types].map((type) => ({
    type, layout: type === 'hero' ? undefined : pick(D.LAYOUTS[type]), tone: pick(D.TONES),
    heading: pick(['Responsabilidade', 'Tudo começa por aqui', 'Desenvolvimento e acompanhamento de projetos residenciais']),
    body: 'Um texto de tamanho comum para conferir a composição em telas pequenas e grandes.',
    ...(type === 'faq' ? { faq: items.slice(0, 4).map((q) => ({ q: `${q}?`, a: 'Uma resposta curta e direta.' })) } : type === 'prices' ? { offers: items.slice(0, 3).map((name) => ({ name, price: 'R$ 1.250,00', note: 'Pagamento combinado' })) }
      : type === 'testimonials' ? { quotes: items.slice(0, 3).map((name) => ({ name, text: 'Um comentário de tamanho comum sobre o atendimento.' })) } : { items: items.slice(0, Math.floor(random() * 7)), details: i % 2 ? items.map(() => 'Uma descrição curta do item.') : [] }),
  }));
  const looks = D.arrangeSections(sections, title, design.hero);
  return P.clean({ title, tagline: 'Uma frase que resume a marca', design: D.sanitizeDesign(design, { seedText: title }), sections: sections.map((s, n) => ({ ...s, ...looks[n] })),
    contact: { whatsapp: '14999990000', address: 'Avenida das Nações Unidas, 1500, Bauru', hours: 'seg a sab 8h às 18h', instagram: 'empreendimentos.bauru', email: 'atendimento@empreendimentos.com.br' }, float: i % 3 === 0, pages: i % 5 === 0 ? ['Início', 'Mais'] : [] });
});
if (require.main === module) process.stdout.write(JSON.stringify(projects));
module.exports = projects;
