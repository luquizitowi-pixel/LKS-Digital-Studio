-- LKS Digital Studio | Plataforma, parte 2: fila de publicações, endereço, suspensão e recuperação.
begin;

alter table public.lks_sites add column if not exists synced_rev bigint not null default 0;

-- Só mudanças de verdade aumentam rev; anotar que a hospedagem já recebeu a ordem não conta.
create or replace function public.lks_sites_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not public.lks_can_move(old.status, new.status) then
    raise exception 'invalid_transition' using detail = old.status || ' -> ' || new.status;
  end if;
  if (to_jsonb(new) - 'synced_rev') is distinct from (to_jsonb(old) - 'synced_rev') then
    new.rev := old.rev + 1;
    new.updated_at := now();
  end if;
  return new;
end $$;

create table if not exists public.lks_deployments (
  id uuid primary key default gen_random_uuid(),
  release_id uuid not null unique default gen_random_uuid(),
  project_id uuid not null references public.lks_projects(id) on delete cascade,
  owner_id uuid not null,
  version_number integer not null,
  kind text not null default 'publicacao' check (kind in ('publicacao', 'atualizacao', 'recuperacao')),
  status text not null default 'na_fila' check (status in ('na_fila', 'preparando', 'publicando', 'verificando', 'publicada', 'falhou', 'cancelada')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  lease uuid,
  lease_until timestamptz,
  error_code text,
  files integer,
  bytes bigint,
  url text,
  requested_by uuid,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
-- Uma publicação por vez em cada site
create unique index if not exists lks_deployments_active_key on public.lks_deployments (project_id) where status in ('na_fila', 'preparando', 'publicando', 'verificando');
create index if not exists lks_deployments_project_idx on public.lks_deployments (project_id, created_at desc);
create index if not exists lks_deployments_owner_idx on public.lks_deployments (owner_id, created_at desc);
create index if not exists lks_deployments_status_idx on public.lks_deployments (status, created_at desc);

-- ---------- Endereço no domínio da LKS ----------
create or replace function public.lks_slug_state(p_owner uuid, p_project uuid, p_slug text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_slug is null or p_slug !~ '^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$' or p_slug like '%--%' then 'invalid'
    when p_slug = any (array['www', 'www2', 'api', 'app', 'admin', 'administrador', 'painel', 'conta', 'contas', 'login', 'entrar', 'senha', 'suporte', 'ajuda', 'atendimento',
      'equipe', 'lks', 'lks-digital', 'lksdigital', 'lks-digital-studio', 'studio', 'estudio', 'hospedagem', 'dominio', 'dominios', 'sites', 'site', 'blog', 'loja', 'status', 'mail', 'email', 'webmail', 'smtp', 'imap', 'pop',
      'ftp', 'ssh', 'vpn', 'dns', 'ns1', 'ns2', 'mx', 'cdn', 'static', 'assets', 'img', 'teste', 'test', 'dev', 'staging', 'homologacao', 'producao', 'localhost', 'pix', 'pagamento', 'pagamentos',
      'pagar', 'banco', 'bancos', 'itau', 'bradesco', 'santander', 'nubank', 'caixa', 'banco-do-brasil', 'inter', 'mercadopago', 'mercado-pago', 'paypal', 'gov', 'receita', 'receita-federal', 'inss',
      'google', 'facebook', 'instagram', 'whatsapp', 'apple', 'microsoft', 'correios', 'autodiscover', 'autoconfig']) then 'reserved'
    when exists (select 1 from public.lks_sites where slug = p_slug and project_id is distinct from p_project) then 'taken'
    when exists (select 1 from public.lks_slug_hold where slug = p_slug and until > now() and owner_id is distinct from p_owner) then 'taken'
    else 'free' end
$$;
create or replace function public.lks_set_slug(p_owner uuid, p_project uuid, p_slug text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.lks_sites; state text;
begin
  select x.* into s from public.lks_sites x join public.lks_projects p on p.id = x.project_id
    where x.project_id = p_project and x.owner_id = p_owner and p.deleted_at is null for update of x;
  if s.project_id is null then raise exception 'not_found'; end if;
  if s.slug = p_slug then return; end if;
  if exists (select 1 from public.lks_deployments where project_id = p_project and status in ('na_fila', 'preparando', 'publicando', 'verificando')) then raise exception 'already_publishing'; end if;
  state := public.lks_slug_state(p_owner, p_project, p_slug);
  if state <> 'free' then raise exception 'slug_invalid' using detail = state; end if;
  update public.lks_sites set slug = p_slug where project_id = p_project;
  if s.slug is not null then
    insert into public.lks_cleanup (kind, ref) values ('host', jsonb_build_object('site', s.storage_key, 'slug', s.slug, 'rev', s.rev + 1));
    -- só endereço que já esteve no ar precisa ficar guardado
    if exists (select 1 from public.lks_deployments where project_id = p_project and status = 'publicada') then
      insert into public.lks_slug_hold (slug, owner_id, until) values (s.slug, p_owner, now() + interval '90 days')
        on conflict (slug) do update set owner_id = excluded.owner_id, until = excluded.until;
    end if;
  end if;
  delete from public.lks_slug_hold where slug = p_slug;
  perform public.lks_log(p_owner, 'cliente', p_project, 'endereco', 'ok', jsonb_build_object('de', s.slug, 'para', p_slug));
exception when unique_violation then raise exception 'slug_invalid' using detail = 'taken';
end $$;

-- ---------- Fila ----------
create or replace function public.lks_enqueue(p_project uuid, p_actor uuid, p_kind text, p_version integer default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.lks_sites; p public.lks_projects; v integer; d uuid;
begin
  -- a equipe pode agir em qualquer site; o cliente, só nos dele
  select x.* into s from public.lks_sites x where x.project_id = p_project and (p_kind in ('equipe', 'sistema') or x.owner_id = p_actor) for update;
  select * into p from public.lks_projects where id = p_project and deleted_at is null;
  if s.project_id is null or p.id is null then raise exception 'not_found'; end if;
  if s.status = 'suspenso' then raise exception 'suspended'; end if;
  if s.paid_until is null or s.paid_until <= now() then raise exception 'payment_required'; end if;
  if s.slug is null then raise exception 'slug_missing'; end if;
  v := coalesce(p_version, p.current_version);
  if not exists (select 1 from public.lks_project_versions where project_id = p_project and version_number = v) then raise exception 'version_not_found'; end if;
  if p_kind = 'cliente' and ((select count(*) from public.lks_deployments where project_id = p_project and created_at > now() - interval '1 day') >= 20
    or (select count(*) from public.lks_deployments where owner_id = s.owner_id and created_at > now() - interval '1 day') >= 40) then raise exception 'too_many_publications'; end if;
  begin
    insert into public.lks_deployments (project_id, owner_id, version_number, kind, requested_by)
      values (p_project, s.owner_id, v, case when s.live_version is null then 'publicacao' when v < s.live_version then 'recuperacao' else 'atualizacao' end, p_actor) returning id into d;
  exception when unique_violation then raise exception 'already_publishing';
  end;
  update public.lks_sites set status = 'aguardando_processamento' where project_id = p_project;
  perform public.lks_log(p_actor, p_kind, p_project, 'publicacao_pedida', 'ok', jsonb_build_object('publicacao', d, 'versao', v));
  return d;
end $$;

-- Entrega o próximo trabalho a um único processo. Trabalho parado há mais de 2 minutos volta para a fila sozinho.
create or replace function public.lks_claim(p_project uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d public.lks_deployments; s public.lks_sites; data jsonb;
begin
  loop
    select * into d from public.lks_deployments
      where (p_project is null or project_id = p_project)
        and ((status = 'na_fila' and next_attempt_at <= now()) or (status in ('preparando', 'publicando', 'verificando') and lease_until < now()))
      order by next_attempt_at limit 1 for update skip locked;
    if d.id is null then return null; end if;
    select * into s from public.lks_sites where project_id = d.project_id for update;
    if d.attempts >= 5 then
      update public.lks_deployments set status = 'falhou', error_code = coalesce(error_code, 'interrompida'), lease = null, finished_at = now() where id = d.id;
      update public.lks_sites set status = 'falha' where project_id = d.project_id;
      perform public.lks_log(null, 'sistema', d.project_id, 'publicacao', 'falhou', jsonb_build_object('publicacao', d.id, 'motivo', coalesce(d.error_code, 'interrompida')));
      continue;
    end if;
    if s.status <> 'aguardando_processamento' then update public.lks_sites set status = 'aguardando_processamento' where project_id = d.project_id; end if;
    update public.lks_sites set status = 'preparando' where project_id = d.project_id returning * into s;
    update public.lks_deployments set status = 'preparando', attempts = attempts + 1, lease = gen_random_uuid(), lease_until = now() + interval '2 minutes'
      where id = d.id returning * into d;
    select project_data into data from public.lks_project_versions where project_id = d.project_id and version_number = d.version_number;
    return jsonb_build_object('id', d.id, 'lease', d.lease, 'release', d.release_id, 'project_id', d.project_id, 'site', s.storage_key, 'slug', s.slug, 'data', data, 'attempts', d.attempts);
  end loop;
end $$;

-- Avança uma etapa. Devolve null se a publicação foi cancelada, suspensa ou passada para outro processo.
create or replace function public.lks_step(p_deployment uuid, p_lease uuid, p_status text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare d public.lks_deployments; r bigint;
begin
  update public.lks_deployments set status = p_status, lease_until = now() + interval '2 minutes'
    where id = p_deployment and lease = p_lease and status in ('preparando', 'publicando') returning * into d;
  if d.id is null then return null; end if;
  update public.lks_sites set status = p_status where project_id = d.project_id returning rev into r;
  return r;
end $$;

create or replace function public.lks_finish(p_deployment uuid, p_lease uuid, p_files integer, p_bytes bigint, p_url text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare d public.lks_deployments;
begin
  update public.lks_deployments set status = 'publicada', files = p_files, bytes = p_bytes, url = p_url, error_code = null, lease = null, finished_at = now()
    where id = p_deployment and lease = p_lease and status = 'verificando' returning * into d;
  if d.id is null then return false; end if;
  update public.lks_sites set status = 'publicado', live_deployment_id = d.id, live_release = d.release_id, live_version = d.version_number where project_id = d.project_id;
  perform public.lks_log(null, 'sistema', d.project_id, 'publicacao', 'publicada', jsonb_build_object('publicacao', d.id, 'versao', d.version_number, 'endereco', p_url));
  return true;
end $$;

-- Falha passageira volta para a fila com espera crescente; falha do conteúdo termina na hora. O site no ar não é tocado.
create or replace function public.lks_fail(p_deployment uuid, p_lease uuid, p_code text, p_final boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare d public.lks_deployments; again boolean;
begin
  select * into d from public.lks_deployments where id = p_deployment and lease = p_lease and status in ('preparando', 'publicando', 'verificando') for update;
  if d.id is null then return null; end if;
  again := not p_final and d.attempts < 5;
  update public.lks_deployments set status = case when again then 'na_fila' else 'falhou' end, error_code = left(p_code, 60), lease = null, lease_until = null,
    next_attempt_at = now() + make_interval(secs => 15 * (2 ^ d.attempts)::integer), finished_at = case when again then null else now() end where id = d.id;
  update public.lks_sites set status = case when again then 'aguardando_processamento' else 'falha' end where project_id = d.project_id;
  perform public.lks_log(null, 'sistema', d.project_id, 'publicacao', case when again then 'nova_tentativa' else 'falhou' end, jsonb_build_object('publicacao', d.id, 'motivo', left(p_code, 60), 'tentativa', d.attempts));
  return case when again then 'na_fila' else 'falhou' end;
end $$;

create or replace function public.lks_cancel(p_project uuid, p_owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.lks_sites; d uuid;
begin
  select * into s from public.lks_sites where project_id = p_project and owner_id = p_owner for update;
  if s.project_id is null then raise exception 'not_found'; end if;
  update public.lks_deployments set status = 'cancelada', lease = null, finished_at = now() where project_id = p_project and status in ('na_fila', 'preparando') returning id into d;
  if d is null then raise exception 'cannot_cancel'; end if;
  update public.lks_sites set status = case when live_release is null then 'pago' else 'publicado' end where project_id = p_project;
  perform public.lks_log(p_owner, 'cliente', p_project, 'publicacao', 'cancelada', jsonb_build_object('publicacao', d));
end $$;

-- ---------- Tirar do ar, suspender e reativar ----------
-- Despublicar: o dono ou a equipe tira o site do ar; o plano e o endereço continuam dele.
-- Suspender: só a equipe ou o sistema; o dono não consegue publicar até ser reativado. Nada é apagado.
create or replace function public.lks_take_down(p_project uuid, p_actor uuid, p_kind text, p_action text, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.lks_sites;
begin
  select * into s from public.lks_sites where project_id = p_project and (p_kind in ('equipe', 'sistema') or owner_id = p_actor) for update;
  if s.project_id is null then raise exception 'not_found'; end if;
  if p_action = 'suspender' then
    if p_kind = 'cliente' then raise exception 'forbidden'; end if;
    if s.status = 'suspenso' then raise exception 'already_done'; end if;
    update public.lks_sites set status = 'suspenso', suspended_reason = left(coalesce(p_reason, 'equipe'), 200) where project_id = p_project;
  elsif p_action = 'despublicar' then
    if s.status = 'suspenso' and p_kind = 'cliente' then raise exception 'suspended'; end if;
    if s.live_release is null and s.status not in ('falha', 'suspenso') then raise exception 'already_done'; end if;
    update public.lks_sites set status = 'despublicado', live_deployment_id = null, live_release = null, live_version = null, suspended_reason = null where project_id = p_project;
  else raise exception 'invalid_request';
  end if;
  update public.lks_deployments set status = 'cancelada', lease = null, finished_at = now() where project_id = p_project and status in ('na_fila', 'preparando', 'publicando', 'verificando');
  perform public.lks_log(p_actor, p_kind, p_project, p_action, 'ok', jsonb_build_object('motivo', p_reason, 'antes', s.status));
end $$;

create or replace function public.lks_reactivate(p_project uuid, p_actor uuid, p_kind text) returns text
language plpgsql security definer set search_path = '' as $$
declare s public.lks_sites; new_status text;
begin
  select * into s from public.lks_sites where project_id = p_project for update;
  if s.project_id is null then raise exception 'not_found'; end if;
  if s.status <> 'suspenso' then raise exception 'already_done'; end if;
  new_status := case when s.live_release is not null then 'publicado' when s.paid_until > now() then 'pago' else 'nao_publicado' end;
  update public.lks_sites set status = new_status, suspended_reason = null where project_id = p_project;
  perform public.lks_log(p_actor, p_kind, p_project, 'reativar', 'ok', jsonb_build_object('depois', new_status, 'motivo_anterior', s.suspended_reason));
  return new_status;
end $$;

-- Excluir também cancela a publicação em andamento.
create or replace function public.lks_delete_project(p_project uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lks_my_project(p_project);
  update public.lks_projects set deleted_at = now() where id = p_project;
  update public.lks_deployments set status = 'cancelada', lease = null, finished_at = now() where project_id = p_project and status in ('na_fila', 'preparando', 'publicando', 'verificando');
  -- suspenso continua suspenso: excluir e recuperar não serve para escapar da suspensão
  update public.lks_sites set status = case when status in ('nao_publicado', 'aguardando_pagamento', 'pago', 'suspenso') then status else 'despublicado' end,
    live_deployment_id = null, live_release = null, live_version = null where project_id = p_project;
  perform public.lks_log(auth.uid(), 'cliente', p_project, 'projeto_excluido');
end $$;

-- O que a hospedagem deve estar mostrando agora. É a única fonte para gravar os endereços.
create or replace function public.lks_target(p_project uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('site', s.storage_key, 'rev', s.rev, 'release', s.live_release, 'slug', s.slug, 'domains', '[]'::jsonb,
    'state', case when p.deleted_at is not null then 'off' when s.status = 'suspenso' then case when s.live_release is null then 'off' else 'suspended' end
      when s.live_release is null then 'off' else 'live' end)
  from public.lks_sites s join public.lks_projects p on p.id = s.project_id where s.project_id = p_project
$$;
create or replace function public.lks_synced(p_project uuid, p_rev bigint) returns void
language sql security definer set search_path = '' as $$
  update public.lks_sites set synced_rev = greatest(synced_rev, p_rev) where project_id = p_project
$$;
create or replace function public.lks_unsynced() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select project_id from public.lks_sites where synced_rev < rev and slug is not null and status not in ('aguardando_processamento', 'preparando', 'publicando', 'verificando')
    and updated_at < now() - interval '20 seconds' order by updated_at limit 20
$$;

-- ---------- Limpeza ----------
create or replace function public.lks_cleanup_next() returns setof public.lks_cleanup
language sql security definer set search_path = '' as $$
  update public.lks_cleanup set attempts = attempts + 1, not_before = now() + make_interval(mins => least(5 * (attempts + 1), 720))
  where id in (select id from public.lks_cleanup where not_before <= now() order by id limit 20 for update skip locked) returning *
$$;
-- Projeto excluído há mais de 30 dias some de vez; os pedidos e a auditoria ficam.
create or replace function public.lks_housekeeping() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare gone integer;
begin
  with x as (delete from public.lks_projects where id in (select id from public.lks_projects where deleted_at < now() - interval '30 days' limit 50) returning 1) select count(*) into gone from x;
  delete from public.lks_rate where started_at < now() - interval '2 days';
  delete from public.lks_slug_hold where until < now();
  return jsonb_build_object('projetos', gone);
end $$;
-- Fotos que nenhuma versão guardada usa há 30 dias
create or replace function public.lks_unused_assets() returns table (project_id uuid, name text, site uuid)
language sql security definer set search_path = '' as $$
  delete from public.lks_assets a using public.lks_sites s
  where s.project_id = a.project_id and (a.project_id, a.name) in (select b.project_id, b.name from public.lks_assets b where b.created_at < now() - interval '30 days'
    and not exists (select 1 from public.lks_project_versions v where v.project_id = b.project_id and position(b.name in v.project_data::text) > 0) limit 50)
  returning a.project_id, a.name, s.storage_key
$$;

alter table public.lks_deployments enable row level security;
drop policy if exists lks_deployments_own on public.lks_deployments;
create policy lks_deployments_own on public.lks_deployments for select to authenticated using ((select auth.uid()) = owner_id);
revoke all on public.lks_deployments from anon, authenticated;
grant select (id, project_id, version_number, kind, status, attempts, error_code, files, bytes, url, created_at, finished_at) on public.lks_deployments to authenticated;
grant select, insert, update, delete on public.lks_deployments to service_role;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('lks_slug_state', 'lks_set_slug', 'lks_enqueue', 'lks_claim', 'lks_step', 'lks_finish',
    'lks_fail', 'lks_cancel', 'lks_take_down', 'lks_reactivate', 'lks_target', 'lks_synced', 'lks_unsynced', 'lks_cleanup_next', 'lks_housekeeping', 'lks_unused_assets') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
