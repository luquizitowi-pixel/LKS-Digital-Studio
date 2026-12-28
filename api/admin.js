'use strict';
/** Painel da equipe. Toda ação exige estar em lks_admins, com o acesso aberto pelo código do celular, e fica na auditoria, inclusive quando é recusada. */
const D = require('./_lib/plataforma');
const M = require('./_lib/publicacao');
const MP = require('./_lib/mercadopago');
const costs = require('./_lib/custos');
const Mail = require('./_lib/avisos');
const { diagnose } = require('./_lib/diagnostico');
const Panel = require('./_lib/painel');
const Plans = require('./_lib/planos');

/* O que cada função pode. O proprietário pode tudo; a tela só mostra o que a pessoa pode, mas quem decide é esta lista. */
const SUPPORT = ['eu', 'codigo_novo', 'codigo', 'acessos', 'acesso_encerrar', 'projetos', 'clientes', 'projeto', 'publicacoes', 'dominios', 'tentar_de_novo', 'conferir_pagamento'];
const TEAM = [...SUPPORT, 'resumo', 'pagamentos', 'eventos', 'suspender', 'reativar', 'despublicar', 'revisoes', 'revisao', 'revisao_foto', 'revisao_aceitar', 'revisao_recusar', 'ia', 'ia_liberar', 'assinaturas', 'devolucoes', 'parar_renovacao'];
const OWNER = [...TEAM, 'pronto', 'email_teste', 'equipe', 'equipe_mudar', 'equipe_celular', 'ia_mudar', 'precos', 'precos_mudar', 'devolver', 'devolucao_recusar', 'titular'];
const CAN = { proprietario: OWNER, equipe: TEAM, suporte: SUPPORT };

