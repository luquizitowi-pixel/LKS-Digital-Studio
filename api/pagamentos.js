'use strict';
/** Pedidos e avisos do Mercado Pago. */
const S = require('./_lib/security');
const D = require('./_lib/plataforma');
const MP = require('./_lib/mercadopago');
const M = require('./_lib/publicacao');
const PLANS = require('./_lib/planos');
const { workers } = require('./_lib/rede');

const COLUMNS = 'id,subscription_id,kind,amount_cents,description,status,checkout_url,payment_method,refunded_cents,period_from,period_to,domain_to,paid_at,expires_at,created_at';
async function orders(id, user) {
  const [list, renewals, requests] = await Promise.all([
    D.select(`lks_orders?project_id=eq.${D.needId(id)}&select=${COLUMNS}&order=created_at.desc&limit=50`, user),
    D.select(`lks_subscriptions?project_id=eq.${id}&status=in.(ativa,pausada)&select=id,plan,amount_cents,status,starts_at,next_at,last_error,stop_asked_at&order=created_at.desc&limit=4`, user),
    D.select(`lks_requests?project_id=eq.${id}&select=order_id,status,answer,created_at&order=id.desc&limit=50`, user),
  ]);
  const show = (plan) => {
    const found = renewals.find((r) => r.plan === plan);
    if (!found) return null;
    const { last_error: refused, stop_asked_at: stopping, ...renewal } = found;
    return { ...renewal, next_at: renewal.next_at || renewal.starts_at, refused: Boolean(refused), stopping: Boolean(stopping) };
  };
  return { orders: list, renewal: show('mensal'), domain_renewal: show('dominio'), requests };
}
async function mine(id, user) {
  if (!MP.configured()) throw new D.AppError('payment_not_configured');
  if (!(await D.select(`lks_projects?id=eq.${D.needId(id)}&deleted_at=is.null&select=id`, user)).length) throw new D.AppError('not_found');
}

/* ---------- Pix ---------- */
const shown = (p) => ({ order: p.order, amount_cents: p.amount, code: p.code, image: p.image, until: p.until });
/** Códigos deste site que ainda podem ser pagos, como estão agora no provedor. O número do Pix fica em preference_id. */
async function openPix(id) {
  const rows = await D.select(`lks_orders?project_id=eq.${id}&payment_id=is.null&preference_id=not.is.null&status=in.(pendente,recusado,cancelado)&expires_at=gt.${new Date().toISOString()}&select=id,preference_id&order=created_at.desc&limit=3`);
  const found = await Promise.all(rows.filter((r) => /^\d{1,20}$/.test(r.preference_id)).map(async (r) => { const p = await MP.getPix(r.preference_id); return p && p.order === r.id ? p : null; }));
  return found.filter(Boolean);
}
/** Aplica o que já foi pago. Só o provedor diz que pagou; o valor é conferido no banco. */
async function settled(id, list) {
  let paid = false;
  for (const p of list) if (p && p.status === 'aprovado') paid = ['liberado', 'repetido', 'sem_mudanca'].includes(await MP.apply(p)) || paid;
  if (paid) await M.syncSite(id);
  return paid;
}

