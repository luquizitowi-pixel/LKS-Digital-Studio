-- Desfaz a migração 013 e devolve o banco ao estado anterior. Não toca em contas, projetos nem pagamentos.
-- Para sozinho, sem mudar nada, se alguém já tiver pago ou ligado renovação com os preços novos.
-- Junto com este arquivo, volte também para a versão anterior do site.
begin;
do $$ begin
  if exists (select 1 from public.lks_sites where domain_until is not null or domain_off) or exists (select 1 from public.lks_orders where domain_to is not null or amount_cents in (7480, 1490, 22470, 14990))
    or exists (select 1 from public.lks_subscriptions where amount_cents in (1490, 14990)) then
    raise exception 'há dados criados depois da 013: copie antes de desfazer'; end if;
end $$;
drop index if exists public.lks_subscriptions_open_plan_key;
CREATE UNIQUE INDEX IF NOT EXISTS lks_subscriptions_open_key ON public.lks_subscriptions USING btree (project_id) WHERE ((status <> 'cancelada'::text) AND (stop_asked_at IS NULL));
drop function if exists public.lks_overdue(integer);
drop function if exists public.lks_expire(uuid,text,integer);
drop function if exists public.lks_subscription_open(uuid,uuid,jsonb,text);
drop function if exists public.lks_subscription_stop(uuid,uuid,text,text,text);
alter table public.lks_prices alter column publicacao set default 2990, alter column mes set default 1200, alter column ano set default 7990;
update public.lks_prices set publicacao = 2990, mes = 1200, ano = 7990, updated_at = now() where (publicacao, mes, ano) = (5990, 1490, 14990);
CREATE OR REPLACE FUNCTION public.lks_due(p_grace_days integer)
 RETURNS SETOF uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare x uuid;
begin
  update public.lks_orders set status = 'expirado' where status in ('pendente', 'recusado') and expires_at < now();
  update public.lks_sites s set status = 'nao_publicado' where s.status in ('aguardando_pagamento', 'pago') and (s.paid_until is null or s.paid_until <= now())
    and not exists (select 1 from public.lks_orders o where o.project_id = s.project_id and o.status in ('pendente', 'recusado'));
  -- quem cancelou não tem tolerância: o combinado é ficar no ar até o último dia pago
  for x in select project_id from public.lks_sites where live_release is not null and status <> 'suspenso'
      and paid_until < now() - case when cancel_asked_at is not null then interval '0' else make_interval(days => p_grace_days) end limit 100 for update skip locked loop
    perform public.lks_take_down(x, null, 'sistema', 'suspender', 'pagamento');
    return next x;
  end loop;
