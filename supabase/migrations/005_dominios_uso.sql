-- LKS Digital Studio | Plataforma, parte 4: domínios próprios, consumo e consultas da equipe.
begin;

create table if not exists public.lks_domains (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.lks_projects(id) on delete cascade,
  owner_id uuid not null,
  site_key uuid not null,
  host text not null check (host = lower(host) and length(host) between 4 and 253),
  token text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  needs_registration boolean not null default false,
  status text not null default 'aguardando_dns' check (status in ('aguardando_dns', 'emitindo_certificado', 'ativo')),
  cf_id text,
  error_code text,
  fails integer not null default 0,
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  active_at timestamptz,
  next_check_at timestamptz not null default now() + interval '2 minutes',
  expires_at timestamptz not null default now() + interval '7 days',
  unique (project_id, host)
);
-- Pedir não reserva: só quem prova a posse pelo DNS fica com o domínio.
create unique index if not exists lks_domains_host_key on public.lks_domains (host) where status <> 'aguardando_dns';
create index if not exists lks_domains_check_idx on public.lks_domains (next_check_at);
create index if not exists lks_domains_owner_idx on public.lks_domains (owner_id);

create or replace function public.lks_touch_site(p_project uuid) returns bigint
language sql security definer set search_path = '' as $$
  update public.lks_sites set updated_at = clock_timestamp() where project_id = p_project returning rev
$$;

