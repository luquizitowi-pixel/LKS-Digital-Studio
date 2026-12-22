'use strict';
/** Painel da equipe. Toda ação exige estar em lks_admins e fica na auditoria, inclusive quando é recusada. */
const D = require('./_lib/plataforma');
const M = require('./_lib/publicacao');
const MP = require('./_lib/mercadopago');
const costs = require('./_lib/custos');

const text = (v, max) => String(v || '').trim().slice(0, max);
const page = (v) => (/^\d{1,4}$/.test(v) ? Number(v) * 25 : 0);
const PER = 25;
const ORDER = 'id,project_id,project_title,kind,amount_cents,status,payment_id,payment_method,refunded_cents,period_to,paid_at,created_at';
async function details(id) {
  const data = await D.rpc('lks_admin_project', { p_project: D.needId(id) });
  if (!data) throw new D.AppError('not_found');
  const [orders, events] = await Promise.all([D.select(`lks_orders?project_id=eq.${id}&select=${ORDER}&order=created_at.desc&limit=50`), D.select(`lks_audit?project_id=eq.${id}&select=id,at,actor_kind,action,result,detail&order=id.desc&limit=50`)]);
  return { ...data, url: data.site.slug ? M.publicUrl(M.slugHost(data.site.slug)) : null, pedidos: orders, eventos: events };
}
/** Executa e registra quem, quando, o quê e no que deu. O banco já registra as que dão certo. */
function act(name, work) {
  return async (input, user) => {
    const id = D.needId(input.id);
    try { await work(input, user, id); } catch (e) {
      await D.rpc('lks_log', { p_actor: user.id, p_kind: 'equipe', p_project: id, p_action: name, p_result: 'recusado', p_detail: { motivo: e.code || 'erro' } });
      throw e;
    }
    return details(id);
  };
}

module.exports = D.route({
  GET: {
    resumo: async () => {
      const month = new Date().toISOString().slice(0, 8) + '01';
      const [numbers, heavy, flagged, failures] = await Promise.all([D.rpc('lks_month', { p_month: month }), D.rpc('lks_heavy_sites', { p_requests: costs.LIMITS.acessos, p_bytes: costs.LIMITS.bytes }),
        D.select('lks_payment_events?outcome=in.(duplicado,valor_divergente,sem_projeto,reembolso_parcial)&select=id,order_id,payment_id,status,amount_cents,refunded_cents,outcome,created_at&order=id.desc&limit=30'),
        D.select('lks_deployments?status=eq.falhou&select=id,project_id,error_code,attempts,created_at&order=created_at.desc&limit=10')]);
      return { ...costs.report(numbers), acima_do_limite: heavy, pagamentos_para_conferir: flagged, falhas_recentes: failures, configurado: { pagamentos: MP.configured(), dominios: require('./_lib/dominios').configured(), fila: Boolean(D.env('LKS_CRON_SECRET')) } };
    },
    projetos: async ({ busca, filtro, pagina }) => ({ por_pagina: PER, ...(await D.rpc('lks_admin_projects', { p_search: text(busca, 100), p_filter: text(filtro, 20), p_offset: page(pagina) })) }),
    clientes: async ({ busca, pagina }) => ({ por_pagina: PER, ...(await D.rpc('lks_admin_clients', { p_search: text(busca, 100), p_offset: page(pagina) })) }),
    projeto: async ({ id }) => details(id),
    pagamentos: async ({ situacao, pagina }) => ({ por_pagina: PER, pedidos: await D.select(`lks_orders?select=${ORDER}${/^[a-z]{4,12}$/.test(situacao || '') ? `&status=eq.${situacao}` : ''}&order=created_at.desc&limit=${PER}&offset=${page(pagina)}`) }),
    publicacoes: async ({ situacao, pagina }) => ({ por_pagina: PER, publicacoes: await D.select(`lks_deployments?select=id,project_id,version_number,kind,status,attempts,error_code,files,bytes,url,created_at,finished_at,lks_projects(title)${/^[a-z_]{4,12}$/.test(situacao || '') ? `&status=eq.${situacao}` : ''}&order=created_at.desc&limit=${PER}&offset=${page(pagina)}`) }),
    dominios: async ({ pagina }) => ({ por_pagina: PER, dominios: await D.select(`lks_domains?select=id,project_id,host,status,needs_registration,error_code,created_at,active_at,expires_at,lks_projects(title)&order=needs_registration.desc,created_at.desc&limit=${PER}&offset=${page(pagina)}`) }),
    eventos: async ({ pagina }) => ({ por_pagina: PER, eventos: await D.select(`lks_audit?select=id,at,actor_id,actor_kind,project_id,action,result,detail&order=id.desc&limit=${PER}&offset=${page(pagina)}`) }),
  },
  POST: {
    suspender: act('suspender', async ({ motivo }, user, id) => {
      if (text(motivo, 200).length < 3) throw new D.AppError('reason_required');
      await D.rpc('lks_take_down', { p_project: id, p_actor: user.id, p_kind: 'equipe', p_action: 'suspender', p_reason: text(motivo, 200) });
      await M.syncSite(id);
    }),
    reativar: act('reativar', async (_, user, id) => { await D.rpc('lks_reactivate', { p_project: id, p_actor: user.id, p_kind: 'equipe' }); await M.syncSite(id); }),
    despublicar: act('despublicar', async ({ motivo }, user, id) => {
      if (text(motivo, 200).length < 3) throw new D.AppError('reason_required');
      await D.rpc('lks_take_down', { p_project: id, p_actor: user.id, p_kind: 'equipe', p_action: 'despublicar', p_reason: text(motivo, 200) });
      await M.syncSite(id);
    }),
    tentar_de_novo: act('publicacao_pedida', async (_, user, id) => { await D.rpc('lks_enqueue', { p_project: id, p_actor: user.id, p_kind: 'equipe' }); await M.next(id); }),
    conferir_pagamento: act('conferir_pagamento', async (_, user, id) => {
      if (!MP.configured()) throw new D.AppError('payment_not_configured');
      const changed = await require('./pagamentos').check(id);
      if (changed) await M.syncSite(id);
      await D.rpc('lks_log', { p_actor: user.id, p_kind: 'equipe', p_project: id, p_action: 'conferir_pagamento', p_result: 'ok', p_detail: { mudancas: changed } });
    }),
  },
}, {
  guard: async (user) => {
    if (!(await D.select(`lks_admins?user_id=eq.${user.id}&select=user_id`)).length) {
      if (await D.rpc('lks_hit', { p_key: `admin-negado:${user.id}`, p_max: 5, p_seconds: 3600 })) await D.rpc('lks_log', { p_actor: user.id, p_kind: 'cliente', p_project: null, p_action: 'painel_da_equipe', p_result: 'negado', p_detail: {} });
      throw new D.AppError('forbidden');
    }
  },
  messages: {
    reason_required: [400, 'Escreva o motivo. Ele fica na auditoria.'], already_done: [409, 'Isso já foi feito.'], suspended: [409, 'O site está suspenso. Reative antes.'],
    payment_required: [409, 'O plano deste site não está pago.'], slug_missing: [409, 'O cliente ainda não escolheu o endereço.'], already_publishing: [409, 'Já existe uma publicação em andamento.'],
    payment_not_configured: [503, 'O Mercado Pago ainda não está configurado.'], payment_down: [503, 'O Mercado Pago não respondeu agora.'],
  },
});
