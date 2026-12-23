-- LKS Digital Studio | Plataforma, parte 9: preços pelo painel, renovação automática, cancelamento do plano, devoluções e encerramento da conta.
-- Só acrescenta: não apaga tabelas nem linhas. Pode ser aplicada de novo sem efeito.
begin;

-- ---------- Preços ----------
create table if not exists public.lks_prices (
  id boolean primary key default true check (id),
  publicacao integer not null default 2990 check (publicacao between 100 and 100000),
  mes integer not null default 1200 check (mes between 100 and 100000),
  ano integer not null default 7990 check (ano between 100 and 100000),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.lks_prices (id) values (true) on conflict (id) do nothing;
create or replace function public.lks_prices_get() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('publicacao', publicacao, 'mes', mes, 'ano', ano, 'mudou_em', case when updated_by is not null then updated_at end) from public.lks_prices
$$;
-- Só o proprietário. Vale para cobranças novas: quem já ligou a renovação automática continua com o valor que aceitou.
create or replace function public.lks_prices_set(p_actor uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare old public.lks_prices; new_row public.lks_prices;
begin
  if not exists (select 1 from public.lks_admins where user_id = p_actor and role = 'proprietario') then raise exception 'role_denied'; end if;
  select * into old from public.lks_prices for update;
  begin
    update public.lks_prices set publicacao = (p->>'publicacao')::integer, mes = (p->>'mes')::integer, ano = (p->>'ano')::integer, updated_at = now(), updated_by = p_actor where id returning * into new_row;
  exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then raise exception 'price_invalid'; end;
  perform public.lks_log(p_actor, 'equipe', null, 'precos_mudaram', 'ok', jsonb_build_object('antes', jsonb_build_array(old.publicacao, old.mes, old.ano), 'depois', jsonb_build_array(new_row.publicacao, new_row.mes, new_row.ano)));
  return public.lks_prices_get();
end $$;

-- ---------- Renovação automática ----------
alter table public.lks_sites add column if not exists cancel_asked_at timestamptz; -- o cliente pediu para encerrar no fim do período pago
alter table public.lks_orders add column if not exists subscription_id uuid, add column if not exists charge_id text, add column if not exists refund_asked_at timestamptz;
create unique index if not exists lks_orders_charge_key on public.lks_orders (charge_id) where charge_id is not null;
create index if not exists lks_orders_subscription_idx on public.lks_orders (subscription_id) where subscription_id is not null;
create index if not exists lks_orders_payment_idx on public.lks_orders (payment_id) where payment_id is not null;

create table if not exists public.lks_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  project_id uuid not null,
  project_title text not null,
  plan text not null check (plan in ('mensal', 'dominio')),
  amount_cents integer not null check (amount_cents > 0),
  provider_id text unique,
  status text not null default 'pendente' check (status in ('pendente', 'ativa', 'pausada', 'cancelada')),
  starts_at timestamptz not null,
  next_at timestamptz,
  last_error text,
  stop_asked_at timestamptz, -- a LKS já decidiu parar; falta o provedor confirmar
  stop_reason text,
  checked_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists lks_subscriptions_open_key on public.lks_subscriptions (project_id) where status <> 'cancelada' and stop_asked_at is null;
create index if not exists lks_subscriptions_owner_idx on public.lks_subscriptions (owner_id);
create index if not exists lks_subscriptions_check_idx on public.lks_subscriptions (checked_at nulls first) where status <> 'cancelada';
-- O valor aceito pelo cliente não muda depois, nem pelo servidor.
create or replace function public.lks_subscriptions_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'append_only'; end if;
  if (new.owner_id, new.project_id, new.plan, new.amount_cents, new.created_at) is distinct from (old.owner_id, old.project_id, old.plan, old.amount_cents, old.created_at) then raise exception 'subscription_locked'; end if;
  if old.status = 'cancelada' and new.status <> 'cancelada' then raise exception 'subscription_locked'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists lks_subscriptions_guard on public.lks_subscriptions;
create trigger lks_subscriptions_guard before update or delete on public.lks_subscriptions for each row execute function public.lks_subscriptions_guard();

-- Pede para parar. Quem confirma no provedor é o servidor, na hora ou pela fila.
create or replace function public.lks_subscription_stop(p_project uuid, p_actor uuid, p_kind text, p_reason text) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  with x as (update public.lks_subscriptions set stop_asked_at = now(), stop_reason = p_reason, checked_at = null where project_id = p_project and status <> 'cancelada' and stop_asked_at is null returning status)
    select count(*) filter (where status <> 'pendente') into n from x;
  if n > 0 then perform public.lks_log(p_actor, p_kind, p_project, 'renovacao_parar', 'ok', jsonb_build_object('motivo', p_reason)); end if;
  return n;
end $$;

-- A primeira cobrança automática é no dia em que o período já pago termina: ninguém paga duas vezes o mesmo período.
create or replace function public.lks_subscription_open(p_owner uuid, p_project uuid, p_prices jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
end $$;
create or replace function public.lks_subscription_link(p_id uuid, p_provider text) returns void
language sql security definer set search_path = '' as $$ update public.lks_subscriptions set provider_id = p_provider where id = p_id $$;

-- O que o provedor respondeu sobre a renovação
create or replace function public.lks_subscription_state(p_id uuid, p_status text, p_next timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- O que conferir agora no provedor, com o que já se sabe de cada cobrança. Antes, para sozinha a renovação que perdeu o sentido.
create or replace function public.lks_subscriptions_to_check(p_project uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- Cobrança automática. A aprovada vira um pedido pago, com as mesmas regras de qualquer pagamento; a recusada só avisa.
create or replace function public.lks_apply_renewal(p_subscription uuid, p_charge text, p_payment text, p_status text, p_amount integer, p_refunded integer, p_method text, p_detail text) returns text
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- ---------- Cancelamento do plano ----------
-- O cliente encerra quando quiser: o site fica no ar até o fim do que já pagou, sem nova cobrança. Dá para voltar atrás até lá.
create or replace function public.lks_plan_cancel(p_owner uuid, p_project uuid, p_undo boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.lks_sites;
begin
  select * into s from public.lks_sites where project_id = p_project and owner_id = p_owner and exists (select 1 from public.lks_projects where id = p_project and deleted_at is null) for update;
  if s.project_id is null then raise exception 'not_found'; end if;
  if p_undo then
    if s.cancel_asked_at is null then raise exception 'already_done'; end if;
    update public.lks_sites set cancel_asked_at = null where project_id = p_project;
    perform public.lks_log(p_owner, 'cliente', p_project, 'plano_retomado');
    return;
  end if;
  if s.cancel_asked_at is not null then raise exception 'already_done'; end if;
  if s.paid_until is null then raise exception 'no_plan'; end if;
  update public.lks_sites set cancel_asked_at = now() where project_id = p_project;
  perform public.lks_subscription_stop(p_project, p_owner, 'cliente', 'plano_cancelado');
  perform public.lks_log(p_owner, 'cliente', p_project, 'plano_cancelado', 'ok', jsonb_build_object('ate', s.paid_until));
end $$;
-- Quem paga de novo por conta própria desistiu de cancelar.
create or replace function public.lks_orders_paid() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'aprovado' and old.status <> 'aprovado' and new.subscription_id is null then update public.lks_sites set cancel_asked_at = null where project_id = new.project_id and cancel_asked_at is not null; end if;
  return null;
end $$;
drop trigger if exists lks_orders_paid on public.lks_orders;
create trigger lks_orders_paid after update on public.lks_orders for each row execute function public.lks_orders_paid();

create or replace function public.lks_due(p_grace_days integer) returns setof uuid
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- ---------- Devoluções ----------
create table if not exists public.lks_requests (
  id bigint generated always as identity primary key,
  owner_id uuid not null,
  project_id uuid not null,
  order_id uuid not null references public.lks_orders(id),
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'aberto' check (status in ('aberto', 'devolvido', 'recusado')),
  answer text check (char_length(answer) <= 500),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid
);
create unique index if not exists lks_requests_open_key on public.lks_requests (order_id) where status = 'aberto';
create index if not exists lks_requests_owner_idx on public.lks_requests (owner_id);
create index if not exists lks_requests_project_idx on public.lks_requests (project_id);
create index if not exists lks_requests_status_idx on public.lks_requests (status, id desc);

create or replace function public.lks_refund_ask(p_owner uuid, p_project uuid, p_order uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.lks_orders;
begin
  select * into o from public.lks_orders where id = p_order and project_id = p_project and owner_id = p_owner for update;
  if o.id is null then raise exception 'not_found'; end if;
  if o.status <> 'aprovado' then raise exception 'not_refundable'; end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required'; end if;
  if exists (select 1 from public.lks_requests where order_id = p_order and status = 'aberto') then raise exception 'already_asked'; end if;
  insert into public.lks_requests (owner_id, project_id, order_id, reason) values (p_owner, p_project, p_order, left(trim(p_reason), 500));
  perform public.lks_log(p_owner, 'cliente', p_project, 'devolucao_pedida', 'ok', jsonb_build_object('pedido', p_order, 'centavos', o.amount_cents));
end $$;
create or replace function public.lks_refund_refuse(p_actor uuid, p_request bigint, p_answer text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.lks_requests;
begin
  if char_length(trim(coalesce(p_answer, ''))) < 3 then raise exception 'reason_required'; end if;
  update public.lks_requests set status = 'recusado', answer = left(trim(p_answer), 500), closed_at = now(), closed_by = p_actor where id = p_request and status = 'aberto' returning * into r;
  if r.id is null then raise exception 'already_done'; end if;
  perform public.lks_log(p_actor, 'equipe', r.project_id, 'devolucao_recusada', 'ok', jsonb_build_object('pedido', r.order_id, 'resposta', r.answer));
end $$;
-- Autoriza a devolução de um pagamento que a LKS confirmou neste projeto. O dinheiro só é dado como devolvido quando o provedor confirmar.
create or replace function public.lks_refund_begin(p_actor uuid, p_project uuid, p_payment text, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare o public.lks_orders;
begin
  if not exists (select 1 from public.lks_admins where user_id = p_actor and role = 'proprietario') then raise exception 'role_denied'; end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'reason_required'; end if;
  select x.* into o from public.lks_orders x join public.lks_payment_events e on e.order_id = x.id where x.project_id = p_project and e.payment_id = p_payment and e.status = 'aprovado' limit 1 for update of x;
  if o.id is null then raise exception 'payment_not_found'; end if;
  if exists (select 1 from public.lks_payment_events where payment_id = p_payment and status in ('estornado', 'contestado')) then raise exception 'already_done'; end if;
  if o.payment_id = p_payment then
    update public.lks_orders set refund_asked_at = now(), checked_at = null where id = o.id;
    perform public.lks_subscription_stop(p_project, p_actor, 'equipe', 'devolucao'); -- não devolve hoje para cobrar de novo amanhã
  end if;
  perform public.lks_log(p_actor, 'equipe', p_project, 'devolver', 'pedido', jsonb_build_object('pedido', o.id, 'pagamento', p_payment, 'motivo', left(p_reason, 200)));
  return o.id;
end $$;
create or replace function public.lks_requests_settle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('estornado', 'contestado') and old.status is distinct from new.status then update public.lks_requests set status = 'devolvido', closed_at = now() where order_id = new.id and status = 'aberto'; end if;
  return null;
end $$;
drop trigger if exists lks_requests_settle on public.lks_orders;
create trigger lks_requests_settle after update on public.lks_orders for each row execute function public.lks_requests_settle();

-- Também confere a devolução pedida que o provedor ainda não tinha concluído.
create or replace function public.lks_orders_to_check(p_project uuid default null) returns setof uuid
language sql security definer set search_path = '' as $$
  update public.lks_orders set checked_at = now() where id in (
    select id from public.lks_orders where preference_id is not null and (p_project is null or project_id = p_project)
      and (status in ('pendente', 'recusado') or (status in ('cancelado', 'expirado') and updated_at > now() - interval '3 days') or (status = 'aprovado' and refund_asked_at > now() - interval '10 days'))
      and (checked_at is null or checked_at < now() - case when p_project is null then interval '10 minutes' else interval '5 seconds' end)
    order by checked_at nulls first limit 20 for update skip locked) returning id
$$;

-- ---------- Encerrar a conta ----------
-- Para todas as renovações. Quem está na equipe sai dela antes. Devolve quantas o provedor ainda precisa confirmar.
create or replace function public.lks_account_close(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  if exists (select 1 from public.lks_admins where user_id = p_user) then raise exception 'team_member'; end if;
  for x in select distinct project_id from public.lks_subscriptions where owner_id = p_user and status <> 'cancelada' and stop_asked_at is null loop perform public.lks_subscription_stop(x, p_user, 'cliente', 'conta_encerrada'); end loop;
  return coalesce((select jsonb_agg(distinct project_id) from public.lks_subscriptions where owner_id = p_user and status <> 'cancelada' and provider_id is not null), '[]');
end $$;

-- ---------- Painel ----------
create or replace function public.lks_admin_subscriptions(p_filter text, p_offset integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  with found as (select b.id, b.project_id, b.project_title, b.plan, b.amount_cents, b.status, b.starts_at, coalesce(b.next_at, b.starts_at) as next_at, b.last_error is not null as recusada, b.stop_asked_at is not null and b.status <> 'cancelada' as parando, b.stop_reason, b.cancelled_at, b.created_at, u.email
    from public.lks_subscriptions b left join auth.users u on u.id = b.owner_id
    where case p_filter when 'ativas' then b.status = 'ativa' when 'pausadas' then b.status = 'pausada' when 'recusadas' then b.status in ('ativa', 'pausada') and b.last_error is not null when 'canceladas' then b.status = 'cancelada' and b.next_at is not null when 'pendentes' then b.status = 'pendente' else b.status in ('ativa', 'pausada') end)
  select jsonb_build_object('total', (select count(*) from found), 'por_mes_centavos', (select coalesce(sum(case plan when 'mensal' then amount_cents else round(amount_cents / 12.0) end), 0) from public.lks_subscriptions where status = 'ativa' and stop_asked_at is null),
    'assinaturas', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from found order by created_at desc limit 25 offset greatest(p_offset, 0)) x), '[]'))
$$;
create or replace function public.lks_admin_requests(p_filter text, p_offset integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  with found as (select r.id, r.project_id, o.project_title, r.reason, r.status, r.answer, r.created_at, r.closed_at, o.amount_cents, o.paid_at, o.payment_id, r.created_at <= o.paid_at + interval '7 days' as em_7_dias, u.email
    from public.lks_requests r join public.lks_orders o on o.id = r.order_id left join auth.users u on u.id = r.owner_id where case when p_filter = '' then r.status = 'aberto' else r.status = p_filter end)
  select jsonb_build_object('total', (select count(*) from found), 'devolucoes', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from found order by id desc limit 25 offset greatest(p_offset, 0)) x), '[]'))
$$;
-- O que ainda espera uma decisão: some da lista quando o dinheiro volta para o cliente
create or replace function public.lks_payments_to_review() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (select e.id, e.order_id, o.project_id, e.payment_id, e.status, e.amount_cents, e.refunded_cents, e.outcome, e.created_at from public.lks_payment_events e join public.lks_orders o on o.id = e.order_id
    where e.outcome in ('duplicado', 'valor_divergente', 'sem_projeto', 'reembolso_parcial') and not exists (select 1 from public.lks_payment_events z where z.payment_id = e.payment_id and z.status in ('estornado', 'contestado')) order by e.id desc limit 30) x
$$;
create or replace function public.lks_admin_projects(p_search text, p_filter text, p_offset integer) returns jsonb
language sql stable security definer set search_path = '' as $$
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
$$;

-- ---------- Avisos por e-mail ----------
create or replace function public.lks_notice_from_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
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
end $$;
-- Quem renova sozinho recebe o aviso da cobrança que vem; quem cancelou, a data em que o site sai do ar; os outros, o lembrete de renovar.
create or replace function public.lks_notice_due(p_days integer) returns void
language sql security definer set search_path = '' as $$
  insert into public.lks_notices (key, kind, audience, project_id, detail)
  select k || ':' || project_id || ':' || paid_until::date, k, 'cliente', project_id, jsonb_build_object('centavos', amount_cents)
  from (select s.project_id, s.paid_until, b.amount_cents, case when s.paid_until <= now() then 'venceu' when s.cancel_asked_at is not null then 'encerra' when b.id is not null then 'renova' else 'vence' end as k
    from public.lks_sites s join public.lks_projects p on p.id = s.project_id left join public.lks_subscriptions b on b.project_id = s.project_id and b.status = 'ativa' and b.stop_asked_at is null
    where p.deleted_at is null and s.live_release is not null and s.status <> 'suspenso' and s.paid_until between now() - interval '30 days' and now() + make_interval(days => p_days)) x
  -- a cobrança automática leva algumas horas para ser confirmada: não assusta quem já está com o pagamento a caminho
  where not (k = 'venceu' and amount_cents is not null and paid_until > now() - interval '1 day')
  on conflict (key) do nothing
$$;

-- ---------- Permissões ----------
alter table public.lks_prices enable row level security;
alter table public.lks_subscriptions enable row level security;
alter table public.lks_requests enable row level security;
drop policy if exists lks_subscriptions_own on public.lks_subscriptions;
create policy lks_subscriptions_own on public.lks_subscriptions for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists lks_requests_own on public.lks_requests;
create policy lks_requests_own on public.lks_requests for select to authenticated using ((select auth.uid()) = owner_id);
revoke all on public.lks_prices, public.lks_subscriptions, public.lks_requests from public, anon, authenticated, service_role;
grant select (cancel_asked_at) on public.lks_sites to authenticated;
grant select (subscription_id) on public.lks_orders to authenticated;
grant select (id, owner_id, project_id, plan, amount_cents, status, starts_at, next_at, last_error, stop_asked_at, created_at) on public.lks_subscriptions to authenticated;
grant select (id, owner_id, project_id, order_id, reason, status, answer, created_at, closed_at) on public.lks_requests to authenticated;
grant select on public.lks_prices, public.lks_subscriptions, public.lks_requests to service_role;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'lks\_prices\_%' or p.proname like 'lks\_subscription%' or p.proname like 'lks\_refund\_%' or p.proname like 'lks\_requests\_%'
      or p.proname in ('lks_apply_renewal', 'lks_plan_cancel', 'lks_orders_paid', 'lks_due', 'lks_orders_to_check', 'lks_account_close', 'lks_admin_subscriptions', 'lks_admin_requests', 'lks_payments_to_review', 'lks_admin_projects', 'lks_notice_from_audit', 'lks_notice_due')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
