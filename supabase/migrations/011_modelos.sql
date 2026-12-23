-- 011: modelos de site pagos. Compra única por conta: vale para todos os sites da pessoa. Só acrescenta; pode ser repetida.
-- O preço vem do servidor (api/_lib/modelos.js). O pagamento é sempre conferido no provedor antes de chegar aqui.
begin;

create table if not exists public.lks_model_orders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  model text not null check (model ~ '^[a-z]{3,20}$'),
  model_name text not null,
  amount_cents integer not null check (amount_cents between 100 and 100000),
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado', 'cancelado', 'expirado', 'estornado', 'contestado')),
  preference_id text,
  checkout_url text,
  payment_id text,
  payment_method text,
  refunded_cents integer not null default 0,
  paid_at timestamptz,
  checked_at timestamptz,
  expires_at timestamptz not null default now() + interval '3 days',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists lks_model_orders_open_key on public.lks_model_orders (owner_id, model) where status in ('pendente', 'recusado');
create unique index if not exists lks_model_orders_payment_key on public.lks_model_orders (payment_id) where payment_id is not null;
create index if not exists lks_model_orders_owner_idx on public.lks_model_orders (owner_id, created_at desc);
create index if not exists lks_model_orders_created_idx on public.lks_model_orders (created_at desc);

-- Quem comprou, o quê e por quanto não mudam depois de criado o pedido, nem pelo servidor.
create or replace function public.lks_model_orders_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'append_only'; end if;
  if (new.id, new.owner_id, new.model, new.amount_cents, new.created_at) is distinct from (old.id, old.owner_id, old.model, old.amount_cents, old.created_at) then raise exception 'order_locked'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists lks_model_orders_guard on public.lks_model_orders;
create trigger lks_model_orders_guard before update or delete on public.lks_model_orders for each row execute function public.lks_model_orders_guard();

create or replace function public.lks_model_owned(p_owner uuid, p_model text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lks_model_orders where owner_id = p_owner and model = p_model and status = 'aprovado')
$$;

