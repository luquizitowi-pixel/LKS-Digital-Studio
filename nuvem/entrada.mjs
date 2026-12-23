/**
 * A LKS na Cloudflare: atende /api/* com as mesmas funções da Vercel. As páginas são arquivos estáticos (wrangler.toml).
 * Este arquivo só traduz: o pedido da Cloudflare vira o req/res que as funções já conhecem. Nenhuma regra mora aqui.
 */
import chat from '../api/chat.js';
import contact from '../api/contact.js';
import builder from '../api/builder.js';
import photos from '../api/photos.js';
import conversa from '../api/conversa.js';
import auth from '../api/auth.js';
import conta from '../api/conta.js';
import projetos from '../api/projetos.js';
import publicacao from '../api/publicacao.js';
import pagamentos from '../api/pagamentos.js';
import admin from '../api/admin.js';
import processar from '../api/processar.js';
import vercel from '../vercel.json';

/* Na Cloudflare só a borda dela diz quem é o visitante. Fica no código para não depender de alguém lembrar de configurar. */
process.env.LKS_PROXY = 'cloudflare';

/* Fotos ilustrativas dos modelos: lidas da pasta pública, para não pesarem dentro do programa. */
let publico;
globalThis.LKS_ARQUIVO = async (name) => {
  const response = await publico.fetch(`https://publico.interno/${name}`);
  if (!response.ok) throw new Error(`arquivo ausente: ${name}`);
  return Buffer.from(await response.arrayBuffer());
};

const ROUTES = new Map(Object.entries({ chat, contact, builder, photos, conversa, auth, conta, projetos, publicacao, pagamentos, admin, processar }));
/* As proteções do navegador têm uma lista só: a do vercel.json. */
const HEADERS = vercel.headers.find((h) => h.source === '/(.*)').headers;
const MAX_BODY = 4608 * 1024; /* o mesmo teto da Vercel (4,5 MB) */
const FORGED = /^(x-vercel-|x-real-ip$|x-forwarded-(for|host)$)/;

const reply = (status, code, message) => new Response(JSON.stringify({ error: { code, message } }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
function protect(response) {
  for (const h of HEADERS) if (!response.headers.has(h.key)) response.headers.set(h.key, h.value);
  return response;
}

/** Conta enquanto chega: quem mente no tamanho é cortado no limite, sem encher a memória. Devolve null se passar. */
async function readBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY) return null;
  if (!request.body) return '';
  const parts = [];
  let size = 0;
  for await (const chunk of request.body) { size += chunk.length; if (size > MAX_BODY) return null; parts.push(chunk); }
  return Buffer.concat(parts).toString('utf8');
}

function call(handler, request, raw) {
  const url = new URL(request.url), headers = Object.fromEntries([...request.headers].filter(([k]) => !FORGED.test(k)));
  headers.host = url.host;
  let body = raw || undefined;
  if (raw && String(headers['content-type'] || '').includes('application/json')) { try { body = JSON.parse(raw); } catch (_) { /* a função recusa o texto inválido */ } }
  const req = { method: request.method, url: url.pathname + url.search, headers, body, query: Object.fromEntries(url.searchParams) };
  return new Promise((resolve, reject) => {
    const out = new Headers();
    const res = {
      statusCode: 200, headersSent: false,
      setHeader(name, value) { out.delete(name); for (const v of [value].flat()) out.append(name, String(v)); return res; },
      getHeader: (name) => out.get(name) ?? undefined,
      removeHeader(name) { out.delete(name); },
      status(code) { res.statusCode = code; return res; },
      json(data) { if (!out.has('Content-Type')) out.set('Content-Type', 'application/json; charset=utf-8'); return res.end(JSON.stringify(data)); },
      end(data) {
        if (res.headersSent) return res;
        res.headersSent = true;
        const empty = request.method === 'HEAD' || [204, 304].includes(res.statusCode);
        resolve(new Response(empty ? null : data ?? null, { status: res.statusCode, headers: out }));
        return res;
      },
    };
    Promise.resolve().then(() => handler(req, res)).then(() => { if (!res.headersSent) reject(new Error('a função terminou sem responder')); }, reject);
  });
}

async function api(request, env, ctx) {
  publico = env && env.PUBLICO;
  const name = /^\/api\/([a-z]+)$/.exec(new URL(request.url).pathname), handler = name && ROUTES.get(name[1]);
  if (!handler) return reply(404, 'not_found', 'Não encontrado.');
  const raw = await readBody(request);
  if (raw === null) return reply(413, 'too_large', 'O envio é grande demais.');
  const work = call(handler, request, raw);
  /* Se a pessoa fechar a página, o trabalho ainda tem até 30 segundos para terminar e acertar a conta da IA. */
  ctx.waitUntil(work.catch(() => { /* respondido abaixo */ }));
  return work;
}

export default {
  async fetch(request, env, ctx) {
    try { return protect(await api(request, env, ctx)); } catch (e) {
      console.error('api', new URL(request.url).pathname, (e && e.stack) || 'erro');
      return protect(reply(500, 'internal', 'Erro interno.'));
    }
  },
  /** A cada minuto acorda a fila: publicações, pagamentos, domínios, vencimentos e avisos. */
  async scheduled(event, env, ctx) {
    if (!process.env.LKS_CRON_SECRET) return;
    /* No plano grátis cada execução pode fazer 50 chamadas para fora. Uma parte por execução: uma cheia não atrasa as outras. */
    await Promise.all(['pagamentos', 'publicar', 'avisos', 'dominios', 'limpar'].map(async (part) => {
      const request = new Request(`https://fila.interna/api/processar?parte=${part}`, { method: 'POST', headers: { Authorization: `Bearer ${process.env.LKS_CRON_SECRET}` } });
      try {
        const response = env && env.EU ? await env.EU.fetch(request) : await api(request, env, ctx), result = await response.json();
        if (!response.ok || !result.ok) console.error('fila', part, response.status, JSON.stringify(result.etapas || (result.error && result.error.code)));
      } catch (e) { console.error('fila', part, e && e.message); }
    }));
  },
};
