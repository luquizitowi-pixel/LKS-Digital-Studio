-- LKS Digital Studio | Plataforma, parte 1: projetos, versões, fotos, situação dos sites, equipe e auditoria.
-- Só acrescenta: não apaga tabelas nem linhas. As tabelas lks_projects e lks_project_versions já existem.
-- Regra geral: o cliente só LÊ as próprias linhas (RLS). Toda gravação passa por uma função que confere dono e limites.
begin;

-- ---------- Projetos e versões que já existiam ----------
alter table public.lks_projects
  alter column theme set default 'light',
  add column if not exists business_name text not null default '',
  add column if not exists current_version integer not null default 0,
  add column if not exists deleted_at timestamptz;
alter table public.lks_project_versions
  add column if not exists label text not null default '';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'lks_projects_limits') then
    alter table public.lks_projects add constraint lks_projects_limits check (
      char_length(title) between 1 and 100 and char_length(business_name) <= 100 and octet_length(project_data::text) <= 300000);
  end if;
end $$;
create index if not exists lks_projects_owner_updated_idx on public.lks_projects (user_id, updated_at desc);
create index if not exists lks_project_versions_user_idx on public.lks_project_versions (user_id);

-- ---------- Situação de cada site ----------
create table if not exists public.lks_sites (
  project_id uuid primary key references public.lks_projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  storage_key uuid not null unique default gen_random_uuid(),
  status text not null default 'nao_publicado' check (status in ('nao_publicado', 'aguardando_pagamento', 'pago', 'aguardando_processamento',
    'preparando', 'publicando', 'verificando', 'publicado', 'falha', 'suspenso', 'despublicado')),
  slug text check (slug ~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$'),
  plan text check (plan in ('mensal', 'dominio')),
  setup_paid_at timestamptz,
  paid_until timestamptz,
  live_deployment_id uuid,
  live_release uuid,
  live_version integer,
  suspended_reason text,
  rev bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists lks_sites_slug_key on public.lks_sites (slug) where slug is not null;
create index if not exists lks_sites_owner_idx on public.lks_sites (owner_id);
create index if not exists lks_sites_status_idx on public.lks_sites (status);

-- Mudanças permitidas. Qualquer outra é recusada, venha de onde vier.
create or replace function public.lks_can_move(p_from text, p_to text) returns boolean
language sql immutable set search_path = '' as $$
  select p_from = p_to or p_to = any (case p_from
    when 'nao_publicado' then array['aguardando_pagamento', 'pago', 'suspenso']
    when 'aguardando_pagamento' then array['pago', 'nao_publicado', 'suspenso']
    when 'pago' then array['aguardando_processamento', 'nao_publicado', 'suspenso']
    when 'aguardando_processamento' then array['preparando', 'falha', 'publicado', 'pago', 'despublicado', 'suspenso']
    when 'preparando' then array['publicando', 'aguardando_processamento', 'falha', 'publicado', 'pago', 'despublicado', 'suspenso']
    when 'publicando' then array['verificando', 'aguardando_processamento', 'falha', 'despublicado', 'suspenso']
    when 'verificando' then array['publicado', 'aguardando_processamento', 'falha', 'despublicado', 'suspenso']
    when 'publicado' then array['aguardando_processamento', 'suspenso', 'despublicado']
    when 'falha' then array['aguardando_processamento', 'suspenso', 'despublicado', 'nao_publicado']
    when 'suspenso' then array['publicado', 'pago', 'nao_publicado', 'despublicado', 'aguardando_pagamento']
    when 'despublicado' then array['aguardando_processamento', 'aguardando_pagamento', 'pago', 'suspenso']
    else array[]::text[] end)
$$;
create or replace function public.lks_sites_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not public.lks_can_move(old.status, new.status) then
    raise exception 'invalid_transition' using detail = old.status || ' -> ' || new.status;
  end if;
  new.rev := old.rev + 1; -- a hospedagem ignora ordens com número menor
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists lks_sites_guard on public.lks_sites;
create trigger lks_sites_guard before update on public.lks_sites for each row execute function public.lks_sites_guard();

-- ---------- Fotos dos projetos ----------
create table if not exists public.lks_assets (
  project_id uuid not null references public.lks_projects(id) on delete cascade,
  name text not null check (name ~ '^[0-9a-f]{64}\.(jpg|png|webp)$'),
  owner_id uuid not null references auth.users(id) on delete cascade,
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes integer not null check (bytes > 0 and bytes <= 3145728),
  created_at timestamptz not null default now(),
  primary key (project_id, name)
);
create index if not exists lks_assets_owner_idx on public.lks_assets (owner_id);

-- ---------- Equipe, auditoria, limites e limpeza (só o servidor acessa) ----------
create table if not exists public.lks_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.lks_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_kind text not null check (actor_kind in ('cliente', 'equipe', 'sistema')),
  project_id uuid,
  action text not null,
  result text not null default 'ok',
  detail jsonb not null default '{}'
);
create index if not exists lks_audit_project_idx on public.lks_audit (project_id, id desc);
create index if not exists lks_audit_at_idx on public.lks_audit (at desc);
create or replace function public.lks_audit_locked() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'audit_is_append_only'; end $$;
drop trigger if exists lks_audit_locked on public.lks_audit;
create trigger lks_audit_locked before update or delete on public.lks_audit for each row execute function public.lks_audit_locked();

create table if not exists public.lks_rate (
  key text primary key, started_at timestamptz not null default now(), hits integer not null default 1
);
-- O que falta apagar na hospedagem depois que a linha some do banco
create table if not exists public.lks_cleanup (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('site', 'host', 'dominio')),
  ref jsonb not null,
  attempts integer not null default 0,
  not_before timestamptz not null default now()
);
-- Endereço liberado fica 90 dias reservado para o antigo dono: ninguém se passa por ele.
create table if not exists public.lks_slug_hold (
  slug text primary key, owner_id uuid, until timestamptz not null
);