end $function$;
revoke all on function public.lks_due(integer) from public, anon, authenticated, service_role;
grant execute on function public.lks_due(integer) to service_role;
CREATE OR REPLACE FUNCTION public.lks_prices_get()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('publicacao', publicacao, 'mes', mes, 'ano', ano, 'mudou_em', case when updated_by is not null then updated_at end) from public.lks_prices
$function$;
revoke all on function public.lks_prices_get() from public, anon, authenticated, service_role;
grant execute on function public.lks_prices_get() to service_role;
CREATE OR REPLACE FUNCTION public.lks_target(p_project uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object('site', s.storage_key, 'rev', s.rev, 'release', s.live_release, 'slug', s.slug, 'state', x.state,
    'domains', coalesce((select jsonb_agg(d.host order by d.host) from public.lks_domains d where d.project_id = s.project_id and d.status <> 'aguardando_dns'), '[]'::jsonb),
    'domains_plan', s.plan = 'dominio',
    'domains_state', case when s.plan = 'dominio' then x.state else 'off' end)
  from public.lks_sites s join public.lks_projects p on p.id = s.project_id,
  lateral (select case when p.deleted_at is not null then 'off' when s.status = 'suspenso' then case when s.live_release is null then 'off' else 'suspended' end
      when s.live_release is null then 'off' else 'live' end as state) x
  where s.project_id = p_project
$function$;
revoke all on function public.lks_target(uuid) from public, anon, authenticated, service_role;
grant execute on function public.lks_target(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.lks_account(p_user uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u auth.users; a public.lks_accounts; begin
  select * into u from auth.users where id = p_user;
  if u.id is null then raise exception 'login_required'; end if;
  select * into a from public.lks_accounts where user_id = p_user;
  delete from public.lks_inbox where user_id = p_user and created_at < now() - interval '90 days';
  -- acesso novo e conexão nova viram aviso uma única vez; o primeiro acesso, o da criação da conta, não
  insert into public.lks_inbox (user_id, key, kind, detail, created_at)
    select p_user, 'acesso:' || s.id, 'acesso', jsonb_build_object('navegador', left(coalesce(s.user_agent, ''), 300)), s.created_at from auth.sessions s
    where s.user_id = p_user and s.created_at > greatest(u.created_at + interval '5 minutes', now() - interval '30 days') on conflict (user_id, key) do nothing;
  insert into public.lks_inbox (user_id, key, kind, detail, created_at)
    select p_user, 'conexao:' || i.id, 'conexao', jsonb_build_object('servico', i.provider), i.created_at from auth.identities i
    where i.user_id = p_user and i.provider <> 'email' and i.created_at > now() - interval '30 days' on conflict (user_id, key) do nothing;
  return jsonb_build_object(
    'email', u.email, 'novo_email', nullif(u.email_change, ''), 'email_confirmado', u.email_confirmed_at is not null, 'criada', u.created_at,
    'tem_senha', coalesce(u.encrypted_password, '') <> '', 'equipe', exists (select 1 from public.lks_admins where user_id = p_user),
    'duas_etapas', coalesce(a.two_step, false) and exists (select 1 from auth.mfa_factors where user_id = p_user and status = 'verified'),
    'perfil', jsonb_build_object('display_name', coalesce((select display_name from public.profiles where id = p_user), ''), 'full_name', coalesce(a.full_name, ''), 'phone', coalesce(a.phone, ''), 'company', coalesce(a.company, ''),
      'trade_name', coalesce(a.trade_name, ''), 'country', coalesce(a.country, ''), 'state', coalesce(a.state, ''), 'city', coalesce(a.city, ''), 'timezone', coalesce(a.timezone, '')),
    'foto', a.photo, 'preferencias', coalesce(a.prefs, '{}'), 'email_desligado', to_jsonb(coalesce(a.mail_off, '{}')), 'novidades', a.news_at,
    'contato', jsonb_build_object('email', a.contact_email, 'desde', a.contact_at, 'esperando', case when a.code_until > now() then a.code_email end),
    'projetos', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'status', s.status, 'slug', s.slug, 'no_ar', s.live_release is not null and s.status <> 'suspenso', 'plan', s.plan, 'desde', s.setup_paid_at, 'paid_until', s.paid_until,
        'fotos', (select count(*) from public.lks_assets x where x.project_id = p.id), 'bytes', (select coalesce(sum(bytes), 0) from public.lks_assets x where x.project_id = p.id),
        'acessos', (select coalesce(sum(requests), 0) from public.lks_usage_daily d where d.project_id = p.id and d.day > current_date - 30)) order by p.updated_at desc)
      from public.lks_projects p join public.lks_sites s on s.project_id = p.id where p.user_id = p_user and p.deleted_at is null), '[]'),
    'dominios', coalesce((select jsonb_agg(jsonb_build_object('host', d.host, 'status', d.status, 'project_id', d.project_id) order by d.host) from public.lks_domains d where d.owner_id = p_user), '[]'),
    'assinaturas', coalesce((select jsonb_agg(jsonb_build_object('project_id', b.project_id, 'plan', b.plan, 'amount_cents', b.amount_cents, 'status', b.status, 'next_at', coalesce(b.next_at, b.starts_at), 'parando', b.stop_asked_at is not null))
      from public.lks_subscriptions b where b.owner_id = p_user and b.status in ('ativa', 'pausada')), '[]'),
    'pedidos', coalesce((select jsonb_agg(to_jsonb(o)) from (select id, project_id, project_title, description, amount_cents, refunded_cents, status, payment_method, payment_id, period_from, period_to, paid_at, created_at
      from public.lks_orders where owner_id = p_user and status not in ('expirado', 'cancelado') order by created_at desc limit 100) o), '[]'),
    'solicitacoes', coalesce((select jsonb_agg(jsonb_build_object('project_title', o.project_title, 'reason', r.reason, 'status', r.status, 'answer', r.answer, 'created_at', r.created_at) order by r.id desc) from public.lks_requests r join public.lks_orders o on o.id = r.order_id where r.owner_id = p_user), '[]'),
    'acessos', coalesce((select jsonb_agg(to_jsonb(s)) from (select id, user_agent, created_at, coalesce(refreshed_at at time zone 'UTC', updated_at, created_at) as ultimo from auth.sessions
      where user_id = p_user and (not_after is null or not_after > now()) order by 4 desc limit 20) s), '[]'),
    'conexoes', coalesce((select jsonb_agg(jsonb_build_object('servico', i.provider, 'nome', coalesce(i.identity_data->>'user_name', i.identity_data->>'email', ''), 'desde', i.created_at) order by i.created_at) from auth.identities i where i.user_id = p_user), '[]'),
    'avisos', coalesce((select jsonb_agg(to_jsonb(n)) from (select id, kind, project_id, title, detail, created_at, read_at is not null as lido from public.lks_inbox where user_id = p_user and hidden_at is null order by created_at desc, id desc limit 50) n), '[]'),
    'historico', coalesce((select jsonb_agg(to_jsonb(h)) from (select l.at, l.action, l.result, p.title from public.lks_audit l left join public.lks_projects p on p.id = l.project_id where l.actor_id = p_user and l.actor_kind = 'cliente' order by l.id desc limit 40) h), '[]')
  );
