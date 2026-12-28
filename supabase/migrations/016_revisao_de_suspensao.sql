-- LKS Digital Studio: o cliente avisa que corrigiu o site suspenso e a equipe confere antes de reativar.
-- Só acrescenta e pode rodar mais de uma vez. Precisa da 013. O pedido nunca reativa o site sozinho.
begin;
create table if not exists public.lks_reviews (
  id bigint generated always as identity primary key,
  project_id uuid not null references public.lks_projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  suspended_reason text,
  message text not null check (char_length(message) between 3 and 500),
  status text not null default 'aberto' check (status in ('aberto', 'aceito', 'recusado', 'encerrado')),
  answer text check (char_length(answer) <= 500),
  version_number integer, -- a versão que a equipe conferiu e aceitou
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid
);
create unique index if not exists lks_reviews_open_key on public.lks_reviews (project_id) where status = 'aberto';
create index if not exists lks_reviews_project_idx on public.lks_reviews (project_id, id desc);
create index if not exists lks_reviews_owner_idx on public.lks_reviews (owner_id);
create index if not exists lks_reviews_status_idx on public.lks_reviews (status, id desc);
alter table public.lks_reviews enable row level security;
drop policy if exists lks_reviews_own on public.lks_reviews;
create policy lks_reviews_own on public.lks_reviews for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists lks_reviews_etapas on public.lks_reviews;
create policy lks_reviews_etapas on public.lks_reviews as restrictive for all to authenticated using (public.lks_second_step((select auth.uid())));
revoke all on public.lks_reviews from public, anon, authenticated, service_role;
grant select (id, project_id, owner_id, message, status, answer, created_at, closed_at) on public.lks_reviews to authenticated;
grant select on public.lks_reviews to service_role;

-- Falta de pagamento não passa por aqui: pagar já reativa sozinho.
create or replace function public.lks_review_ask(p_owner uuid, p_project uuid, p_message text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare s public.lks_sites; r bigint;
begin
  select * into s from public.lks_sites where project_id = p_project and owner_id = p_owner for update;
  if s.project_id is null or not exists (select 1 from public.lks_projects where id = p_project and deleted_at is null) then raise exception 'not_found'; end if;
  if s.status <> 'suspenso' or s.suspended_reason is not distinct from 'pagamento' then raise exception 'review_not_needed'; end if;
  if char_length(trim(coalesce(p_message, ''))) < 3 then raise exception 'review_message'; end if;
  if exists (select 1 from public.lks_reviews where project_id = p_project and status = 'aberto') then raise exception 'review_open'; end if;
  if (select count(*) from public.lks_reviews where project_id = p_project and created_at > now() - interval '1 day') >= 3 then raise exception 'review_limit'; end if;
  insert into public.lks_reviews (project_id, owner_id, suspended_reason, message) values (p_project, p_owner, s.suspended_reason, left(trim(p_message), 500)) returning id into r;
  perform public.lks_log(p_owner, 'cliente', p_project, 'revisao_pedida', 'ok', jsonb_build_object('revisao', r));
  insert into public.lks_notices (key, kind, audience, project_id) values ('revisao_pedida:' || r, 'revisao_pedida', 'dono', p_project);
  return r;
end $$;

create or replace function public.lks_review_refuse(p_actor uuid, p_review bigint, p_answer text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.lks_reviews;
begin
  if char_length(trim(coalesce(p_answer, ''))) < 3 then raise exception 'reason_required'; end if;
  update public.lks_reviews set status = 'recusado', answer = left(trim(p_answer), 500), closed_at = now(), closed_by = p_actor where id = p_review and status = 'aberto' returning * into r;
  if r.id is null then raise exception 'already_done'; end if;
  perform public.lks_log(p_actor, 'equipe', r.project_id, 'revisao_recusada', 'ok', jsonb_build_object('revisao', r.id));
  insert into public.lks_notices (key, kind, audience, project_id, detail) values ('revisao_recusada:' || r.id, 'revisao_recusada', 'cliente', r.project_id, jsonb_build_object('resposta', r.answer));
end $$;

-- Volta ao ar exatamente a versão que a equipe conferiu. A versão antiga, que motivou a suspensão, não reaparece nem por um instante.
create or replace function public.lks_review_accept(p_actor uuid, p_review bigint, p_version integer) returns text
language plpgsql security definer set search_path = '' as $$
declare r public.lks_reviews; s public.lks_sites; paid boolean;
begin
  select * into r from public.lks_reviews where id = p_review and status = 'aberto';
  if r.id is null then raise exception 'already_done'; end if;
  select * into s from public.lks_sites where project_id = r.project_id for update; -- mesma ordem do pedido: primeiro o site
  select * into r from public.lks_reviews where id = p_review and status = 'aberto' for update;
  if r.id is null or s.status <> 'suspenso' then raise exception 'already_done'; end if;
  if exists (select 1 from public.lks_projects where id = r.project_id and deleted_at is not null) then raise exception 'not_found'; end if;
  if not exists (select 1 from public.lks_project_versions where project_id = r.project_id and version_number = p_version) then raise exception 'version_not_found'; end if;
  update public.lks_reviews set status = 'aceito', version_number = p_version, closed_at = now(), closed_by = p_actor where id = r.id;
  perform public.lks_log(p_actor, 'equipe', r.project_id, 'revisao_aceita', 'ok', jsonb_build_object('revisao', r.id, 'versao', p_version));
  if s.live_release is not null and s.live_version = p_version then
    perform public.lks_reactivate(r.project_id, p_actor, 'equipe');
    return 'reativado';
  end if;
  paid := s.paid_until is not null and s.paid_until > now();
  update public.lks_sites set status = case when paid then 'pago' else 'nao_publicado' end, suspended_reason = null, live_deployment_id = null, live_release = null, live_version = null where project_id = r.project_id;
  insert into public.lks_notices (key, kind, audience, project_id, detail) values ('revisao_aceita:' || r.id, 'revisao_aceita', 'cliente', r.project_id, jsonb_build_object('publica', paid and s.slug is not null));
  if not paid or s.slug is null then return 'liberado'; end if;
  perform public.lks_enqueue(r.project_id, p_actor, 'equipe', p_version);
  return 'publicando';
end $$;

-- Reativado ou tirado do ar por outro caminho: o pedido aberto não fica esquecido na lista.
create or replace function public.lks_reviews_settle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.lks_reviews set status = 'encerrado', closed_at = now() where project_id = new.project_id and status = 'aberto';
  return null;
end $$;
drop trigger if exists lks_reviews_settle on public.lks_sites;
create trigger lks_reviews_settle after update of status on public.lks_sites for each row when (old.status = 'suspenso' and new.status <> 'suspenso') execute function public.lks_reviews_settle();

create or replace function public.lks_admin_reviews(p_filter text, p_offset integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  with found as (select r.id, r.project_id, p.title as project_title, u.email, r.suspended_reason, r.message, r.status, r.answer, r.created_at, r.closed_at
    from public.lks_reviews r join public.lks_projects p on p.id = r.project_id left join auth.users u on u.id = r.owner_id
    where case when p_filter = '' then r.status = 'aberto' and p.deleted_at is null else r.status = p_filter end)
  select jsonb_build_object('total', (select count(*) from found), 'revisoes', coalesce((select jsonb_agg(to_jsonb(x)) from (select * from found order by id desc limit 25 offset greatest(p_offset, 0)) x), '[]'))
$$;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('lks_review_ask', 'lks_review_refuse', 'lks_review_accept', 'lks_reviews_settle', 'lks_admin_reviews') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
