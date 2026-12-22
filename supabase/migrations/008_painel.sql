-- LKS Digital Studio | Plataforma, parte 7: segundo fator, sessões do painel e bloqueio de tentativas.
-- Só acrescenta: não apaga tabelas nem linhas. Pode ser aplicada de novo sem efeito.
-- A senha e o código são conferidos pelo Supabase Auth. Aqui fica o que o Supabase não controla: qual celular vale para cada pessoa,
-- quantos códigos errados ela já digitou, quais acessos ao painel estão abertos e quando cada um foi confirmado.
begin;

alter table public.lks_admins
  add column if not exists mfa_factor uuid, -- o único aparelho aceito; outro cadastrado por fora não abre o painel
  add column if not exists mfa_at timestamptz,
  add column if not exists tries integer not null default 0,
  add column if not exists tries_from timestamptz;

create table if not exists public.lks_panel_sessions (
  session_id uuid primary key, -- a sessão do Supabase Auth
  user_id uuid not null references public.lks_admins(user_id) on delete cascade, -- quem sai da equipe perde os acessos na hora
  opened_at timestamptz not null default now(),
  confirmed_at timestamptz not null default now(), -- último código certo
  seen_at timestamptz not null default now(),
  device text not null default '',
  ended_at timestamptz,
  ended_by uuid
);
create index if not exists lks_panel_sessions_user_idx on public.lks_panel_sessions (user_id);

-- Quem é, e em que ponto está: 'aberto', 'codigo' (falta o código) ou 'cadastrar' (ainda não tem celular cadastrado).
-- O acesso vence 12 horas depois de aberto ou 30 minutos sem uso, contados aqui e não no navegador.
create or replace function public.lks_panel_state(p_user uuid, p_session uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.lks_admins; s public.lks_panel_sessions;
begin
  select * into a from public.lks_admins where user_id = p_user;
  if a.user_id is null then return null; end if;
  select * into s from public.lks_panel_sessions where session_id = p_session and user_id = p_user and ended_at is null
    and opened_at > now() - interval '12 hours' and seen_at > now() - interval '30 minutes';
  if s.session_id is null or a.mfa_factor is null then
    return jsonb_build_object('papel', a.role, 'passo', case when a.mfa_factor is null then 'cadastrar' else 'codigo' end, 'fator', a.mfa_factor);
  end if;
  if s.seen_at < now() - interval '1 minute' then update public.lks_panel_sessions set seen_at = now() where session_id = p_session; end if;
  return jsonb_build_object('papel', a.role, 'passo', 'aberto', 'fator', a.mfa_factor, 'confirmado', extract(epoch from now() - s.confirmed_at)::integer);
end $$;

-- Conta a tentativa antes de conferir o código, para que várias ao mesmo tempo não passem do limite: 5 erradas travam por 15 minutos.
create or replace function public.lks_panel_try(p_user uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.lks_admins set tries = case when tries_from > now() - interval '15 minutes' then tries + 1 else 1 end,
    tries_from = case when tries_from > now() - interval '15 minutes' then tries_from else now() end where user_id = p_user returning tries into n;
  if n = 6 then perform public.lks_log(p_user, 'equipe', null, 'painel_codigo', 'bloqueado', '{}'); end if;
  return n;
end $$;

-- O Supabase confirmou o código. Guarda o aparelho na primeira vez e abre, ou confirma de novo, este acesso.
create or replace function public.lks_panel_open(p_user uuid, p_session uuid, p_factor uuid, p_device text) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.lks_admins; was public.lks_panel_sessions; what text;
begin
  select * into a from public.lks_admins where user_id = p_user for update;
  if a.user_id is null then raise exception 'forbidden'; end if;
  if a.mfa_factor is not null and a.mfa_factor <> p_factor then raise exception 'wrong_code'; end if;
  select * into was from public.lks_panel_sessions where session_id = p_session;
  if was.ended_at is not null then raise exception 'login_required'; end if; -- um acesso encerrado não reabre: é preciso entrar de novo
  update public.lks_admins set mfa_factor = p_factor, mfa_at = coalesce(mfa_at, now()), tries = 0, tries_from = null where user_id = p_user;
  delete from public.lks_panel_sessions where seen_at < now() - interval '90 days';
  what := case when a.mfa_factor is null then 'celular_cadastrado'
    when was.session_id is null or was.opened_at < now() - interval '12 hours' or was.seen_at < now() - interval '30 minutes' then 'painel_aberto' else 'confirmado' end;
  insert into public.lks_panel_sessions (session_id, user_id, device) values (p_session, p_user, left(p_device, 80))
    on conflict (session_id) do update set confirmed_at = now(), seen_at = now(), opened_at = case when what = 'confirmado' then public.lks_panel_sessions.opened_at else now() end;
  if what <> 'confirmado' then perform public.lks_log(p_user, 'equipe', null, what, 'ok', jsonb_build_object('aparelho', left(p_device, 80))); end if;
  return what;
end $$;

-- Acessos dos últimos 30 dias: os próprios ou, para o proprietário, os de todos.
create or replace function public.lks_panel_list(p_user uuid, p_session uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.session_id, 'email', u.email, 'aberto_em', s.opened_at, 'visto_em', s.seen_at, 'aparelho', s.device, 'este', s.session_id = p_session,
    'ativo', s.ended_at is null and s.opened_at > now() - interval '12 hours' and s.seen_at > now() - interval '30 minutes') order by s.seen_at desc), '[]')
  from (select x.* from public.lks_panel_sessions x where x.seen_at > now() - interval '30 days'
    and (x.user_id = p_user or exists (select 1 from public.lks_admins where user_id = p_user and role = 'proprietario')) order by x.seen_at desc limit 50) s join auth.users u on u.id = s.user_id