end $function$;
revoke all on function public.lks_account(uuid) from public, anon, authenticated, service_role;
grant execute on function public.lks_account(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.lks_notices_next()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare out jsonb;
begin
  delete from public.lks_notices where created_at < now() - interval '60 days';
  with x as (update public.lks_notices set attempts = attempts + 1, next_at = now() + make_interval(mins => 5 * (2 ^ attempts)::integer)
    where id in (select id from public.lks_notices where status = 'pendente' and next_at <= now() and created_at > now() - interval '1 day' order by kind = 'pedido', id limit 10 for update skip locked) returning *)
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'audience', x.audience, 'attempts', x.attempts, 'detail', x.detail, 'project_id', x.project_id, 'title', p.title, 'slug', s.slug, 'plan', s.plan, 'paid_until', s.paid_until, 'live', s.live_release is not null,
      'to', case x.audience when 'cliente' then (select jsonb_agg(coalesce(a.contact_email, u.email)) from auth.users u left join public.lks_accounts a on a.user_id = u.id where u.id = s.owner_id and u.email is not null)
        else (select jsonb_agg(u.email) from public.lks_admins a join auth.users u on u.id = a.user_id where a.role = 'proprietario') end) order by x.id), '[]')
    into out from x left join public.lks_projects p on p.id = x.project_id left join public.lks_sites s on s.project_id = x.project_id;
  return out;
end $function$;
revoke all on function public.lks_notices_next() from public, anon, authenticated, service_role;
grant execute on function public.lks_notices_next() to service_role;
CREATE OR REPLACE FUNCTION public.lks_notice_due(p_days integer)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  insert into public.lks_notices (key, kind, audience, project_id, detail)
  select k || ':' || project_id || ':' || paid_until::date, k, 'cliente', project_id, jsonb_build_object('centavos', amount_cents)
  from (select s.project_id, s.paid_until, b.amount_cents, case when s.paid_until <= now() then 'venceu' when s.cancel_asked_at is not null then 'encerra' when b.id is not null then 'renova' else 'vence' end as k
    from public.lks_sites s join public.lks_projects p on p.id = s.project_id left join public.lks_subscriptions b on b.project_id = s.project_id and b.status = 'ativa' and b.stop_asked_at is null
    where p.deleted_at is null and s.live_release is not null and s.status <> 'suspenso' and s.paid_until between now() - interval '30 days' and now() + make_interval(days => p_days)) x
  -- a cobrança automática leva algumas horas para ser confirmada: não assusta quem já está com o pagamento a caminho
  where not (k = 'venceu' and amount_cents is not null and paid_until > now() - interval '1 day')
  on conflict (key) do nothing
