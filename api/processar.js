'use strict';
/** Fila da plataforma. O Worker da hospedagem chama a cada minuto; nada aqui depende de uma tela aberta. */
const S = require('./_lib/security');
const D = require('./_lib/plataforma');
const M = require('./_lib/publicacao');
const H = require('./_lib/hospedagem');
const MP = require('./_lib/mercadopago');
const Domains = require('./_lib/dominios');
const Mail = require('./_lib/avisos');

const grace = () => { const n = D.env('LKS_GRACE_DAYS'); return /^\d{1,2}$/.test(n) ? Number(n) : 7; };
const { workers } = require('./_lib/rede');
/* Na Cloudflare cada parte roda separada (nuvem/entrada.mjs). Sem ?parte= roda tudo, como na Vercel e no computador. */
const PARTS = { pagamentos: ['pagamentos', 'renovacoes', 'vencimentos', 'sincronizar'], publicar: ['insistir', 'publicar'], avisos: ['copias', 'avisos'], vigiar: ['vigiar'], dominios: ['dominios'], limpar: ['consumo', 'limpar'] };
const STEPS = [
  ['pagamentos', async () => { if (MP.configured()) await require('./pagamentos').check(); }],
  ['renovacoes', async () => { if (MP.configured()) for (const id of await require('./pagamentos').checkRenewals()) await M.syncSite(id); }],
  ['vencimentos', async () => { await D.rpc('lks_due', { p_grace_days: grace() }); await require('./pagamentos').expire(grace()); }],
  ['sincronizar', async () => { for (const id of await D.rpc('lks_unsynced')) await M.syncSite(id); }],
  ['insistir', async () => { if (await D.rpc('lks_hit', { p_key: 'insistir', p_max: 1, p_seconds: 240 })) await M.insist(); }],
  ['publicar', async (until) => { while (Date.now() < until && await M.next()) if (workers()) break; /* uma por minuto cabe no teto de chamadas; o resto continua na fila */ }],
  ['vigiar', async () => { if (await D.rpc('lks_hit', { p_key: 'vigiar', p_max: 1, p_seconds: 280 })) await M.watch(); }],
  ['copias', async () => { if (await D.rpc('lks_hit', { p_key: 'copias', p_max: 1, p_seconds: 3600 })) await D.rpc('lks_backup_watch'); }],
  ['avisos', async () => { if (Mail.configured()) await Mail.deliver(); }],
  ['dominios', async () => { if (Domains.configured()) await Domains.checkDue(); }],
  ['consumo', async () => {
    if (!(await D.rpc('lks_hit', { p_key: 'consumo', p_max: 1, p_seconds: 900 }))) return;
    /* o dia de ontem é lido de novo: o último bloco pode ter chegado depois da virada */
    for (const ago of [1, 0]) {
      const day = new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10), { sites } = await H.usage(day);
      if (Object.keys(sites).length) await D.rpc('lks_put_usage', { p_day: day, p_sites: sites });
    }
  }],
  ['limpar', async () => {
    await M.cleanup();
    if (!(await D.rpc('lks_hit', { p_key: 'faxina', p_max: 1, p_seconds: 3600 }))) return;
    await D.rpc('lks_housekeeping');
    await D.rpc('lks_shop_expire');
    for (const a of await D.rpc('lks_unused_assets')) await H.dropAsset(a.site, a.name);
  }],
];
module.exports = async function handler(req, res) {
  S.setCommonHeaders(res);
  if (req.method !== 'POST') return S.sendError(res, 405, 'method_not_allowed', 'Método não permitido.');
  if (!D.configured() || !D.env('LKS_CRON_SECRET')) return S.sendError(res, 503, 'not_configured', 'A fila ainda não está configurada.');
  if (!D.sameSecret(String(req.headers.authorization || '').replace(/^Bearer /, ''), D.env('LKS_CRON_SECRET'))) return S.sendError(res, 401, 'unauthorized', 'Não autorizado.');
  const part = PARTS[new URL(req.url, 'http://x').searchParams.get('parte')];
  const until = Date.now() + 25000, done = {};
  if (!part || part === PARTS.publicar) await M.beat().catch((e) => console.error('fila', 'sinal', e.code)); /* prova de que a fila está viva: sem ela, a LKS não cobra ninguém */
  /* Uma etapa com defeito não impede as outras. */
  for (const [name, work] of STEPS.filter(([n]) => !part || part.includes(n))) {
    try { await work(until); done[name] = 'ok'; } catch (e) { done[name] = e.code || 'erro'; console.error('fila', name, e.code || e.message); }
  }
  return res.status(200).json({ ok: Object.values(done).every((v) => v === 'ok'), etapas: done });
};