/** Consulta no provedor os pedidos em aberto. Devolve quantos mudaram o acesso ao site. */
async function check(projectId) {
  let changed = 0;
  for (const order of await D.rpc('lks_orders_to_check', { p_project: projectId || null })) {
    const list = await MP.findPayments(order);
    if (projectId) { /* cliente esperando: o próprio Pix responde na hora, e a busca do provedor pode demorar a listar */
      const [row] = await D.select(`lks_orders?id=eq.${order}&select=preference_id`), own = row && /^\d{1,20}$/.test(row.preference_id || '') ? await MP.getPayment(row.preference_id) : null;
      if (own && own.order === order) list.splice(0, list.length, own, ...list.filter((p) => p.id !== own.id));
    }
    for (const p of list) {
      const result = await MP.apply(p);
      if (result === 'liberado' || result === 'retirado') changed += 1;
    }
  }
  return changed;
}
/** Confere as renovações automáticas no provedor: para as que devem parar e aplica as cobranças novas. Devolve os sites que mudaram. */
async function checkRenewals(projectId) {
  const changed = [];
  for (const s of await D.rpc('lks_subscriptions_to_check', { p_project: projectId || null })) {
    try {
      let now = await MP.getSubscription(s.provider_id);
      if (!now || now.id !== s.id) throw new D.AppError('payment_down');
      if (s.parar && now.status !== 'cancelada') now = await MP.stopSubscription(s.provider_id) || now;
      if (now.status !== 'pendente') for (const c of await MP.charges(s.provider_id)) {
        if (s.vistos.includes(`${c.payment}:${c.status}`)) continue;
        const p = await MP.getPayment(c.payment, s.id), result = p && await MP.applyRenewal(s.id, c.id, p);
        if (result === 'liberado' || result === 'retirado') changed.push(s.project_id);
      }
      await D.rpc('lks_subscription_state', { p_id: s.id, p_status: now.status, p_next: now.next });
    } catch (e) { console.error('renovação', e.code || e.message); if (projectId) throw e; } /* uma com defeito não segura as outras */
  }
  return [...new Set(changed)];
}
/** Para agora, se o provedor responder; se não, a fila insiste até conseguir. */
const settle = (id) => checkRenewals(id).catch(() => { /* já registrado; a fila tenta de novo */ });
async function syncOrder(id) {
  const rows = await D.select(`lks_orders?id=eq.${id}&select=project_id`);
  if (rows.length) await M.syncSite(rows[0].project_id);
}

