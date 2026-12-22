-- LKS Digital Studio | Plataforma, parte 5: funções da equipe (proprietário, equipe e suporte) e avisos por e-mail.
-- Só acrescenta: não apaga tabelas nem linhas. Pode ser aplicada de novo sem efeito.
begin;

-- ---------- Funções da equipe ----------
alter table public.lks_admins
  add column if not exists role text not null default 'equipe',
  add column if not exists added_by uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'lks_admins_role') then
    alter table public.lks_admins add constraint lks_admins_role check (role in ('proprietario', 'equipe', 'suporte'));
    -- quem já estava na equipe podia tudo: continua podendo
    update public.lks_admins set role = 'proprietario';
  end if;
end $$;

-- A primeira pessoa entra pelo e-mail definido no servidor (LKS_OWNER_EMAIL). Depois que existe um proprietário, esta porta fecha.
create or replace function public.lks_first_owner(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('lks-equipe', 0));
  if exists (select 1 from public.lks_admins where role = 'proprietario') then return false; end if;
  -- só e-mail confirmado: criar uma conta com o e-mail de outra pessoa não dá acesso
  if not exists (select 1 from auth.users where id = p_user and email_confirmed_at is not null) then return false; end if;
  insert into public.lks_admins (user_id, role) values (p_user, 'proprietario') on conflict (user_id) do update set role = 'proprietario';
  perform public.lks_log(p_user, 'equipe', null, 'equipe_mudou', 'ok', jsonb_build_object('pessoa', p_user, 'funcao', 'proprietario', 'origem', 'primeiro acesso'));
  return true;
end $$;

create or replace function public.lks_team() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', a.user_id, 'email', u.email, 'papel', a.role, 'desde', a.created_at, 'ultimo_acesso', u.last_sign_in_at) order by a.created_at), '[]')
  from public.lks_admins a join auth.users u on u.id = a.user_id
$$;

-- Inclui, troca a função ou retira (p_role nulo). Só o proprietário, e sempre sobra um.
create or replace function public.lks_set_team(p_actor uuid, p_email text, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare who uuid; old text;
begin
  perform pg_advisory_xact_lock(hashtextextended('lks-equipe', 0));
  if not exists (select 1 from public.lks_admins where user_id = p_actor and role = 'proprietario') then raise exception 'role_denied'; end if;
  if p_role is not null and p_role not in ('proprietario', 'equipe', 'suporte') then raise exception 'invalid_request'; end if;
  select id into who from auth.users where lower(email) = lower(trim(p_email)) and email_confirmed_at is not null limit 1;
  if who is null then raise exception 'person_not_found'; end if;
  select role into old from public.lks_admins where user_id = who;
  if p_role is null and old is null then raise exception 'person_not_found'; end if;
  if old = 'proprietario' and p_role is distinct from 'proprietario' and (select count(*) from public.lks_admins where role = 'proprietario') < 2 then raise exception 'last_owner'; end if;
  if p_role is null then delete from public.lks_admins where user_id = who;
  else insert into public.lks_admins (user_id, role, added_by) values (who, p_role, p_actor) on conflict (user_id) do update set role = excluded.role, added_by = excluded.added_by;
  end if;
  perform public.lks_log(p_actor, 'equipe', null, 'equipe_mudou', 'ok', jsonb_build_object('pessoa', who, 'antes', old, 'funcao', coalesce(p_role, 'retirada')));
end $$;

-- ---------- Avisos por e-mail ----------
-- O texto fica no servidor (api/_lib/avisos.js). Aqui só o que aconteceu e para quem.
create table if not exists public.lks_notices (
  id bigint generated always as identity primary key,
  key text not null unique, -- o mesmo aviso nunca entra duas vezes
  kind text not null,
  audience text not null check (audience in ('cliente', 'dono')),
  project_id uuid not null,
  detail jsonb not null default '{}',
  status text not null default 'pendente' check (status in ('pendente', 'enviado', 'falhou')),
  attempts integer not null default 0,
  next_at timestamptz not null default now(),
  error_code text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists lks_notices_next_idx on public.lks_notices (next_at) where status = 'pendente';
create index if not exists lks_notices_project_idx on public.lks_notices (project_id);

-- Os avisos nascem da auditoria. Um defeito aqui nunca atrapalha a publicação nem o pagamento.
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
  elsif new.action like 'pagamento\_%' and new.result in ('duplicado', 'valor_divergente', 'sem_projeto', 'reembolso_parcial') then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('conferir:' || new.id, 'conferir_pagamento', 'dono', new.project_id, new.detail || jsonb_build_object('resultado', new.result));
  end if;
  return null;
exception when others then
  raise warning 'aviso não criado: %', sqlerrm;
  return null;
end $$;
drop trigger if exists lks_notice_from_audit on public.lks_audit;
create trigger lks_notice_from_audit after insert on public.lks_audit for each row execute function public.lks_notice_from_audit();

-- Plano perto de vencer e plano vencido, uma vez por período.
create or replace function public.lks_notice_due(p_days integer) returns void
language sql security definer set search_path = '' as $$
  insert into public.lks_notices (key, kind, audience, project_id)
  select k || ':' || project_id || ':' || paid_until::date, k, 'cliente', project_id
  from (select s.project_id, s.paid_until, case when s.paid_until > now() then 'vence' else 'venceu' end as k from public.lks_sites s join public.lks_projects p on p.id = s.project_id
    where p.deleted_at is null and s.live_release is not null and s.status <> 'suspenso' and s.paid_until between now() - interval '30 days' and now() + make_interval(days => p_days)) x
  on conflict (key) do nothing
$$;

-- Entrega os próximos avisos com o e-mail de quem recebe. Aviso com mais de 1 dia não é mais enviado: ligar o e-mail depois não dispara mensagens velhas.
create or replace function public.lks_notices_next() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare out jsonb;
begin
  delete from public.lks_notices where created_at < now() - interval '60 days';
  with x as (update public.lks_notices set attempts = attempts + 1, next_at = now() + make_interval(mins => 5 * (2 ^ attempts)::integer)
    where id in (select id from public.lks_notices where status = 'pendente' and next_at <= now() and created_at > now() - interval '1 day' order by id limit 10 for update skip locked) returning *)
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'audience', x.audience, 'attempts', x.attempts, 'detail', x.detail, 'project_id', x.project_id, 'title', p.title, 'slug', s.slug, 'plan', s.plan, 'paid_until', s.paid_until,
      'to', case x.audience when 'cliente' then (select jsonb_agg(u.email) from auth.users u where u.id = s.owner_id and u.email is not null)
        else (select jsonb_agg(u.email) from public.lks_admins a join auth.users u on u.id = a.user_id where a.role = 'proprietario') end) order by x.id), '[]')
    into out from x left join public.lks_projects p on p.id = x.project_id left join public.lks_sites s on s.project_id = x.project_id;
  return out;
end $$;
create or replace function public.lks_notice_done(p_id bigint, p_error text default null, p_final boolean default false) returns void
language sql security definer set search_path = '' as $$
  update public.lks_notices set error_code = left(p_error, 60), sent_at = case when p_error is null then now() end,
    status = case when p_error is null then 'enviado' when p_final or attempts >= 6 then 'falhou' else 'pendente' end where id = p_id
$$;

alter table public.lks_notices enable row level security;
revoke all on public.lks_notices from anon, authenticated;
grant select on public.lks_notices to service_role;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('lks_first_owner', 'lks_team', 'lks_set_team', 'lks_notice_from_audit', 'lks_notice_due', 'lks_notices_next', 'lks_notice_done') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