create or replace function public.lks_model_order(p_owner uuid, p_model text, p_name text, p_cents integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.lks_model_orders;
begin
  -- dois toques seguidos no botão não viram dois pedidos
  perform pg_advisory_xact_lock(hashtextextended('modelo:' || p_owner || ':' || p_model, 0));
  if public.lks_model_owned(p_owner, p_model) then raise exception 'model_owned'; end if;
  select * into o from public.lks_model_orders where owner_id = p_owner and model = p_model and status in ('pendente', 'recusado') for update;
  if o.id is not null then
    if o.amount_cents = p_cents and o.expires_at > now() + interval '1 hour' then return to_jsonb(o); end if;
    update public.lks_model_orders set status = 'cancelado' where id = o.id;
  end if;
  insert into public.lks_model_orders (owner_id, model, model_name, amount_cents) values (p_owner, p_model, p_name, p_cents) returning * into o;
  perform public.lks_log(p_owner, 'cliente', null, 'modelo_pedido', 'ok', jsonb_build_object('pedido', o.id, 'modelo', p_model, 'centavos', p_cents));
  return to_jsonb(o);
end $$;
create or replace function public.lks_model_link(p_order uuid, p_preference text, p_url text) returns void
language sql security definer set search_path = '' as $$
  update public.lks_model_orders set preference_id = p_preference, checkout_url = p_url where id = p_order
$$;

create or replace function public.lks_model_apply(p_order uuid, p_payment text, p_status text, p_amount integer, p_refunded integer, p_method text) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.lks_model_orders; v_result text;
begin
  select * into o from public.lks_model_orders where id = p_order for update;
  if o.id is null then return 'pedido_desconhecido'; end if;
  if p_status = 'aprovado' then
    if o.payment_id = p_payment and o.status = 'contestado' and p_refunded = 0 then
      -- a contestação foi decidida a favor da venda: o modelo volta para a pessoa
      v_result := 'liberado';
      update public.lks_model_orders set status = 'aprovado', refunded_cents = 0 where id = o.id;
    elsif o.payment_id = p_payment then
      if o.refunded_cents = p_refunded then return 'sem_mudanca'; end if;
      v_result := 'reembolso_parcial';
      update public.lks_model_orders set refunded_cents = p_refunded where id = o.id;
    elsif p_amount <> o.amount_cents then v_result := 'valor_divergente';
    -- outro pagamento, do mesmo pedido ou de um pedido antigo, para um modelo que já é da pessoa: a equipe devolve
    elsif o.payment_id is not null or public.lks_model_owned(o.owner_id, o.model) then v_result := 'duplicado';
    else
      v_result := 'liberado';
      update public.lks_model_orders set status = 'aprovado', payment_id = p_payment, payment_method = left(p_method, 40), paid_at = now(), refunded_cents = p_refunded where id = o.id;
      update public.lks_model_orders set status = 'cancelado' where owner_id = o.owner_id and model = o.model and id <> o.id and status in ('pendente', 'recusado');
    end if;
  elsif p_status in ('estornado', 'contestado') then
    if o.payment_id is distinct from p_payment then v_result := 'devolvido_sem_efeito';
    elsif o.status = p_status and o.refunded_cents = p_refunded then return 'sem_mudanca';
    else
      v_result := case when o.status = 'aprovado' then 'retirado' else 'sem_mudanca' end;
      update public.lks_model_orders set status = p_status, refunded_cents = p_refunded where id = o.id;
    end if;
  elsif o.status in ('pendente', 'recusado') then
    if o.status = p_status then return 'sem_mudanca'; end if;
    v_result := 'anotado';
    update public.lks_model_orders set status = case p_status when 'pendente' then 'pendente' when 'expirado' then 'expirado' else 'recusado' end, payment_method = left(p_method, 40) where id = o.id;
  else return 'sem_mudanca';
  end if;
  -- o mesmo aviso repetido não enche a auditoria
  if not exists (select 1 from public.lks_audit a where a.action = 'modelo_' || p_status and a.result = v_result and a.detail->>'pagamento' = p_payment and a.at > now() - interval '30 days') then
    perform public.lks_log(null, 'sistema', null, 'modelo_' || p_status, v_result, jsonb_build_object('pedido', o.id, 'modelo', o.model, 'pagamento', p_payment, 'centavos', p_amount));
  end if;
  return v_result;
end $$;

-- Pedidos em aberto para conferir direto no provedor, caso um aviso tenha se perdido. Os vencidos saem da fila sozinhos.
create or replace function public.lks_models_to_check(p_owner uuid default null) returns setof uuid
language plpgsql security definer set search_path = '' as $$
begin
  update public.lks_model_orders set status = 'expirado' where status in ('pendente', 'recusado') and expires_at < now();
  return query update public.lks_model_orders set checked_at = now() where id in (
    select x.id from public.lks_model_orders x where x.preference_id is not null and (p_owner is null or x.owner_id = p_owner)
      and (x.status in ('pendente', 'recusado') or (x.status in ('cancelado', 'expirado') and x.updated_at > now() - interval '3 days'))
      and (x.checked_at is null or x.checked_at < now() - case when p_owner is null then interval '10 minutes' else interval '5 seconds' end)
    order by x.checked_at nulls first limit 20 for update skip locked) returning id;
end $$;

-- Para a equipe: vendas e pagamentos que precisam de decisão
create or replace function public.lks_admin_models() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'vendidos', (select count(*) from public.lks_model_orders where status = 'aprovado'),
    'recebido_centavos', (select coalesce(sum(amount_cents - refunded_cents), 0) from public.lks_model_orders where status = 'aprovado'),
    'pedidos', coalesce((select jsonb_agg(to_jsonb(x)) from (select o.id, o.model_name, o.amount_cents, o.status, o.payment_id, o.payment_method, o.paid_at, o.created_at, u.email from public.lks_model_orders o left join auth.users u on u.id = o.owner_id order by o.created_at desc limit 50) x), '[]'),
    'conferir', coalesce((select jsonb_agg(to_jsonb(x)) from (select a.at, a.result, a.detail->>'modelo' as modelo, a.detail->>'pagamento' as pagamento, (a.detail->>'centavos')::integer as centavos from public.lks_audit a
      where a.action = 'modelo_aprovado' and a.result in ('duplicado', 'valor_divergente', 'reembolso_parcial') and not exists (select 1 from public.lks_audit z where z.action in ('modelo_estornado', 'modelo_contestado') and z.detail->>'pagamento' = a.detail->>'pagamento') order by a.id desc limit 30) x), '[]'))
$$;

-- ---------- Permissões ----------
alter table public.lks_model_orders enable row level security;
drop policy if exists lks_model_orders_own on public.lks_model_orders;
create policy lks_model_orders_own on public.lks_model_orders for select to authenticated using ((select auth.uid()) = owner_id);
revoke all on public.lks_model_orders from public, anon, authenticated, service_role;
grant select (id, owner_id, model, model_name, amount_cents, status, paid_at, expires_at, created_at) on public.lks_model_orders to authenticated;
grant select on public.lks_model_orders to service_role;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'lks\_model%' or p.proname = 'lks_admin_models') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
