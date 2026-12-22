-- LKS Digital Studio | Plataforma, parte 3: pedidos, avisos de pagamento e vencimentos.
begin;

-- Sem ligação em cascata com o projeto: excluir o site não apaga o histórico financeiro.
create table if not exists public.lks_orders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  project_id uuid not null,
  project_title text not null,
  kind text not null check (kind in ('publicacao', 'mensalidade', 'publicacao_dominio', 'dominio')),
  amount_cents integer not null check (amount_cents > 0),
  currency text not null default 'BRL' check (currency = 'BRL'),
  description text not null,
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado', 'cancelado', 'expirado', 'estornado', 'contestado')),
  preference_id text,
  checkout_url text,
  payment_id text,
  payment_method text,
  refunded_cents integer not null default 0,
  period_from timestamptz,
  period_to timestamptz,
  paid_at timestamptz,
  checked_at timestamptz,
  expires_at timestamptz not null default now() + interval '3 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists lks_orders_open_key on public.lks_orders (project_id) where status in ('pendente', 'recusado');
create index if not exists lks_orders_owner_idx on public.lks_orders (owner_id, created_at desc);
create index if not exists lks_orders_project_idx on public.lks_orders (project_id, created_at desc);
create index if not exists lks_orders_status_idx on public.lks_orders (status, created_at desc);

create table if not exists public.lks_payment_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.lks_orders(id),
  payment_id text not null,
  status text not null,
  amount_cents integer not null,
  refunded_cents integer not null default 0,
  method text,
  detail text,
  outcome text not null,
  created_at timestamptz not null default now(),
  unique (payment_id, status, refunded_cents)
);
create index if not exists lks_payment_events_order_idx on public.lks_payment_events (order_id);

-- Quem paga, o quê e quanto não mudam depois de criado o pedido, nem pelo servidor.
create or replace function public.lks_orders_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'append_only'; end if;
  if (new.owner_id, new.project_id, new.kind, new.amount_cents, new.currency, new.created_at) is distinct from (old.owner_id, old.project_id, old.kind, old.amount_cents, old.currency, old.created_at) then
    raise exception 'order_locked';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists lks_orders_guard on public.lks_orders;
create trigger lks_orders_guard before update or delete on public.lks_orders for each row execute function public.lks_orders_guard();
drop trigger if exists lks_payment_events_locked on public.lks_payment_events;
create trigger lks_payment_events_locked before update or delete on public.lks_payment_events for each row execute function public.lks_audit_locked();

-- p_prices vem do catálogo do servidor (api/_lib/planos.js). O cliente só escolhe o plano.
create or replace function public.lks_create_order(p_owner uuid, p_project uuid, p_plan text, p_prices jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
end $$;
create or replace function public.lks_order_link(p_order uuid, p_preference text, p_url text) returns void
language sql security definer set search_path = '' as $$
  update public.lks_orders set preference_id = p_preference, checkout_url = p_url where id = p_order
$$;

-- Aplica o que o provedor informou sobre um pagamento. Repetir o mesmo aviso não faz nada.
create or replace function public.lks_apply_payment(p_order uuid, p_payment text, p_status text, p_amount integer, p_refunded integer, p_method text, p_detail text) returns text
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- Pedidos em aberto para conferir direto no provedor, caso um aviso tenha se perdido.
create or replace function public.lks_orders_to_check(p_project uuid default null) returns setof uuid
language sql security definer set search_path = '' as $$
  update public.lks_orders set checked_at = now() where id in (
    select id from public.lks_orders where preference_id is not null and (p_project is null or project_id = p_project)
      and (status in ('pendente', 'recusado') or (status in ('cancelado', 'expirado') and updated_at > now() - interval '3 days'))
      and (checked_at is null or checked_at < now() - case when p_project is null then interval '10 minutes' else interval '5 seconds' end)
    order by checked_at nulls first limit 20 for update skip locked) returning id
$$;

-- Vencimentos: pedido parado expira; site vencido há mais que a tolerância é suspenso, sem apagar nada.
create or replace function public.lks_due(p_grace_days integer) returns setof uuid
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  update public.lks_orders set status = 'expirado' where status in ('pendente', 'recusado') and expires_at < now();
  update public.lks_sites s set status = 'nao_publicado' where s.status in ('aguardando_pagamento', 'pago') and (s.paid_until is null or s.paid_until <= now())
    and not exists (select 1 from public.lks_orders o where o.project_id = s.project_id and o.status in ('pendente', 'recusado'));
  for x in select project_id from public.lks_sites where live_release is not null and status <> 'suspenso' and paid_until < now() - make_interval(days => p_grace_days) limit 100 for update skip locked loop
    perform public.lks_take_down(x, null, 'sistema', 'suspender', 'pagamento');
    return next x;
  end loop;
end $$;

alter table public.lks_orders enable row level security;
alter table public.lks_payment_events enable row level security;
drop policy if exists lks_orders_own on public.lks_orders;
create policy lks_orders_own on public.lks_orders for select to authenticated using ((select auth.uid()) = owner_id);
revoke all on public.lks_orders, public.lks_payment_events from anon, authenticated;
grant select (id, owner_id, project_id, project_title, kind, amount_cents, description, status, checkout_url, payment_id, payment_method, refunded_cents, period_from, period_to, paid_at, expires_at, created_at)
  on public.lks_orders to authenticated;
grant select on public.lks_orders, public.lks_payment_events to service_role;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('lks_orders_guard', 'lks_create_order', 'lks_order_link', 'lks_apply_payment', 'lks_orders_to_check', 'lks_due') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