create or replace function public.lks_add_domain(p_owner uuid, p_project uuid, p_host text, p_register boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.lks_sites; d uuid;
begin
  select x.* into s from public.lks_sites x join public.lks_projects p on p.id = x.project_id where x.project_id = p_project and x.owner_id = p_owner and p.deleted_at is null for update of x;
  if s.project_id is null then raise exception 'not_found'; end if;
  if s.plan is distinct from 'dominio' or s.paid_until is null or s.paid_until <= now() then raise exception 'domain_plan_required'; end if;
  if s.status = 'suspenso' then raise exception 'suspended'; end if;
  if exists (select 1 from public.lks_domains where project_id = p_project and host = p_host) then raise exception 'already_done'; end if;
  if (select count(*) from public.lks_domains where project_id = p_project) >= 3 then raise exception 'too_many_domains'; end if;
  insert into public.lks_domains (project_id, owner_id, site_key, host, needs_registration, expires_at)
    values (p_project, p_owner, s.storage_key, p_host, p_register, now() + case when p_register then interval '30 days' else interval '7 days' end) returning id into d;
  perform public.lks_log(p_owner, 'cliente', p_project, 'dominio_pedido', 'ok', jsonb_build_object('dominio', p_host, 'registrar', p_register));
  return d;
end $$;

-- Posse provada pelo DNS. Devolve o id de quem já está com o domínio, se for outro.
create or replace function public.lks_domain_verified(p_domain uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.lks_domains; other uuid;
begin
  select * into d from public.lks_domains where id = p_domain for update;
  if d.id is null then raise exception 'not_found'; end if;
  if d.status <> 'aguardando_dns' then return null; end if;
  select id into other from public.lks_domains where host = d.host and status <> 'aguardando_dns';
  if other is not null then return other; end if;
  update public.lks_domains set status = 'emitindo_certificado', verified_at = now(), error_code = null, fails = 0, needs_registration = false where id = d.id;
  perform public.lks_touch_site(d.project_id);
  perform public.lks_log(null, 'sistema', d.project_id, 'dominio_verificado', 'ok', jsonb_build_object('dominio', d.host));
  return null;
exception when unique_violation then
  return (select id from public.lks_domains where host = d.host and status <> 'aguardando_dns');
end $$;
create or replace function public.lks_domain_note(p_domain uuid, p_status text, p_error text, p_cf text, p_wait_seconds integer) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.lks_domains;
begin
  update public.lks_domains set status = coalesce(p_status, status), error_code = p_error, cf_id = coalesce(p_cf, cf_id), fails = case when p_error is null then 0 else fails + 1 end,
    active_at = case when p_status = 'ativo' then coalesce(active_at, now()) else active_at end, next_check_at = now() + make_interval(secs => p_wait_seconds) where id = p_domain returning * into d;
  if p_status = 'ativo' and d.active_at = now() then perform public.lks_log(null, 'sistema', d.project_id, 'dominio_ativo', 'ok', jsonb_build_object('dominio', d.host)); end if;
end $$;

create or replace function public.lks_remove_domain(p_domain uuid, p_project uuid, p_actor uuid, p_kind text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.lks_domains;
begin
  select * into d from public.lks_domains where id = p_domain and (p_kind in ('equipe', 'sistema') or (owner_id = p_actor and project_id = p_project)) for update;
  if d.id is null then raise exception 'not_found'; end if;
  delete from public.lks_domains where id = d.id;
  perform public.lks_log(p_actor, p_kind, d.project_id, 'dominio_removido', 'ok', jsonb_build_object('dominio', d.host, 'motivo', p_reason));
end $$;
-- Qualquer remoção, inclusive a do projeto, desliga o endereço e o certificado.
create or replace function public.lks_domain_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status <> 'aguardando_dns' then
    insert into public.lks_cleanup (kind, ref) values
      ('host', jsonb_build_object('site', old.site_key, 'host', old.host, 'rev', coalesce(public.lks_touch_site(old.project_id), 9007199254740991))),
      ('dominio', jsonb_build_object('host', old.host, 'cf_id', old.cf_id));
  end if;
  return null;
end $$;
drop trigger if exists lks_domain_gone on public.lks_domains;
create trigger lks_domain_gone after delete on public.lks_domains for each row execute function public.lks_domain_gone();

create or replace function public.lks_domains_due() returns setof public.lks_domains
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  for x in select id from public.lks_domains where status = 'aguardando_dns' and expires_at < now() limit 50 loop
    perform public.lks_remove_domain(x, null, null, 'sistema', 'expirou sem verificação');
  end loop;
  return query update public.lks_domains set next_check_at = now() + interval '10 minutes' where id in
    (select id from public.lks_domains where next_check_at <= now() order by next_check_at limit 10 for update skip locked) returning *;
end $$;

-- Os domínios só abrem enquanto o plano com domínio estiver valendo ou em tolerância.
create or replace function public.lks_target(p_project uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('site', s.storage_key, 'rev', s.rev, 'release', s.live_release, 'slug', s.slug, 'state', x.state,
    'domains', coalesce((select jsonb_agg(d.host order by d.host) from public.lks_domains d where d.project_id = s.project_id and d.status <> 'aguardando_dns'), '[]'::jsonb),
    'domains_plan', s.plan = 'dominio',
    'domains_state', case when s.plan = 'dominio' then x.state else 'off' end)
  from public.lks_sites s join public.lks_projects p on p.id = s.project_id,
  lateral (select case when p.deleted_at is not null then 'off' when s.status = 'suspenso' then case when s.live_release is null then 'off' else 'suspended' end
      when s.live_release is null then 'off' else 'live' end as state) x
  where s.project_id = p_project
$$;

-- ---------- Consumo ----------
create table if not exists public.lks_usage_daily (
  day date not null, site_key uuid not null, project_id uuid, requests bigint not null, bytes bigint not null, primary key (day, site_key)
);
create index if not exists lks_usage_project_idx on public.lks_usage_daily (project_id, day);
create table if not exists public.lks_ai_daily (
  day date not null, label text not null, calls integer not null default 0, input_tokens bigint not null default 0, output_tokens bigint not null default 0, usd numeric(12, 6) not null default 0, primary key (day, label)
);
create or replace function public.lks_put_usage(p_day date, p_sites jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.lks_usage_daily (day, site_key, project_id, requests, bytes)
  select p_day, k::uuid, s.project_id, (v->>'requests')::bigint, (v->>'bytes')::bigint from jsonb_each(p_sites) e(k, v) left join public.lks_sites s on s.storage_key = k::uuid
  on conflict (day, site_key) do update set requests = greatest(excluded.requests, public.lks_usage_daily.requests), bytes = greatest(excluded.bytes, public.lks_usage_daily.bytes)
$$;
create or replace function public.lks_put_ai(p_label text, p_input integer, p_output integer, p_usd numeric) returns void
language sql security definer set search_path = '' as $$
  insert into public.lks_ai_daily as a (day, label, calls, input_tokens, output_tokens, usd) values ((now() at time zone 'America/Sao_Paulo')::date, left(p_label, 40), 1, p_input, p_output, p_usd)
  on conflict (day, label) do update set calls = a.calls + 1, input_tokens = a.input_tokens + excluded.input_tokens, output_tokens = a.output_tokens + excluded.output_tokens, usd = a.usd + excluded.usd
$$;
-- Números do mês, todos medidos. Preços e estimativas ficam no servidor (api/_lib/custos.js).
create or replace function public.lks_month(p_month date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'acessos', (select coalesce(sum(requests), 0) from public.lks_usage_daily where day >= p_month and day < p_month + interval '1 month'),
    'bytes', (select coalesce(sum(bytes), 0) from public.lks_usage_daily where day >= p_month and day < p_month + interval '1 month'),
    'publicacoes', (select count(*) from public.lks_deployments where created_at >= p_month and created_at < p_month + interval '1 month'),
    'falhas', (select count(*) from public.lks_deployments where status = 'falhou' and created_at >= p_month and created_at < p_month + interval '1 month'),
    'arquivos_enviados', (select coalesce(sum(files), 0) from public.lks_deployments where created_at >= p_month and created_at < p_month + interval '1 month'),
    'recebido_centavos', (select coalesce(sum(amount_cents - refunded_cents), 0) from public.lks_orders where paid_at >= p_month and paid_at < p_month + interval '1 month' and status = 'aprovado'),
    'por_meio', (select coalesce(jsonb_object_agg(m, c), '{}') from (select coalesce(payment_method, 'outro') m, sum(amount_cents - refunded_cents) c from public.lks_orders where paid_at >= p_month and paid_at < p_month + interval '1 month' and status = 'aprovado' group by 1) x),
    'ia', (select jsonb_build_object('chamadas', coalesce(sum(calls), 0), 'entrada', coalesce(sum(input_tokens), 0), 'saida', coalesce(sum(output_tokens), 0), 'usd', coalesce(sum(usd), 0)) from public.lks_ai_daily where day >= p_month and day < p_month + interval '1 month'),
    'fotos_bytes', (select coalesce(sum(bytes), 0) from public.lks_assets),
    'publicados_bytes', (select coalesce(sum(b), 0) from (select sum(bytes) b from (select project_id, bytes, row_number() over (partition by project_id order by created_at desc) n from public.lks_deployments where status = 'publicada') x where n <= 5 group by project_id) y),
    'banco_bytes', pg_database_size(current_database()),
    'projetos', (select count(*) from public.lks_projects where deleted_at is null),
    'no_ar', (select count(*) from public.lks_sites where live_release is not null and status <> 'suspenso'),
    'suspensos', (select count(*) from public.lks_sites where status = 'suspenso'),
    'clientes', (select count(distinct user_id) from public.lks_projects where deleted_at is null),
    'dominios', (select count(*) from public.lks_domains where status <> 'aguardando_dns'))
$$;

-- ---------- Consultas da equipe (só o servidor chama, depois de conferir lks_admins) ----------
create or replace function public.lks_admin_projects(p_search text, p_filter text, p_offset integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  with base as (
    select p.id, p.title, p.business_name, p.current_version, p.created_at, p.updated_at, p.deleted_at, u.email, s.status, s.slug, s.plan, s.paid_until, s.live_version, s.suspended_reason,
      (select string_agg(d.host, ', ') from public.lks_domains d where d.project_id = p.id) as domains
    from public.lks_projects p join public.lks_sites s on s.project_id = p.id left join auth.users u on u.id = p.user_id
    where case p_filter when 'excluidos' then p.deleted_at is not null when 'no_ar' then p.deleted_at is null and s.live_version is not null and s.status <> 'suspenso' when 'fora' then p.deleted_at is null and s.live_version is null
        when 'falha' then p.deleted_at is null and s.status = 'falha' when 'suspensos' then p.deleted_at is null and s.status = 'suspenso' when 'pagamento' then p.deleted_at is null and s.status = 'aguardando_pagamento'
        when 'vencidos' then p.deleted_at is null and s.paid_until < now() when 'registrar' then exists (select 1 from public.lks_domains d where d.project_id = p.id and d.needs_registration) else p.deleted_at is null end)
  , found as (select * from base where p_search = '' or position(lower(p_search) in lower(concat_ws(' ', title, business_name, email, slug, domains, id))) > 0)
  select jsonb_build_object('total', (select count(*) from found), 'projetos', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from found order by updated_at desc limit 25 offset greatest(p_offset, 0)) x), '[]'))
$$;
create or replace function public.lks_admin_clients(p_search text, p_offset integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  with found as (select u.id, u.email, u.created_at, u.last_sign_in_at,
      (select count(*) from public.lks_projects p where p.user_id = u.id and p.deleted_at is null) as projetos,
      (select count(*) from public.lks_sites s where s.owner_id = u.id and s.live_version is not null and s.status <> 'suspenso') as no_ar,
      (select coalesce(sum(o.amount_cents - o.refunded_cents), 0) from public.lks_orders o where o.owner_id = u.id and o.status = 'aprovado') as pago_centavos
    from auth.users u where p_search = '' or position(lower(p_search) in lower(u.email)) > 0)
  select jsonb_build_object('total', (select count(*) from found), 'clientes', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from found order by created_at desc limit 25 offset greatest(p_offset, 0)) x), '[]'))
$$;
create or replace function public.lks_admin_project(p_project uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('projeto', to_jsonb(p) - 'project_data', 'email', (select email from auth.users where id = p.user_id), 'site', to_jsonb(s) - 'storage_key',
    'publicacoes', coalesce((select jsonb_agg(to_jsonb(d) - 'lease') from (select * from public.lks_deployments where project_id = p.id order by created_at desc limit 20) d), '[]'),
    'dominios', coalesce((select jsonb_agg(to_jsonb(d) - 'token' - 'site_key') from public.lks_domains d where d.project_id = p.id), '[]'),
    'consumo', (select jsonb_build_object('acessos', coalesce(sum(requests), 0), 'bytes', coalesce(sum(bytes), 0)) from public.lks_usage_daily where project_id = p.id and day > current_date - 30),
    'fotos_bytes', (select coalesce(sum(bytes), 0) from public.lks_assets where project_id = p.id))
  from public.lks_projects p join public.lks_sites s on s.project_id = p.id where p.id = p_project
$$;
create or replace function public.lks_heavy_sites(p_requests bigint, p_bytes bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (select u.project_id as id, p.title, sum(u.requests) as acessos, sum(u.bytes) as bytes from public.lks_usage_daily u join public.lks_projects p on p.id = u.project_id
    where u.day >= date_trunc('month', now())::date group by 1, 2 having sum(u.requests) > p_requests or sum(u.bytes) > p_bytes order by 4 desc limit 50) x
$$;

alter table public.lks_domains enable row level security;
alter table public.lks_usage_daily enable row level security;
alter table public.lks_ai_daily enable row level security;
drop policy if exists lks_domains_own on public.lks_domains;
create policy lks_domains_own on public.lks_domains for select to authenticated using ((select auth.uid()) = owner_id);
revoke all on public.lks_domains, public.lks_usage_daily, public.lks_ai_daily from anon, authenticated;
grant select (id, project_id, owner_id, host, token, needs_registration, status, error_code, created_at, verified_at, active_at, expires_at) on public.lks_domains to authenticated;
grant select on public.lks_domains, public.lks_usage_daily, public.lks_ai_daily to service_role;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('lks_touch_site', 'lks_add_domain', 'lks_domain_verified', 'lks_domain_note', 'lks_remove_domain',
    'lks_domain_gone', 'lks_domains_due', 'lks_target', 'lks_put_usage', 'lks_put_ai', 'lks_month', 'lks_admin_projects', 'lks_admin_clients', 'lks_admin_project', 'lks_heavy_sites') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