const AI_RULES = ['enabled', 'month_usd', 'day_usd', 'visitor_percent', 'user_month_usd', 'project_month_usd', 'visitor_day_usd'];
const text = (v, max) => String(v || '').trim().slice(0, max);
const review = async (pedido) => {
  const row = /^\d{1,15}$/.test(String(pedido || '')) ? (await D.select(`lks_reviews?id=eq.${pedido}&select=id,project_id,suspended_reason,message,status,created_at,lks_projects(title,current_version,lks_sites(storage_key,live_version))`))[0] : null;
  if (!row) throw new D.AppError('not_found');
  return row;
};
const page = (v) => (/^\d{1,4}$/.test(v) ? Number(v) * 25 : 0);
const PER = 25;
const ORDER = 'id,subscription_id,project_id,project_title,kind,amount_cents,status,payment_id,payment_method,refunded_cents,period_to,paid_at,created_at';
/** Pagamentos que entraram e ainda não voltaram para o cliente */
function refundable(events) {
  const back = new Set(events.filter((e) => ['estornado', 'contestado'].includes(e.status)).map((e) => e.payment_id));
  return [...new Map(events.filter((e) => e.status === 'aprovado' && !back.has(e.payment_id)).map((e) => [e.payment_id, { payment_id: e.payment_id, amount_cents: e.amount_cents, outcome: e.outcome, created_at: e.created_at }])).values()];
}
async function details(id) {
  const data = await D.rpc('lks_admin_project', { p_project: D.needId(id) });
  if (!data) throw new D.AppError('not_found');
  const [renewals, payments, orders, events] = await Promise.all([D.select(`lks_subscriptions?project_id=eq.${id}&select=id,plan,amount_cents,status,starts_at,next_at,last_error,stop_asked_at,stop_reason,created_at&or=(status.neq.cancelada,next_at.not.is.null)&order=created_at.desc&limit=10`),
    D.select(`lks_payment_events?select=payment_id,status,amount_cents,outcome,created_at,lks_orders!inner(project_id)&lks_orders.project_id=eq.${id}&order=id.desc&limit=100`),
    D.select(`lks_orders?project_id=eq.${id}&select=${ORDER}&order=created_at.desc&limit=50`), D.select(`lks_audit?project_id=eq.${id}&select=id,at,actor_kind,action,result,detail&order=id.desc&limit=50`)]);
  return { ...data, url: data.site.slug ? M.publicUrl(M.slugHost(data.site.slug)) : null, pedidos: orders, eventos: events, renovacoes: renewals, devolviveis: refundable(payments) };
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
    /* Antes do código, só diz o próximo passo: nada do que a pessoa pode fazer. */
    eu: async (_, user) => (user.panel.passo === 'aberto' ? { passo: 'aberto', papel: user.role, pode: CAN[user.role] } : { passo: user.panel.passo }),
    acessos: async (_, user) => ({ acessos: await D.rpc('lks_panel_list', { p_user: user.id, p_session: user.session }) }),
    ia: async () => D.rpc('lks_ai_report'),
    /* Testa cada serviço de verdade. A IA responde uma frase curta, que custa menos de um centavo. */
    pronto: async (_, user) => { await D.limit(`pronto:${user.id}`, 30, 3600); return diagnose(user.id); },
    equipe: async () => ({ equipe: await D.rpc('lks_team') }),
    resumo: async () => {
      const month = new Date().toISOString().slice(0, 8) + '01';
      const [numbers, heavy, flagged, failures, free, files] = await Promise.all([D.rpc('lks_month', { p_month: month }), D.rpc('lks_heavy_sites', { p_requests: costs.LIMITS.acessos, p_bytes: costs.LIMITS.bytes }),
        D.rpc('lks_payments_to_review'),
        D.select('lks_deployments?status=eq.falhou&select=id,project_id,error_code,attempts,created_at&order=created_at.desc&limit=10'), D.rpc('lks_free_usage'), require('./_lib/hospedagem').health().catch(() => null)]);
      return { ...costs.report(numbers), gratis: costs.free(free, files), lojas: { abertas: free.lojas, pedidos_mes: free.pedidos_mes }, acima_do_limite: heavy, pagamentos_para_conferir: flagged, falhas_recentes: failures, configurado: { pagamentos: MP.configured(), dominios: require('./_lib/dominios').configured(), fila: Boolean(D.env('LKS_CRON_SECRET')) } };
    },
    projetos: async ({ busca, filtro, pagina }) => ({ por_pagina: PER, ...(await D.rpc('lks_admin_projects', { p_search: text(busca, 100), p_filter: text(filtro, 20), p_offset: page(pagina) })) }),
    clientes: async ({ busca, pagina }, user) => {
      const found = await D.rpc('lks_admin_clients', { p_search: text(busca, 100), p_offset: page(pagina) });
      if (user.role === 'suporte') found.clientes.forEach((c) => { delete c.pago_centavos; });
      return { por_pagina: PER, ...found };
    },
    precos: async () => Plans.load(true),
    assinaturas: async ({ situacao, pagina }) => ({ por_pagina: PER, ...(await D.rpc('lks_admin_subscriptions', { p_filter: text(situacao, 20), p_offset: page(pagina) })) }),
    devolucoes: async ({ situacao, pagina }) => ({ por_pagina: PER, ...(await D.rpc('lks_admin_requests', { p_filter: text(situacao, 20), p_offset: page(pagina) })) }),
    revisoes: async ({ situacao, pagina }) => ({ por_pagina: PER, ...(await D.rpc('lks_admin_reviews', { p_filter: text(situacao, 20), p_offset: page(pagina) })) }),
    /* O que a pessoa corrigiu, para conferir sem o site voltar ao ar: textos, links e fotos da versão atual. Cada leitura fica na auditoria. */
    revisao: async ({ pedido }, user) => {
      const r = await review(pedido), number = r.lks_projects.current_version;
      const [version, products] = await Promise.all([D.select(`lks_project_versions?project_id=eq.${r.project_id}&version_number=eq.${number}&select=project_data`), D.select(`lks_products?project_id=eq.${r.project_id}&active=eq.true&select=name,description,price_cents,photo&order=position&limit=300`)]);
      let seen = { textos: [], links: [], fotos: [] }, problem = null;
      try { seen = await require('./_lib/revisao').read(version[0] && version[0].project_data); } catch (e) { if (!M.isFinal(e.code)) throw e; problem = e.code; }
      await D.rpc('lks_log', { p_actor: user.id, p_kind: 'equipe', p_project: r.project_id, p_action: 'revisao_vista', p_result: 'ok', p_detail: { revisao: r.id, versao: number } });
      return { id: r.id, project_id: r.project_id, titulo: r.lks_projects.title, motivo: r.suspended_reason, mensagem: r.message, status: r.status, criado_em: r.created_at, versao: number, versao_antiga: r.lks_projects.lks_sites.live_version, problema: problem, ...seen,
        fotos: [...new Set([...seen.fotos, ...products.map((p) => p.photo).filter(Boolean)])], produtos: products.map(({ photo, ...p }) => p) };
    },
    revisao_foto: async ({ pedido, nome }) => {
      const r = await review(pedido), found = /^[0-9a-f]{64}\.(jpg|png|webp)$/.test(nome || '') ? (await D.select(`lks_assets?project_id=eq.${r.project_id}&name=eq.${nome}&select=mime`))[0] : null;
      if (!found) throw new D.AppError('not_found');
      return { foto: `data:${found.mime};base64,${(await require('./_lib/hospedagem').getAsset(r.lks_projects.lks_sites.storage_key, nome)).toString('base64')}` };
    },
    projeto: async ({ id }) => details(id),
    pagamentos: async ({ situacao, pagina }) => ({ por_pagina: PER, pedidos: await D.select(`lks_orders?select=${ORDER}${/^[a-z]{4,12}$/.test(situacao || '') ? `&status=eq.${situacao}` : ''}&order=created_at.desc&limit=${PER}&offset=${page(pagina)}`) }),
    publicacoes: async ({ situacao, pagina }) => ({ por_pagina: PER, publicacoes: await D.select(`lks_deployments?select=id,project_id,version_number,kind,status,attempts,error_code,files,bytes,url,created_at,finished_at,lks_projects(title)${/^[a-z_]{4,12}$/.test(situacao || '') ? `&status=eq.${situacao}` : ''}&order=created_at.desc&limit=${PER}&offset=${page(pagina)}`) }),
    /* Dados para registrar o domínio no nome do cliente. Só o proprietário vê, e cada leitura fica na auditoria. */
    titular: async ({ dominio }, user) => ({ titular: await D.rpc('lks_domain_holder', { p_actor: user.id, p_domain: D.needId(dominio) }) }),
    dominios: async ({ pagina }) => ({ por_pagina: PER, dominios: await D.select(`lks_domains?select=id,project_id,host,status,needs_registration,error_code,created_at,active_at,expires_at,lks_projects(title)&order=needs_registration.desc,created_at.desc&limit=${PER}&offset=${page(pagina)}`) }),
    eventos: async ({ pagina }) => ({ por_pagina: PER, eventos: await D.select(`lks_audit?select=id,at,actor_id,actor_kind,project_id,action,result,detail&order=id.desc&limit=${PER}&offset=${page(pagina)}`) }),
  },
  POST: {
    codigo_novo: async (_, user) => Panel.enroll(user),
    codigo: async ({ codigo, fator }, user, req) => ({ passo: 'aberto', papel: user.role, pode: CAN[user.role], sessao: await Panel.confirm(user, codigo, fator, req) }),
    acesso_encerrar: async ({ id }, user) => {
      await D.rpc('lks_panel_end', { p_actor: user.id, p_session: D.needId(id) });
      return { acessos: await D.rpc('lks_panel_list', { p_user: user.id, p_session: user.session }) };
    },
    equipe_celular: async ({ email }, user) => { await D.limit(`equipe:${user.id}`, 30, 3600); await Panel.reset(user, email); return { equipe: await D.rpc('lks_team') }; },
    ia_mudar: async ({ regras }, user) => {
      if (!regras || typeof regras !== 'object') throw new D.AppError('invalid_request');
      await D.rpc('lks_ai_set', { p_actor: user.id, p: Object.fromEntries(AI_RULES.filter((k) => regras[k] !== undefined).map((k) => [k, regras[k]])) });
      return D.rpc('lks_ai_report');
    },
    precos_mudar: async ({ publicacao, mes, ano }, user) => {
      if (![publicacao, mes, ano].every(Number.isInteger)) throw new D.AppError('price_invalid');
      const now = await D.rpc('lks_prices_set', { p_actor: user.id, p: { publicacao, mes, ano } });
      Plans.forget();
      return now;
    },
    devolucao_recusar: async ({ pedido, resposta }, user) => {
      if (!Number.isInteger(pedido)) throw new D.AppError('invalid_request');
      await D.rpc('lks_refund_refuse', { p_actor: user.id, p_request: pedido, p_answer: text(resposta, 500) });
      return { por_pagina: PER, ...(await D.rpc('lks_admin_requests', { p_filter: '', p_offset: 0 })) };
    },
    /* Devolve o valor inteiro de um pagamento. O período só sai do site quando o Mercado Pago confirma. */
    devolver: act('devolver', async ({ pagamento, motivo }, user, id) => {
      if (!MP.configured()) throw new D.AppError('payment_not_configured');
      if (!/^\d{1,20}$/.test(String(pagamento || ''))) throw new D.AppError('invalid_request');
      const order = await D.rpc('lks_refund_begin', { p_actor: user.id, p_project: id, p_payment: String(pagamento), p_reason: text(motivo, 200) });
      let refused = null;
      try { await MP.refund(pagamento); } catch (e) { refused = e; } /* recusou ou não respondeu: a consulta diz se o dinheiro já voltou */
      const now = await MP.getPayment(pagamento, order);
      if (!now || now.status !== 'estornado') throw refused || new D.AppError('refund_waiting');
      if (await MP.apply(now) === 'retirado') await M.syncSite(id);
      await require('./pagamentos').settle(id);
    }),
    parar_renovacao: act('parar_renovacao', async ({ motivo }, user, id) => {
      if (text(motivo, 200).length < 3) throw new D.AppError('reason_required');
      if (!(await D.rpc('lks_subscription_stop', { p_project: id, p_actor: user.id, p_kind: 'equipe', p_reason: text(motivo, 200) }))) throw new D.AppError('already_done');
      if (MP.configured()) await require('./pagamentos').settle(id);
    }),
    ia_liberar: async ({ quem }, user) => { await D.rpc('lks_ai_unban', { p_actor: user.id, p_who: text(quem, 80) }); return D.rpc('lks_ai_report'); },
    equipe_mudar: async ({ email, papel }, user) => {
      await D.limit(`equipe:${user.id}`, 30, 3600);
      await D.rpc('lks_set_team', { p_actor: user.id, p_email: text(email, 200), p_role: papel === null ? null : text(papel, 20) || 'invalido' });
      return { equipe: await D.rpc('lks_team') };
    },
    email_teste: async (_, user) => {
      if (!Mail.configured()) throw new D.AppError('email_not_configured');
      await D.limit(`email-teste:${user.id}`, 5, 3600);
      const code = await Mail.send([user.email], { subject: 'Teste de e-mail da LKS', text: 'Se você está lendo isto, os avisos por e-mail da LKS estão funcionando.', html: '<p>Se você está lendo isto, os avisos por e-mail da LKS estão funcionando.</p>' }, `lks-teste-${user.id}-${Date.now()}`);
      if (code) throw new D.AppError('email_refused');
      return { ok: true };
    },
    suspender: act('suspender', async ({ motivo }, user, id) => {
      if (text(motivo, 200).length < 3) throw new D.AppError('reason_required');
      await D.rpc('lks_take_down', { p_project: id, p_actor: user.id, p_kind: 'equipe', p_action: 'suspender', p_reason: text(motivo, 200) });
      await M.syncSite(id);
      if (MP.configured()) await require('./pagamentos').settle(id); /* site suspenso pela equipe não continua sendo cobrado */
    }),
    reativar: act('reativar', async (_, user, id) => { await D.rpc('lks_reactivate', { p_project: id, p_actor: user.id, p_kind: 'equipe' }); await M.syncSite(id); }),
    /* Publica a versão conferida, e só ela: o número vem da tela em que a equipe leu. */
    revisao_aceitar: async ({ pedido, versao }, user) => {
      if (!Number.isInteger(versao)) throw new D.AppError('invalid_request');
      const { project_id: id } = await review(pedido), result = await D.rpc('lks_review_accept', { p_actor: user.id, p_review: Number(pedido), p_version: versao });
      if (result === 'publicando') await M.next(id);
      await M.syncSite(id);
      return { resultado: result, ...(await details(id)) };
    },
    revisao_recusar: async ({ pedido, resposta }, user) => {
      const r = await review(pedido);
      await D.rpc('lks_review_refuse', { p_actor: user.id, p_review: r.id, p_answer: text(resposta, 500) });
      return { por_pagina: PER, ...(await D.rpc('lks_admin_reviews', { p_filter: '', p_offset: 0 })) };
    },
    despublicar: act('despublicar', async ({ motivo }, user, id) => {
      if (text(motivo, 200).length < 3) throw new D.AppError('reason_required');
      await D.rpc('lks_take_down', { p_project: id, p_actor: user.id, p_kind: 'equipe', p_action: 'despublicar', p_reason: text(motivo, 200) });
      await M.syncSite(id);
    }),
    tentar_de_novo: act('publicacao_pedida', async (_, user, id) => { await D.rpc('lks_enqueue', { p_project: id, p_actor: user.id, p_kind: 'equipe' }); await M.next(id); }),
    conferir_pagamento: act('conferir_pagamento', async (_, user, id) => {
      if (!MP.configured()) throw new D.AppError('payment_not_configured');
      const Pay = require('./pagamentos'), changed = await Pay.check(id) + (await Pay.checkRenewals(id)).length;
      if (changed) await M.syncSite(id);
      await D.rpc('lks_log', { p_actor: user.id, p_kind: 'equipe', p_project: id, p_action: 'conferir_pagamento', p_result: 'ok', p_detail: { mudancas: changed } });
    }),
  },
}, {
  ownDoor: true,
  guard: async (user, name) => {
    const find = async () => (await D.select(`lks_admins?user_id=eq.${user.id}&select=role`))[0];
    let row = await find();
    /* Primeiro acesso do dono: o e-mail está definido no servidor e o banco confere se ele foi confirmado. */
    const owner = D.env('LKS_OWNER_EMAIL').toLowerCase();
    if (owner && user.email.toLowerCase() === owner && (!row || row.role !== 'proprietario') && await D.rpc('lks_first_owner', { p_user: user.id })) row = await find();
    if (!row) {
      if (await D.rpc('lks_hit', { p_key: `admin-negado:${user.id}`, p_max: 5, p_seconds: 3600 })) await D.rpc('lks_log', { p_actor: user.id, p_kind: 'cliente', p_project: null, p_action: 'painel_da_equipe', p_result: 'negado', p_detail: {} });
      throw new D.AppError('forbidden');
    }
    user.role = row.role;
    const state = await D.rpc('lks_panel_state', { p_user: user.id, p_session: user.session });
    if (!state) throw new D.AppError('forbidden');
    await Panel.check(user, name, state);
    if (!CAN[row.role].includes(name)) {
      await D.rpc('lks_log', { p_actor: user.id, p_kind: 'equipe', p_project: null, p_action: name, p_result: 'negado', p_detail: { funcao: row.role } });
      throw new D.AppError('role_denied');
    }
  },
  messages: {
    ...Panel.MESSAGES,
    version_not_found: [409, 'Essa versão não existe mais. Abra o pedido de novo e confira a atual.'],
    role_denied: [403, 'A sua função no painel não permite isto. Peça ao proprietário.'],
    person_not_found: [404, 'Não há conta confirmada com este e-mail. A pessoa precisa criar a conta no site da LKS e confirmar o e-mail primeiro.'],
    last_owner: [409, 'A LKS precisa de pelo menos um proprietário. Escolha outro antes.'],
    email_not_configured: [503, 'O envio de e-mail ainda não está configurado.'], email_refused: [503, 'O serviço de e-mail recusou o envio. Confira a chave e se o domínio foi verificado na Resend.'],
    reason_required: [400, 'Escreva o motivo. Ele fica na auditoria.'], already_done: [409, 'Isso já foi feito.'], suspended: [409, 'O site está suspenso. Reative antes.'],
    price_invalid: [400, 'Cada preço precisa ficar entre R$ 1,00 e R$ 1.000,00.'], payment_not_found: [404, 'Este pagamento não é deste projeto.'],
    refund_refused: [409, 'O Mercado Pago não aceitou a devolução. Confira o saldo da sua conta e o prazo do pagamento no próprio Mercado Pago.'], refund_waiting: [409, 'O Mercado Pago recebeu o pedido e ainda não concluiu. A LKS confere sozinha; olhe de novo em alguns minutos.'],
    payment_required: [409, 'O plano deste site não está pago.'], slug_missing: [409, 'O cliente ainda não escolheu o endereço.'], already_publishing: [409, 'Já existe uma publicação em andamento.'],
    payment_not_configured: [503, 'O Mercado Pago ainda não está configurado.'], payment_down: [503, 'O Mercado Pago não respondeu agora.'],
  },
});