$$;

-- Encerra um acesso. Cada um encerra os seus; o proprietário encerra qualquer um.
create or replace function public.lks_panel_end(p_actor uuid, p_session uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  select user_id into who from public.lks_panel_sessions where session_id = p_session;
  if who is null or (who <> p_actor and not exists (select 1 from public.lks_admins where user_id = p_actor and role = 'proprietario')) then raise exception 'not_found'; end if;
  update public.lks_panel_sessions set ended_at = now(), ended_by = p_actor where session_id = p_session and ended_at is null;
  if found then perform public.lks_log(p_actor, 'equipe', null, 'acesso_encerrado', 'ok', jsonb_build_object('pessoa', who)); end if;
end $$;

-- Celular perdido ou trocado: apaga o cadastro e encerra os acessos. Só o proprietário. A pessoa cadastra o celular novo ao entrar.
create or replace function public.lks_panel_reset(p_actor uuid, p_email text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  if not exists (select 1 from public.lks_admins where user_id = p_actor and role = 'proprietario') then raise exception 'role_denied'; end if;
  select a.user_id into who from public.lks_admins a join auth.users u on u.id = a.user_id where lower(u.email) = lower(trim(p_email));
  if who is null then raise exception 'person_not_found'; end if;
  update public.lks_admins set mfa_factor = null, mfa_at = null, tries = 0, tries_from = null where user_id = who;
  update public.lks_panel_sessions set ended_at = now(), ended_by = p_actor where user_id = who and ended_at is null;
  perform public.lks_log(p_actor, 'equipe', null, 'celular_zerado', 'ok', jsonb_build_object('pessoa', who));
  return who;
end $$;

create or replace function public.lks_team() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', a.user_id, 'email', u.email, 'papel', a.role, 'desde', a.created_at, 'ultimo_acesso', u.last_sign_in_at, 'celular_em', a.mfa_at) order by a.created_at), '[]')
  from public.lks_admins a join auth.users u on u.id = a.user_id
$$;

alter table public.lks_panel_sessions enable row level security;
revoke all on public.lks_panel_sessions from public, anon, authenticated, service_role;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'lks\_panel\_%' or p.proname = 'lks_team') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