const client = D.route({
  GET: {
    pedidos: async ({ id }, user) => orders(id, user),
    /* Reabrir a tela mostra o mesmo código, enquanto ele valer. */
    pix: async ({ id }, user) => {
      await mine(id, user);
      const [open] = await D.select(`lks_orders?project_id=eq.${id}&status=in.(pendente,recusado)&select=id`, user), pix = open && (await openPix(id)).find((p) => p.order === open.id && p.status === 'pendente' && p.code);
      return { pix: pix ? shown(pix) : null };
    },
  },
  POST: {
    criar: async ({ id, plano }, user) => {
      await mine(id, user);
      if (plano === 'dominio' && !require('./_lib/dominios').configured()) throw new D.AppError('domain_not_configured');
      await D.limit(`pedido:${user.id}`, 20, 3600);
      /* Antes de pedir dinheiro: algum código anterior deste site já foi pago? */
      const earlier = await openPix(id);
      if (await settled(id, earlier)) return { paid: true };
      const prices = await PLANS.charge();
      await M.rehearse(id); /* só cobra depois de provar que o site vai ao ar */
      const order = await D.rpc('lks_create_order', { p_owner: user.id, p_project: id, p_plan: String(plano), p_prices: prices });
      /* Um código por vez: o de outro plano ou de outro preço deixa de valer antes de o novo aparecer. */
      for (const old of earlier) if (old.order !== order.id && old.status === 'pendente') {
        let now = null;
        try { now = await MP.cancelPix(old.id); } catch (_) { now = await MP.getPix(old.id); } /* recusou: pode ter sido pago neste instante */
        if (await settled(id, [now])) return { paid: true };
        if (!now || now.status === 'pendente') throw new D.AppError('payment_down');
      }
      const same = earlier.find((p) => p.order === order.id);
      let pix = same && same.status === 'pendente' && same.code ? same : null;
      if (!pix) {
        pix = await MP.createPix(order, user.email, same ? `${order.id}-${same.id}` : order.id);
        await D.rpc('lks_order_link', { p_order: order.id, p_preference: pix.id, p_url: null });
        if (order.status !== 'pendente') await MP.apply(pix); /* o código anterior foi recusado e este é novo */
      }
      return { order: { id: order.id, kind: order.kind, amount_cents: order.amount_cents }, pix: shown(pix) };
    },
    /* O cliente voltou do pagamento: confere no provedor sem esperar o aviso. */
    conferir: async ({ id }, user) => {
      await orders(id, user);
      if ((await D.select(`lks_projects?id=eq.${id}&select=id`, user)).length === 0) throw new D.AppError('not_found');
      if (!MP.configured()) throw new D.AppError('payment_not_configured');
      if (await check(id) + (await checkRenewals(id)).length) await M.syncSite(id);
      return orders(id, user);
    },
    /* Desligada: a LKS só aceita Pix (veja MP.renewals). A primeira cobrança é no dia em que o período já pago termina. */
    renovar: async ({ id, email, plano }, user) => {
      await mine(id, user);
      if (!MP.renewals()) throw new D.AppError('pix_only');
      const payer = String(email || '').trim().toLowerCase();
      if (payer.length > 120 || !/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(payer)) throw new D.AppError('email_invalid');
      await D.limit(`pedido:${user.id}`, 20, 3600);
      const s = await D.rpc('lks_subscription_open', { p_owner: user.id, p_project: id, p_prices: await PLANS.charge(), p_plan: plano === 'dominio' ? 'dominio' : 'mensal' });
      const made = await MP.createSubscription(s, payer);
      await D.rpc('lks_subscription_link', { p_id: s.id, p_provider: made.id });
      return { url: made.url, amount_cents: s.amount_cents, starts_at: s.starts_at };
    },
    parar_renovacao: async ({ id, plano }, user) => {
      await mine(id, user);
      await D.rpc('lks_subscription_stop', { p_project: id, p_actor: user.id, p_kind: 'cliente', p_reason: 'pedido do cliente', p_plan: plano === 'dominio' ? 'dominio' : 'mensal' });
      await settle(id);
      return orders(id, user);
    },
    cancelar_plano: async ({ id, desfazer }, user) => {
      await D.rpc('lks_plan_cancel', { p_owner: user.id, p_project: D.needId(id), p_undo: desfazer === true });
      if (MP.configured()) await settle(id);
      return orders(id, user);
    },
    pedir_devolucao: async ({ id, pedido, motivo }, user) => {
      await D.limit(`devolucao:${user.id}`, 10, 86400);
      await D.rpc('lks_refund_ask', { p_owner: user.id, p_project: D.needId(id), p_order: D.needId(pedido), p_reason: S.clean(String(motivo || '')).slice(0, 500) });
      return orders(id, user);
    },
  },
}, { messages: {
  payment_not_configured: [503, 'O pagamento pela conta ainda não está ligado. Nada foi cobrado. Salve o projeto e volte mais tarde. Se tiver dúvida, pergunte à IA da LKS em Criar meu site.'],
  payment_test_only: [503, 'Aqui só vale conta de teste do Mercado Pago, e a chave cadastrada não é de teste. Nada foi cobrado.'],
  pix_refused: [409, 'O Mercado Pago não aceitou criar o Pix agora. Nada foi cobrado. Tente de novo em alguns minutos.'],
  pix_only: [409, 'A LKS aceita só Pix. A cada vencimento, você recebe um aviso e paga por aqui.'],
  payment_down: [503, 'O Mercado Pago não respondeu agora. Nada foi cobrado. Tente de novo em instantes.'],
  domain_not_configured: [503, 'O domínio próprio ainda não está à venda. Nada foi cobrado. Se tiver dúvida, pergunte à IA da LKS em Criar meu site.'],
  slug_missing: [409, 'Escolha o endereço do site antes de pagar.'],
  publishing_paused: [503, 'A publicação está em manutenção agora. Nada foi cobrado e o problema já foi registrado. Tente de novo em alguns minutos.'],
  empty_site: [409, 'O site está sem nenhuma seção visível. Mostre pelo menos uma em Personalizar, salve e pague depois. Nada foi cobrado.'],
  photos_not_sent: [409, 'Uma foto ainda não foi enviada. Salve o projeto e tente de novo. Nada foi cobrado.'],
  asset_missing: [409, 'Uma foto do site não foi encontrada. Troque essa foto, salve e tente de novo. Nada foi cobrado.'],
  sensitive_form: [409, 'Por segurança, o formulário não pode pedir senha nem dados de cartão. Tire esse campo e tente de novo. Nada foi cobrado.'],
  suspended: [409, 'Este site está suspenso. Nada foi cobrado. Para entender o que isso significa, pergunte à IA da LKS em Criar meu site.'],
  hosting_first: [409, 'O domínio próprio precisa da hospedagem em dia. Pague a hospedagem primeiro. Nada foi cobrado.'],
  renew_first: [409, 'O período pago acabou. Renove agora por Pix e ligue a renovação automática em seguida.'],
  already_renewing: [409, 'A renovação automática já está ligada. Para trocar o cartão, desligue e ligue de novo.'],
  renewal_refused: [409, 'O Mercado Pago não aceitou ligar a renovação com esse e-mail. Confira se é o da sua conta do Mercado Pago. Nada foi cobrado.'],
  email_invalid: [400, 'Escreva o e-mail da sua conta no Mercado Pago.'],
  no_plan: [409, 'Este site ainda não tem um plano pago.'],
  already_done: [409, 'Isso já foi feito.'],
  not_refundable: [409, 'Este pagamento não pode mais ser devolvido por aqui.'],
  already_asked: [409, 'Você já pediu a devolução deste pagamento. A resposta aparece em Pagamentos.'],
  reason_required: [400, 'Conte em poucas palavras o motivo.'],
  already_paid: [409, 'Isso já está pago por mais de um período adiante.'],
} });