$function$;
revoke all on function public.lks_notice_due(integer) from public, anon, authenticated, service_role;
grant execute on function public.lks_notice_due(integer) to service_role;
CREATE OR REPLACE FUNCTION public.lks_notice_from_audit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare today text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD');
begin
  if new.project_id is null then return null; end if;
  if new.action = 'publicacao' and new.result = 'publicada' then
    -- só a primeira vez: atualizar o site não enche a caixa de ninguém
    if (select count(*) from public.lks_deployments where project_id = new.project_id and status = 'publicada') = 1 then
      insert into public.lks_notices (key, kind, audience, project_id, detail) values ('no_ar:' || new.project_id, 'no_ar', 'cliente', new.project_id, new.detail) on conflict (key) do nothing;
    end if;
  elsif new.action = 'publicacao' and new.result = 'falhou' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) select 'falha:' || a || ':' || new.project_id || ':' || today, 'falha', a, new.project_id, new.detail from unnest(array['cliente', 'dono']) a on conflict (key) do nothing;
  elsif new.action = 'suspender' and new.result = 'ok' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('suspenso:' || new.id, case when new.detail->>'motivo' = 'pagamento' then 'suspenso_pagamento' else 'suspenso' end, 'cliente', new.project_id, '{}');
  elsif new.action = 'reativar' and new.result = 'ok' then
    insert into public.lks_notices (key, kind, audience, project_id) values ('voltou:' || new.id, 'voltou', 'cliente', new.project_id);
  elsif new.action = 'dominio_ativo' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('dominio:' || new.id, 'dominio_ativo', 'cliente', new.project_id, new.detail);
  elsif new.action = 'dominio_pedido' and new.detail->>'registrar' = 'true' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('registrar:' || new.id, 'registrar_dominio', 'dono', new.project_id, new.detail);
  elsif new.action = 'cobranca_segurada' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('segurada:' || today || ':' || coalesce(new.detail->>'motivo', ''), 'cobranca_segurada', 'dono', new.project_id, new.detail) on conflict (key) do nothing;
  elsif new.action = 'pagamento_aprovado' and new.result = 'liberado' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('venda:' || new.id, 'venda', 'dono', new.project_id, new.detail);
  elsif new.action = 'pagamento_estornado' and new.result in ('retirado', 'devolvido_sem_efeito') then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('devolvido:' || new.id, 'devolvido', 'cliente', new.project_id, new.detail);
  elsif new.action like 'pagamento\_%' and new.result in ('duplicado', 'valor_divergente', 'sem_projeto', 'reembolso_parcial') then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('conferir:' || new.id, 'conferir_pagamento', 'dono', new.project_id, new.detail || jsonb_build_object('resultado', new.result));
  elsif new.action = 'renovacao_ativa' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('renovacao:' || new.id, 'renovacao_ativa', 'cliente', new.project_id, new.detail);
  elsif new.action in ('renovacao_cancelada', 'renovacao_pausada') and new.detail->>'motivo' = 'provedor' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('renovacao:' || new.id, 'renovacao_parou', 'cliente', new.project_id, new.detail);
  elsif new.action = 'renovacao_recusada' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('recusada:' || new.project_id || ':' || (new.detail->>'cobranca'), 'renovacao_recusada', 'cliente', new.project_id, new.detail) on conflict (key) do nothing;
  elsif new.action = 'plano_cancelado' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) select 'cancelado:' || a || ':' || new.id, 'plano_cancelado', a, new.project_id, new.detail from unnest(array['cliente', 'dono']) a;
  elsif new.action = 'devolucao_pedida' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('devolucao:' || new.id, 'devolucao_pedida', 'dono', new.project_id, new.detail);
  elsif new.action = 'devolucao_recusada' then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('devolucao:' || new.id, 'devolucao_recusada', 'cliente', new.project_id, new.detail);
  end if;
  return null;
exception when others then
  raise warning 'aviso não criado: %', sqlerrm;
  return null;
end $function$;
revoke all on function public.lks_notice_from_audit() from public, anon, authenticated, service_role;
grant execute on function public.lks_notice_from_audit() to service_role;
CREATE OR REPLACE FUNCTION public.lks_orders_to_check(p_project uuid DEFAULT NULL::uuid)
 RETURNS SETOF uuid
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  update public.lks_orders set checked_at = now() where id in (
    select id from public.lks_orders where preference_id is not null and (p_project is null or project_id = p_project)
      and (status in ('pendente', 'recusado') or (status in ('cancelado', 'expirado') and updated_at > now() - interval '3 days') or (status = 'aprovado' and refund_asked_at > now() - interval '10 days'))
      and (checked_at is null or checked_at < now() - case when p_project is null then interval '10 minutes' else interval '5 seconds' end)
    order by checked_at nulls first limit 20 for update skip locked) returning id