create or replace function public.lks_log(p_actor uuid, p_kind text, p_project uuid, p_action text, p_result text default 'ok', p_detail jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.lks_audit (actor_id, actor_kind, project_id, action, result, detail) values (p_actor, p_kind, p_project, p_action, p_result, coalesce(p_detail, '{}'))
$$;
-- Conta usos em uma janela. Devolve false quando passa do máximo. Vale para o site todo, não por servidor.
create or replace function public.lks_hit(p_key text, p_max integer, p_seconds integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  insert into public.lks_rate as r (key) values (left(p_key, 200))
  on conflict (key) do update set
    hits = case when r.started_at < now() - make_interval(secs => p_seconds) then 1 else r.hits + 1 end,
    started_at = case when r.started_at < now() - make_interval(secs => p_seconds) then now() else r.started_at end
  returning hits into n;
  return n <= p_max;
end $$;

-- ---------- Funções do cliente: quem chama é sempre auth.uid() ----------
create or replace function public.lks_my_project(p_project uuid, p_deleted boolean default false) returns public.lks_projects
language plpgsql security definer set search_path = '' as $$
declare p public.lks_projects;
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  select * into p from public.lks_projects where id = p_project and user_id = auth.uid() and (deleted_at is not null) = p_deleted for update;
  -- projeto de outra pessoa e projeto inexistente dão a mesma resposta
  if p.id is null then raise exception 'not_found'; end if;
  return p;
end $$;

create or replace function public.lks_save_project(p_project uuid, p_title text, p_business text, p_data jsonb, p_label text default '', p_base integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.lks_projects; me uuid := auth.uid(); n integer;
begin
  if me is null then raise exception 'login_required'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'invalid_project'; end if;
  if p_project is null then
    perform pg_advisory_xact_lock(hashtextextended('lks-projetos-' || me, 0));
    select count(*) into n from public.lks_projects where user_id = me and deleted_at is null;
    if n >= 20 then raise exception 'too_many_projects'; end if;
    insert into public.lks_projects (user_id, title, business_name, project_data, current_version)
      values (me, p_title, coalesce(p_business, ''), p_data, 1) returning * into p;
    insert into public.lks_sites (project_id, owner_id) values (p.id, me);
  else
    p := public.lks_my_project(p_project);
    -- salvo em outro aparelho nesse meio tempo: não sobrescreve sem avisar
    if p_base is not null and p_base <> p.current_version then raise exception 'conflict' using detail = p.current_version::text; end if;
    -- sem título, o nome dado ao projeto na lista continua o mesmo
    if p.project_data = p_data and p.title = coalesce(p_title, p.title) then
      return jsonb_build_object('id', p.id, 'version', p.current_version, 'saved', false);
    end if;
    update public.lks_projects set title = coalesce(p_title, p.title), business_name = coalesce(p_business, ''), project_data = p_data,
      current_version = p.current_version + 1, updated_at = now() where id = p.id returning * into p;
  end if;
  insert into public.lks_project_versions (project_id, user_id, version_number, project_data, label)
    values (p.id, me, p.current_version, p_data, left(coalesce(p_label, ''), 80));
  perform public.lks_prune_versions(p.id);
  return jsonb_build_object('id', p.id, 'version', p.current_version, 'saved', true);
end $$;

-- Guarda as 50 últimas versões e sempre a que está no ar.
create or replace function public.lks_prune_versions(p_project uuid) returns void
language sql security definer set search_path = '' as $$
  delete from public.lks_project_versions v using public.lks_projects p, public.lks_sites s
  where v.project_id = p_project and p.id = p_project and s.project_id = p_project
    and v.version_number <= p.current_version - 50 and v.version_number is distinct from s.live_version
$$;

create or replace function public.lks_rename_project(p_project uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lks_my_project(p_project);
  update public.lks_projects set title = p_name, updated_at = now() where id = p_project;
end $$;

-- Volta para uma versão antiga criando uma nova: nada do histórico se perde.
create or replace function public.lks_restore_version(p_project uuid, p_version integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.lks_projects := public.lks_my_project(p_project); d jsonb;
begin
  select project_data into d from public.lks_project_versions where project_id = p_project and version_number = p_version;
  if d is null then raise exception 'version_not_found'; end if;
  return public.lks_save_project(p_project, p.title, p.business_name, d, 'Recuperada da versão ' || p_version, p.current_version);
end $$;

create or replace function public.lks_delete_project(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lks_my_project(p_project);
  update public.lks_projects set deleted_at = now() where id = p_project;
  -- suspenso continua suspenso: excluir e recuperar não serve para escapar da suspensão
  update public.lks_sites set status = case when status in ('nao_publicado', 'aguardando_pagamento', 'pago', 'suspenso') then status else 'despublicado' end,
    live_deployment_id = null, live_release = null, live_version = null where project_id = p_project;
  perform public.lks_log(auth.uid(), 'cliente', p_project, 'projeto_excluido');
end $$;

create or replace function public.lks_recover_project(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lks_my_project(p_project, true);
  if (select count(*) from public.lks_projects where user_id = auth.uid() and deleted_at is null) >= 20 then raise exception 'too_many_projects'; end if;
  update public.lks_projects set deleted_at = null, updated_at = now() where id = p_project;
  perform public.lks_log(auth.uid(), 'cliente', p_project, 'projeto_recuperado');
end $$;

-- ---------- Funções do servidor ----------
-- Reserva o lugar da foto dentro dos limites: 60 fotos e 40 MB por projeto, 200 MB por conta.
create or replace function public.lks_add_asset(p_owner uuid, p_project uuid, p_name text, p_mime text, p_bytes integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k uuid; n bigint; b bigint; t bigint;
begin
  select s.storage_key into k from public.lks_projects p join public.lks_sites s on s.project_id = p.id
    where p.id = p_project and p.user_id = p_owner and p.deleted_at is null for update of p;
  if k is null then raise exception 'not_found'; end if;
  if exists (select 1 from public.lks_assets where project_id = p_project and name = p_name) then return k; end if;
  perform pg_advisory_xact_lock(hashtextextended('lks-fotos-' || p_owner, 0));
  select count(*) filter (where project_id = p_project), coalesce(sum(bytes) filter (where project_id = p_project), 0), coalesce(sum(bytes), 0)
    into n, b, t from public.lks_assets where owner_id = p_owner;
  if n >= 60 or b + p_bytes > 41943040 or t + p_bytes > 209715200 then raise exception 'storage_full'; end if;
  insert into public.lks_assets (project_id, name, owner_id, mime, bytes) values (p_project, p_name, p_owner, p_mime, p_bytes);
  return k;
end $$;

-- Antes de um projeto sumir de vez, anota o que apagar na hospedagem.
create or replace function public.lks_site_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.lks_cleanup (kind, ref) values ('site', jsonb_build_object('site', old.storage_key));
  if old.slug is not null then
    insert into public.lks_cleanup (kind, ref) values ('host', jsonb_build_object('site', old.storage_key, 'slug', old.slug, 'rev', old.rev + 1));
    insert into public.lks_slug_hold (slug, owner_id, until) values (old.slug, old.owner_id, now() + interval '90 days')
      on conflict (slug) do update set owner_id = excluded.owner_id, until = excluded.until;
  end if;
  return old;
end $$;
drop trigger if exists lks_site_gone on public.lks_sites;
create trigger lks_site_gone before delete on public.lks_sites for each row execute function public.lks_site_gone();

-- ---------- Quem pode o quê ----------
alter table public.lks_sites enable row level security;
alter table public.lks_assets enable row level security;
alter table public.lks_admins enable row level security;
alter table public.lks_audit enable row level security;
alter table public.lks_rate enable row level security;
alter table public.lks_cleanup enable row level security;
alter table public.lks_slug_hold enable row level security;

drop policy if exists lks_sites_own on public.lks_sites;
create policy lks_sites_own on public.lks_sites for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists lks_assets_own on public.lks_assets;
create policy lks_assets_own on public.lks_assets for select to authenticated using ((select auth.uid()) = owner_id);

revoke all on public.lks_projects, public.lks_project_versions, public.lks_sites, public.lks_assets,
  public.lks_admins, public.lks_audit, public.lks_rate, public.lks_cleanup, public.lks_slug_hold from anon, authenticated;
grant select on public.lks_projects, public.lks_project_versions, public.lks_assets to authenticated;
-- storage_key não é mostrado ao cliente
grant select (project_id, owner_id, status, slug, plan, setup_paid_at, paid_until, live_deployment_id, live_release, live_version, suspended_reason, created_at, updated_at)
  on public.lks_sites to authenticated;
grant select, insert, update, delete on public.lks_projects, public.lks_project_versions, public.lks_sites, public.lks_assets,
  public.lks_admins, public.lks_rate, public.lks_cleanup, public.lks_slug_hold to service_role;
grant select, insert on public.lks_audit to service_role;

revoke execute on function public.lks_can_move(text, text), public.lks_sites_guard(), public.lks_audit_locked(), public.lks_site_gone(),
  public.lks_log(uuid, text, uuid, text, text, jsonb), public.lks_hit(text, integer, integer), public.lks_my_project(uuid, boolean), public.lks_prune_versions(uuid),
  public.lks_save_project(uuid, text, text, jsonb, text, integer), public.lks_rename_project(uuid, text), public.lks_restore_version(uuid, integer),
  public.lks_delete_project(uuid), public.lks_recover_project(uuid), public.lks_add_asset(uuid, uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.lks_save_project(uuid, text, text, jsonb, text, integer), public.lks_rename_project(uuid, text),
  public.lks_restore_version(uuid, integer), public.lks_delete_project(uuid), public.lks_recover_project(uuid) to authenticated;
grant execute on function public.lks_can_move(text, text), public.lks_log(uuid, text, uuid, text, text, jsonb), public.lks_hit(text, integer, integer),
  public.lks_add_asset(uuid, uuid, text, text, integer) to service_role;

-- Avisos do Supabase sobre as funções antigas: ninguém precisa chamá-las pela API.
revoke execute on function public.handle_new_user(), public.set_profile_updated_at() from public, anon, authenticated;
alter function public.set_profile_updated_at() set search_path = '';

commit;
