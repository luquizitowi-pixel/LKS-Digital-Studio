'use strict';

/** Provedor de IA e Formspree simulados — apenas para testes locais. */
const http = require('http');

function start(port = 4010) {
  const state = { chatCalls: [], formCalls: [], photoCalls: [], mode: 'ok' };

  const server = http.createServer((req, res) => {
    let raw = '';

    req.on('data', (c) => (raw += c));

    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};

      if (req.url.startsWith('/v1/search')) {
        const query = new URL(req.url, 'http://x').searchParams.get('query');
        state.photoCalls.push({ query, key: req.headers.authorization });
        if (state.mode === 'fail') { res.statusCode = 500; return res.end('x'); }
        res.setHeader('content-type', 'application/json');
        const host = query.includes('hostile') ? 'evil.example' : 'images.pexels.com';
        return res.end(JSON.stringify({ photos: [1, 2, 3].map((n) => ({
          url: `https://www.pexels.com/photo/foto-${n}/`, photographer: `Autor ${n}`, alt: `Foto de ${query}`,
          src: { original: `https://${host}/photos/${n}/foto-${n}.jpeg` }
        })) }));
      }

      if (req.url.startsWith('/v1/messages')) {
        state.chatCalls.push({ headers: req.headers, body });

        if (state.mode === 'fail') {
          res.statusCode = 500;
          return res.end('{"error":"x"}');
        }

        if (state.mode === 'slow') {
          return setTimeout(() => {
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify({
              content: [{ type: 'text', text: 'Resposta lenta' }]
            }));
          }, 1500);
        }

        if (state.mode === 'empty') {
          res.setHeader('content-type', 'application/json');
          return res.end(JSON.stringify({ content: [] }));
        }

        if (typeof body.system === 'string' && body.system.includes('LKS Estúdio')) {
          const blocks = body.messages[0].content;
          const context = blocks[blocks.length - 1].text;
          const said = context.split('Mensagem nova do cliente:\n')[1];
          const acao = /quero um site/i.test(said) ? 'perguntas' : /mude|nova versão/i.test(said) ? 'criar' : 'conversar';
          const answer = {
            resposta: acao === 'perguntas' ? 'Que ideia boa!' : `Entendi: ${said}`, acao,
            anexos: blocks.slice(0, -1).map((b, i) => `Nota do anexo ${i + 1}`),
            lembrar: /padaria/i.test(said) ? ['Tem uma padaria em Bauru'] : []
          };
          res.setHeader('content-type', 'application/json');
          if (state.mode === 'refusal') return res.end(JSON.stringify({ stop_reason: 'refusal', content: [{ type: 'text', text: 'parcial' }] }));
          const text = state.mode === 'plain' ? 'Olá! Resposta sem JSON.' : state.mode === 'cut' ? '{"resposta":"corta' : 'Aqui está:\n```json\n' + JSON.stringify(answer) + '\n```';
          return res.end(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text }] }));
        }

        if (typeof body.system === 'string' && body.system.includes('LKS Perguntas')) {
          const questions = state.mode === 'bad-questions' ? [{ text: 'Só uma?', options: [] }] : [
            { text: 'Qual cor combina com a sua marca?', options: ['Azul', 'Verde'], extra: 'x' },
            { text: 'Deseja um catálogo?', options: ['Sim', 'Não'] },
            { text: 'O que mais deseja adicionar?', options: ['Sobre nós', 'Galeria'], multiple: true }
          ];
          res.setHeader('content-type', 'application/json');
          return res.end(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ questions }) }] }));
        }

        const isBuilder =
          typeof body.system === 'string' &&
          body.system.includes('LKS Builder');

        if (isBuilder) {
          res.setHeader('content-type', 'application/json');

          if (state.mode === 'invalid-json') {
            return res.end(JSON.stringify({
              content: [{ type: 'text', text: 'Isto não é JSON.' }]
            }));
          }

          if (state.mode === 'invalid-project') {
            return res.end(JSON.stringify({
              content: [{ type: 'text', text: '{"title":"Projeto inválido"}' }]
            }));
          }

          const generated = {
            title: 'Site de teste',
            tagline: 'Um projeto criado para testes.',
            design: {
              concept: 'Tons quentes para lembrar pão saindo do forno.',
              style: 'organic', type: 'fraunces', hero: 'overlap', header: 'left', buttons: 'pill', cards: 'flat', corners: 'round', motif: 'leaves', angle: 160,
              palette: { primary: '#4B2E20', secondary: '#805339', accent: '#D08C45', background: '#fbf5ea', surface: '#f0e2cb' }
            },
            sections: [
              {
                type: 'hero',
                heading: 'Bem-vindo',
                body: 'Conteúdo de demonstração para validar o construtor.',
                items: ['Conheça nossos serviços']
              },
              { type: 'catalog', heading: 'Catálogo', body: 'Nossos produtos.', items: ['Pães', 'Bolos'], photo: 'bakery shelf', photos: ['fresh bread loaf', 'homemade cake'] },
              { type: 'faq', heading: 'Dúvidas', body: 'O que mais perguntam.', faq: [{ q: 'Fazem encomendas?', a: 'Fale com a gente para combinar.' }] }
            ],
            contact: { whatsapp: '(14) 99999-0000', phone: '1133334444', address: 'Rua das Flores, 10', hours: 'seg a sab 6h às 20h', instagram: '@padarianova' }
          };

          if (state.mode === 'extra-fields') {
            generated.title = '  Site de\u0000 teste ';
            generated.script = 'alert(1)';
            generated.design = { style: 'constructor', hero: 'x} body{display:none', motif: ['leaves'], angle: '1deg;', palette: { primary: 'red;}', secondary: 'url(//mal)' }, css: '*{}' };
            generated.sections[0].html = '<script>alert(1)</script>';
          }

          return res.end(JSON.stringify({
            content: [{
              type: 'text',
              text: JSON.stringify(generated)
            }]
          }));
        }

        const last = body.messages[body.messages.length - 1].content;

        res.setHeader('content-type', 'application/json');

        return res.end(JSON.stringify({
          content: [{
            type: 'text',
            text: `Resposta simulada de ${body.system.match(/LKS \w+/)[0]} para: ${last}`
          }]
        }));
      }

      if (req.url.startsWith('/f/')) {
        state.formCalls.push({ url: req.url, body });

        if (state.mode === 'formfail') {
          res.statusCode = 500;
          return res.end('{}');
        }

        res.setHeader('content-type', 'application/json');
        return res.end('{"ok":true}');
      }

      res.statusCode = 404;
      res.end();
    });
  });

  return new Promise((resolve) => {
    server.listen(port, () => resolve({ server, state }));
  });
}

module.exports = { start };