$function$;
revoke all on function public.lks_orders_to_check(uuid) from public, anon, authenticated, service_role;
grant execute on function public.lks_orders_to_check(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.lks_subscriptions_to_check(p_project uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare out jsonb; x record;
begin
  for x in select b.project_id, case when s.project_id is null or p.deleted_at is not null then 'projeto_excluido' when s.status = 'suspenso' and s.suspended_reason is distinct from 'pagamento' then 'site_suspenso' else 'troca_de_plano' end as why
    from public.lks_subscriptions b left join public.lks_sites s on s.project_id = b.project_id left join public.lks_projects p on p.id = b.project_id
    where b.status <> 'cancelada' and b.stop_asked_at is null and (p_project is null or b.project_id = p_project)
      and (s.project_id is null or p.deleted_at is not null or s.plan is distinct from b.plan or (s.status = 'suspenso' and s.suspended_reason is distinct from 'pagamento')) loop
    perform public.lks_subscription_stop(x.project_id, null, 'sistema', x.why);
  end loop;
  -- nunca chegou ao provedor: não há o que cancelar lá
  update public.lks_subscriptions set status = 'cancelada', cancelled_at = now() where provider_id is null and status = 'pendente' and created_at < now() - interval '1 hour';
  with due as (update public.lks_subscriptions set checked_at = now() where id in (
      select b.id from public.lks_subscriptions b where b.provider_id is not null and (p_project is null or b.project_id = p_project)
        and (b.status <> 'cancelada' or exists (select 1 from public.lks_orders o where o.subscription_id = b.id and o.status = 'aprovado' and o.refund_asked_at > now() - interval '10 days'))
        and (b.checked_at is null or b.checked_at < now() - case when p_project is not null then interval '5 seconds' when b.stop_asked_at is not null then interval '5 minutes'
          when b.status = 'pendente' then case when b.created_at > now() - interval '1 day' then interval '10 minutes' else interval '1 day' end
          when coalesce(b.next_at, b.starts_at) < now() + interval '1 hour' then interval '30 minutes' else interval '12 hours' end)
      order by (b.stop_asked_at is not null and b.status <> 'cancelada') desc, b.checked_at nulls first limit 5 for update skip locked) returning *)
  select coalesce(jsonb_agg(jsonb_build_object('id', due.id, 'project_id', due.project_id, 'provider_id', due.provider_id, 'parar', due.stop_asked_at is not null, 'situacao', due.status,
    'vistos', (select coalesce(jsonb_agg(e.payment_id || ':' || e.status), '[]') from public.lks_orders o join public.lks_payment_events e on e.order_id = o.id where o.subscription_id = due.id))), '[]') into out from due;
  return out;
end $function$;
revoke all on function public.lks_subscriptions_to_check(uuid) from public, anon, authenticated, service_role;
grant execute on function public.lks_subscriptions_to_check(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.lks_admin_projects(p_search text, p_filter text, p_offset integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with base as (
    select p.id, p.title, p.business_name, p.current_version, p.created_at, p.updated_at, p.deleted_at, u.email, s.status, s.slug, s.plan, s.paid_until, s.live_version, s.suspended_reason, s.cancel_asked_at,
      (select string_agg(d.host, ', ') from public.lks_domains d where d.project_id = p.id) as domains
    from public.lks_projects p join public.lks_sites s on s.project_id = p.id left join auth.users u on u.id = p.user_id
    where case p_filter when 'excluidos' then p.deleted_at is not null when 'no_ar' then p.deleted_at is null and s.live_version is not null and s.status <> 'suspenso' when 'fora' then p.deleted_at is null and s.live_version is null
        when 'falha' then p.deleted_at is null and s.status = 'falha' when 'suspensos' then p.deleted_at is null and s.status = 'suspenso' when 'pagamento' then p.deleted_at is null and s.status = 'aguardando_pagamento'
        when 'vencidos' then p.deleted_at is null and s.paid_until < now() and s.cancel_asked_at is null when 'cancelados' then p.deleted_at is null and s.cancel_asked_at is not null
        when 'registrar' then exists (select 1 from public.lks_domains d where d.project_id = p.id and d.needs_registration) else p.deleted_at is null end)
  , found as (select * from base where p_search = '' or position(lower(p_search) in lower(concat_ws(' ', title, business_name, email, slug, domains, id))) > 0)
  select jsonb_build_object('total', (select count(*) from found), 'projetos', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from found order by updated_at desc limit 25 offset greatest(p_offset, 0)) x), '[]'))
$function$;
revoke all on function public.lks_admin_projects(text,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.lks_admin_projects(text,text,integer) to service_role;
CREATE OR REPLACE FUNCTION public.lks_create_order(p_owner uuid, p_project uuid, p_plan text, p_prices jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.lks_sites; p public.lks_projects; o public.lks_orders; k text;
begin
  select * into s from public.lks_sites where project_id = p_project and owner_id = p_owner for update;
  select * into p from public.lks_projects where id = p_project and deleted_at is null;
  if s.project_id is null or p.id is null then raise exception 'not_found'; end if;
  if s.status = 'suspenso' and s.suspended_reason is distinct from 'pagamento' then raise exception 'suspended'; end if;
  if s.slug is null then raise exception 'slug_missing'; end if;
  if p_plan = 'mensal' and s.plan = 'dominio' and s.paid_until > now() then raise exception 'plan_active'; end if;
  -- não acumula mais de um período adiantado
  if s.plan = p_plan and s.paid_until > now() + (case when p_plan = 'mensal' then interval '1 month' else interval '1 year' end) then raise exception 'already_paid'; end if;
  -- a publicação é cobrada uma única vez por site, em qualquer plano
  k := case when p_plan = 'dominio' then case when s.setup_paid_at is null then 'publicacao_dominio' else 'dominio' end
    when p_plan = 'mensal' then case when s.setup_paid_at is null then 'publicacao' else 'mensalidade' end end;
  if k is null then raise exception 'invalid_request'; end if;
  select * into o from public.lks_orders where project_id = p_project and status in ('pendente', 'recusado') for update;
  if o.id is not null then
    if o.kind = k and o.amount_cents = (p_prices->k->>'centavos')::integer and o.expires_at > now() + interval '1 hour' then return to_jsonb(o); end if;
    update public.lks_orders set status = 'cancelado' where id = o.id;
  end if;
  insert into public.lks_orders (owner_id, project_id, project_title, kind, amount_cents, description)
    values (p_owner, p_project, p.title, k, (p_prices->k->>'centavos')::integer, p_prices->k->>'nome') returning * into o;
  if s.status in ('nao_publicado', 'despublicado') and (s.paid_until is null or s.paid_until <= now()) then update public.lks_sites set status = 'aguardando_pagamento' where project_id = p_project; end if;
  perform public.lks_log(p_owner, 'cliente', p_project, 'pedido_criado', 'ok', jsonb_build_object('pedido', o.id, 'tipo', k, 'centavos', o.amount_cents));
  return to_jsonb(o);
end $function$;
revoke all on function public.lks_create_order(uuid,uuid,text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.lks_create_order(uuid,uuid,text,jsonb) to service_role;
CREATE OR REPLACE FUNCTION public.lks_subscription_open(p_owner uuid, p_project uuid, p_prices jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.lks_sites; p public.lks_projects; x public.lks_subscriptions;
begin
  select * into s from public.lks_sites where project_id = p_project and owner_id = p_owner for update;
  select * into p from public.lks_projects where id = p_project and deleted_at is null;
  if s.project_id is null or p.id is null then raise exception 'not_found'; end if;
  if s.status = 'suspenso' and s.suspended_reason is distinct from 'pagamento' then raise exception 'suspended'; end if;
  if s.plan is null or s.paid_until is null or s.paid_until < now() + interval '1 hour' then raise exception 'renew_first'; end if;
  if exists (select 1 from public.lks_subscriptions where project_id = p_project and status in ('ativa', 'pausada') and stop_asked_at is null) then raise exception 'already_renewing'; end if;
  perform public.lks_subscription_stop(p_project, p_owner, 'cliente', 'refeita'); -- um pedido que não foi concluído é trocado
  insert into public.lks_subscriptions (owner_id, project_id, project_title, plan, amount_cents, starts_at)
    values (p_owner, p_project, p.title, s.plan, (p_prices->case s.plan when 'dominio' then 'dominio' else 'mensalidade' end->>'centavos')::integer, s.paid_until) returning * into x;
  perform public.lks_log(p_owner, 'cliente', p_project, 'renovacao_pedida', 'ok', jsonb_build_object('centavos', x.amount_cents, 'plano', x.plan));
  return to_jsonb(x);
end $function$;
revoke all on function public.lks_subscription_open(uuid,uuid,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.lks_subscription_open(uuid,uuid,jsonb) to service_role;
CREATE OR REPLACE FUNCTION public.lks_subscription_stop(p_project uuid, p_actor uuid, p_kind text, p_reason text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer;
begin
  with x as (update public.lks_subscriptions set stop_asked_at = now(), stop_reason = p_reason, checked_at = null where project_id = p_project and status <> 'cancelada' and stop_asked_at is null returning status)
    select count(*) filter (where status <> 'pendente') into n from x;
  if n > 0 then perform public.lks_log(p_actor, p_kind, p_project, 'renovacao_parar', 'ok', jsonb_build_object('motivo', p_reason)); end if;
  return n;
end $function$;
revoke all on function public.lks_subscription_stop(uuid,uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function public.lks_subscription_stop(uuid,uuid,text,text) to service_role;
CREATE OR REPLACE FUNCTION public.lks_add_domain(p_owner uuid, p_project uuid, p_host text, p_register boolean, p_root text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.lks_sites; d uuid; last_owner uuid;
begin
  select x.* into s from public.lks_sites x join public.lks_projects p on p.id = x.project_id where x.project_id = p_project and x.owner_id = p_owner and p.deleted_at is null for update of x;
  if s.project_id is null then raise exception 'not_found'; end if;
  if s.plan is distinct from 'dominio' or s.paid_until is null or s.paid_until <= now() then raise exception 'domain_plan_required'; end if;
  if s.status = 'suspenso' then raise exception 'suspended'; end if;
  if exists (select 1 from public.lks_domains where project_id = p_project and host = p_host) then raise exception 'already_done'; end if;
  if (select count(*) from public.lks_domains where project_id = p_project) >= 3 then raise exception 'too_many_domains'; end if;
  -- quem foi o último a provar a posse não precisa provar de novo
  select p.user_id into last_owner from public.lks_audit a left join public.lks_projects p on p.id = a.project_id
    where a.action = 'dominio_verificado' and a.detail->>'raiz' = p_root order by a.id desc limit 1;
  insert into public.lks_domains (project_id, owner_id, site_key, host, needs_registration, expires_at, root, proven)
    values (p_project, p_owner, s.storage_key, p_host, p_register, now() + case when p_register then interval '30 days' else interval '7 days' end, p_root, coalesce(last_owner = p_owner, false)) returning id into d;
  perform public.lks_log(p_owner, 'cliente', p_project, 'dominio_pedido', 'ok', jsonb_build_object('dominio', p_host, 'registrar', p_register));
  return d;
end $function$;
revoke all on function public.lks_add_domain(uuid,uuid,text,boolean,text) from public, anon, authenticated, service_role;
grant execute on function public.lks_add_domain(uuid,uuid,text,boolean,text) to service_role;
CREATE OR REPLACE FUNCTION public.lks_subscription_state(p_id uuid, p_status text, p_next timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare x public.lks_subscriptions;
begin
  select * into x from public.lks_subscriptions where id = p_id for update;
  if x.id is null or x.status = 'cancelada' then return; end if;
  update public.lks_subscriptions set status = p_status, next_at = coalesce(p_next, next_at), cancelled_at = case when p_status = 'cancelada' then now() end,
    last_error = case when p_status = 'ativa' and x.status <> 'ativa' then null else last_error end where id = p_id;
  if p_status = x.status then return; end if;
  if p_status = 'ativa' and x.stop_asked_at is null then update public.lks_sites set cancel_asked_at = null where project_id = x.project_id and cancel_asked_at is not null; end if;
  if x.status = 'pendente' and p_status = 'cancelada' then return; end if; -- desistiu antes de confirmar: nada a registrar
  perform public.lks_log(null, 'sistema', x.project_id, 'renovacao_' || p_status, 'ok', jsonb_build_object('centavos', x.amount_cents, 'motivo', coalesce(x.stop_reason, 'provedor'), 'proxima', p_next));
end $function$;
revoke all on function public.lks_subscription_state(uuid,text,timestamp with time zone) from public, anon, authenticated, service_role;
grant execute on function public.lks_subscription_state(uuid,text,timestamp with time zone) to service_role;
CREATE OR REPLACE FUNCTION public.lks_apply_payment(p_order uuid, p_payment text, p_status text, p_amount integer, p_refunded integer, p_method text, p_detail text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o public.lks_orders; s public.lks_sites; result text; start timestamptz; stop timestamptz; still boolean;
begin
  select * into o from public.lks_orders where id = p_order for update;
  if o.id is null then return 'pedido_desconhecido'; end if;
  if exists (select 1 from public.lks_payment_events where payment_id = p_payment and status = p_status and refunded_cents = p_refunded) then return 'repetido'; end if;
  select * into s from public.lks_sites where project_id = o.project_id for update;

  if p_status = 'aprovado' then
    if p_amount <> o.amount_cents then result := 'valor_divergente';
    elsif o.payment_id = p_payment then result := case when p_refunded > 0 then 'reembolso_parcial' else 'sem_mudanca' end;
    elsif o.payment_id is not null then result := 'duplicado';
    else
      result := 'liberado';
      start := greatest(now(), coalesce(s.paid_until, now()));
      stop := start + case when o.kind in ('publicacao_dominio', 'dominio') then interval '1 year' else interval '1 month' end;
      update public.lks_orders set status = 'aprovado', payment_id = p_payment, payment_method = p_method, paid_at = now(), period_from = start, period_to = stop where id = o.id;
      if s.project_id is null then result := 'sem_projeto';
      else
        update public.lks_sites set plan = case when o.kind in ('publicacao_dominio', 'dominio') then 'dominio' else 'mensal' end, setup_paid_at = coalesce(setup_paid_at, now()), paid_until = stop,
          status = case when status in ('nao_publicado', 'aguardando_pagamento') then 'pago' else status end where project_id = o.project_id returning * into s;
        if s.status = 'suspenso' and s.suspended_reason = 'pagamento' then
          perform public.lks_reactivate(o.project_id, null, 'sistema');
          select * into s from public.lks_sites where project_id = o.project_id;
        end if;
        if s.status = 'pago' and s.live_release is null and s.slug is not null then
          begin perform public.lks_enqueue(o.project_id, o.owner_id, 'sistema');
          exception when raise_exception then perform public.lks_log(null, 'sistema', o.project_id, 'publicacao_automatica', 'recusada', jsonb_build_object('motivo', sqlerrm)); end;
        end if;
      end if;
    end if;
  elsif p_status in ('estornado', 'contestado') then
    if o.payment_id is distinct from p_payment then result := 'devolvido_sem_efeito';
    elsif o.status <> 'aprovado' then
      result := 'sem_mudanca';
      update public.lks_orders set status = p_status, refunded_cents = p_refunded where id = o.id;
    else
      result := 'retirado';
      update public.lks_orders set status = p_status, refunded_cents = p_refunded where id = o.id;
      if s.project_id is not null then
        -- só o período comprado por este pedido é devolvido
        stop := s.paid_until - (o.period_to - o.period_from);
        still := exists (select 1 from public.lks_orders where project_id = o.project_id and status = 'aprovado' and kind in ('publicacao', 'publicacao_dominio'));
        update public.lks_sites set paid_until = stop, setup_paid_at = case when still then setup_paid_at end where project_id = o.project_id returning * into s;
        if s.paid_until <= now() then
          if s.live_release is not null or s.status in ('aguardando_processamento', 'preparando', 'publicando', 'verificando') then
            if s.status <> 'suspenso' then perform public.lks_take_down(o.project_id, null, 'sistema', 'suspender', 'pagamento'); end if;
          elsif s.status = 'pago' then update public.lks_sites set status = 'nao_publicado' where project_id = o.project_id;
          end if;
        end if;
      end if;
    end if;
  elsif o.status in ('pendente', 'recusado') then
    result := 'anotado';
    update public.lks_orders set status = case p_status when 'pendente' then 'pendente' when 'expirado' then 'expirado' else 'recusado' end, payment_method = p_method where id = o.id;
  else result := 'sem_mudanca';
  end if;

  if result = 'reembolso_parcial' then update public.lks_orders set refunded_cents = p_refunded where id = o.id; end if;
  insert into public.lks_payment_events (order_id, payment_id, status, amount_cents, refunded_cents, method, detail, outcome) values (o.id, p_payment, p_status, p_amount, p_refunded, left(p_method, 40), left(p_detail, 80), result);
  perform public.lks_log(null, 'sistema', o.project_id, 'pagamento_' || p_status, result, jsonb_build_object('pedido', o.id, 'pagamento', p_payment, 'centavos', p_amount));
  return result;
end $function$;
revoke all on function public.lks_apply_payment(uuid,text,text,integer,integer,text,text) from public, anon, authenticated, service_role;
grant execute on function public.lks_apply_payment(uuid,text,text,integer,integer,text,text) to service_role;
CREATE OR REPLACE FUNCTION public.lks_apply_renewal(p_subscription uuid, p_charge text, p_payment text, p_status text, p_amount integer, p_refunded integer, p_method text, p_detail text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare x public.lks_subscriptions; o public.lks_orders; same boolean;
begin
  select * into x from public.lks_subscriptions where id = p_subscription for update;
  if x.id is null then return 'pedido_desconhecido'; end if;
  select * into o from public.lks_orders where charge_id = p_charge;
  if o.id is null and p_status not in ('aprovado', 'estornado', 'contestado') then
    if p_status = 'recusado' and x.last_error is distinct from p_payment then
      update public.lks_subscriptions set last_error = p_payment where id = x.id;
      perform public.lks_log(null, 'sistema', x.project_id, 'renovacao_recusada', 'ok', jsonb_build_object('centavos', x.amount_cents, 'cobranca', p_charge));
    end if;
    return 'anotado';
  end if;
  if o.id is null then
    -- nasce fechado para não disputar lugar com um pedido aberto pelo cliente; quem aprova é lks_apply_payment, logo abaixo
    insert into public.lks_orders (owner_id, project_id, project_title, kind, amount_cents, description, status, subscription_id, charge_id)
      values (x.owner_id, x.project_id, x.project_title, case x.plan when 'dominio' then 'dominio' else 'mensalidade' end, x.amount_cents,
        case x.plan when 'dominio' then 'Renovação automática: 1 ano com domínio próprio' else 'Renovação automática: 1 mês de hospedagem' end, 'cancelado', x.id, p_charge) returning * into o;
    select s.plan = x.plan into same from public.lks_sites s where s.project_id = x.project_id;
    if p_status = 'aprovado' and same is false then
      -- cobrou depois de o cliente trocar de plano: não mexe no plano e chama a equipe para devolver
      insert into public.lks_payment_events (order_id, payment_id, status, amount_cents, refunded_cents, method, detail, outcome) values (o.id, p_payment, p_status, p_amount, p_refunded, left(p_method, 40), left(p_detail, 80), 'duplicado');
      perform public.lks_log(null, 'sistema', x.project_id, 'pagamento_aprovado', 'duplicado', jsonb_build_object('pedido', o.id, 'pagamento', p_payment, 'centavos', p_amount));
      return 'duplicado';
    end if;
  end if;
  if p_status = 'aprovado' then update public.lks_subscriptions set last_error = null where id = x.id and last_error is not null; end if;
  return public.lks_apply_payment(o.id, p_payment, p_status, p_amount, p_refunded, p_method, p_detail);
end $function$;
revoke all on function public.lks_apply_renewal(uuid,text,text,text,integer,integer,text,text) from public, anon, authenticated, service_role;
grant execute on function public.lks_apply_renewal(uuid,text,text,text,integer,integer,text,text) to service_role;
alter table public.lks_sites drop column if exists domain_until, drop column if exists domain_off;
alter table public.lks_orders drop column if exists domain_from, drop column if exists domain_to;
commit;