async function notice(req, res, url) {
  S.setCommonHeaders(res);
  if (req.method !== 'POST') return S.sendError(res, 405, 'method_not_allowed', 'Método não permitido.');
  if (!MP.configured() || !D.configured()) return S.sendError(res, 503, 'not_configured', 'Pagamento não configurado.');
  const id = url.searchParams.get('data.id') || '';
  if (!MP.validSignature({ signature: req.headers['x-signature'], requestId: req.headers['x-request-id'], dataId: id })) return S.sendError(res, 401, 'invalid_signature', 'Assinatura inválida.');
  const type = url.searchParams.get('type') || url.searchParams.get('topic');
  const renewal = ['subscription_preapproval', 'subscription_authorized_payment'].includes(type);
  if (renewal ? !/^[\w-]{1,64}$/.test(id) : type !== 'payment' || !/^\d{1,20}$/.test(id)) return res.status(200).json({ ignored: true });
  try {
    if (renewal) {
      const provider = type === 'subscription_preapproval' ? id : ((await MP.getCharge(id)) || {}).subscription;
      return await renewed(res, provider ? `provider_id=eq.${encodeURIComponent(provider)}` : null);
    }
    /* o conteúdo do aviso não é usado: o pagamento é consultado no provedor. Cobrança automática já registrada é achada pelo número. */
    const [known] = await D.select(`lks_orders?payment_id=eq.${id}&select=id&limit=1`), payment = await MP.getPayment(id, known && known.id);
    if (!payment) return res.status(200).json({ ignored: true });
    if (!known && !(await D.select(`lks_orders?id=eq.${payment.order}&select=id`)).length) return await renewed(res, `id=eq.${payment.order}`);
    const result = await MP.apply(payment);
    if (result === 'liberado' || result === 'retirado') await syncOrder(payment.order);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('aviso de pagamento', e.code || e.message);
    return S.sendError(res, 503, 'unavailable', 'Tente de novo.'); /* o provedor reenvia */
  }
}
/* Aviso de uma renovação: confere tudo dela no provedor. */
async function renewed(res, where) {
  const [s] = where ? await D.select(`lks_subscriptions?${where}&select=project_id`) : [];
  if (!s) return res.status(200).json({ ignored: true });
  for (const id of await checkRenewals(s.project_id)) await M.syncSite(id);
  return res.status(200).json({ ok: true });
}
module.exports = (req, res) => {
  const url = new URL(req.url, 'http://x');
  return url.searchParams.get('origem') === 'mercadopago' ? notice(req, res, url) : client(req, res);
};
/** Tira do ar o que venceu, só depois de perguntar ao provedor. Sem resposta dele, ninguém é suspenso: tenta de novo na próxima volta. */
async function expire(days) {
  if (!MP.configured()) return; /* sem pagamento ligado, ninguém teria como renovar */
  const late = await D.rpc('lks_overdue', { p_grace_days: days });
  if (!late.length) return;
  try { await MP.methods(); } catch (e) { console.error('vencimentos adiados', e.code || e.message); return; } /* provedor fora do ar: nem dá para pagar */
  for (const { id, parte } of late.slice(0, workers() ? 2 : 10)) { /* na Cloudflare, poucos por minuto cabem no teto de chamadas */
    try {
      if (await check(id) + (await checkRenewals(id)).length) { await M.syncSite(id); continue; }
      if (await D.rpc('lks_expire', { p_project: id, p_part: parte, p_grace_days: days })) await M.syncSite(id);
    } catch (e) { console.error('vencimento adiado', e.code || e.message); }
  }
}
Object.assign(module.exports, { check, checkRenewals, settle, expire });
