-- LKS Digital Studio | Plataforma, parte 10: Minha conta (perfil, foto, preferências, e-mail de contato, avisos na tela, acessos e duas etapas).
-- Só acrescenta: não apaga tabelas nem linhas. Pode ser aplicada de novo sem efeito.
begin;

-- Dados da pessoa. Só o servidor lê e grava: ele confere cada campo antes.
create table if not exists public.lks_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text not null default '' check (phone ~ '^[0-9]{0,15}$'),
  company text not null default '' check (char_length(company) <= 120),
  trade_name text not null default '' check (char_length(trade_name) <= 120),
  country text not null default '' check (char_length(country) <= 60),
  state text not null default '' check (char_length(state) <= 60),
  city text not null default '' check (char_length(city) <= 80),
  timezone text not null default '' check (char_length(timezone) <= 60),
  prefs jsonb not null default '{}' check (pg_column_size(prefs) <= 1024),
  mail_off text[] not null default '{}',
  news_at timestamptz, -- quando a pessoa aceitou receber novidades; vazio = não aceitou
  photo text check (length(photo) <= 140000),
  two_step boolean not null default false,
  contact_email text check (char_length(contact_email) <= 254),
  contact_at timestamptz,
  code_hash text, code_email text, code_until timestamptz, code_tries integer not null default 0,
  updated_at timestamptz not null default now()
);

-- Avisos que aparecem em Minha conta. Somem sozinhos depois de 90 dias.
create table if not exists public.lks_inbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  kind text not null,
  project_id uuid,
  title text not null default '',
  detail jsonb not null default '{}',
  created_at timestamptz not null default now(),
  read_at timestamptz,
  hidden_at timestamptz,
  unique (user_id, key)
);
create index if not exists lks_inbox_user_idx on public.lks_inbox (user_id, id desc) where hidden_at is null;

-- Todo aviso ao cliente entra também na tela. Quem desligou o e-mail daquele assunto recebe só na tela.
-- Um defeito aqui nunca impede o aviso por e-mail.
create or replace function public.lks_inbox_from_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who uuid; name text; off text[];
begin
  if new.audience <> 'cliente' then return new; end if;
  select user_id, title into who, name from public.lks_projects where id = new.project_id;
  if who is null then return new; end if;
  insert into public.lks_inbox (user_id, key, kind, project_id, title, detail) values (who, new.key, new.kind, new.project_id, name, new.detail) on conflict (user_id, key) do nothing;
  select mail_off into off from public.lks_accounts where user_id = who;
  if (new.kind in ('no_ar', 'voltou') and 'sites' = any(off)) or (new.kind = 'dominio_ativo' and 'dominios' = any(off)) then return null; end if;
  return new;
exception when others then
  raise warning 'aviso na tela não criado: %', sqlerrm;
  return new;
end $$;
drop trigger if exists lks_inbox_from_notice on public.lks_notices;
create trigger lks_inbox_from_notice before insert on public.lks_notices for each row execute function public.lks_inbox_from_notice();

create or replace function public.lks_inbox_from_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('aprovado', 'recusado', 'contestado') and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    insert into public.lks_inbox (user_id, key, kind, project_id, title, detail)
    values (new.owner_id, 'pedido:' || new.id || ':' || new.status, 'pagamento_' || new.status, new.project_id, new.project_title, jsonb_build_object('centavos', new.amount_cents)) on conflict (user_id, key) do nothing;
  end if;
  return null;
exception when others then
  raise warning 'aviso de pagamento não criado: %', sqlerrm;
  return null;
end $$;
drop trigger if exists lks_inbox_from_order on public.lks_orders;
create trigger lks_inbox_from_order after insert or update of status on public.lks_orders for each row execute function public.lks_inbox_from_order();

-- Quem ligou as duas etapas precisa do código do celular: só com a senha, o banco não mostra nem muda nada.
create or replace function public.lks_second_step(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() and (coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from public.lks_accounts a where a.user_id = p_user and a.two_step
      and exists (select 1 from auth.mfa_factors f where f.user_id = p_user and f.status = 'verified')))
$$;
do $$ declare t text; begin
  foreach t in array array['profiles', 'lks_projects', 'lks_project_versions', 'lks_sites', 'lks_assets', 'lks_deployments', 'lks_orders', 'lks_domains', 'lks_subscriptions', 'lks_requests'] loop
    execute format('drop policy if exists %I on public.%I', t || '_etapas', t);
    execute format('create policy %I on public.%I as restrictive for all to authenticated using (public.lks_second_step((select auth.uid())))', t || '_etapas', t);
  end loop;
end $$;
create or replace function public.lks_my_project(p_project uuid, p_deleted boolean default false) returns public.lks_projects
language plpgsql security definer set search_path = '' as $$
declare p public.lks_projects;
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if not public.lks_second_step(auth.uid()) then raise exception 'code_required'; end if;
  select * into p from public.lks_projects where id = p_project and user_id = auth.uid() and (deleted_at is not null) = p_deleted for update;
  -- projeto de outra pessoa e projeto inexistente dão a mesma resposta
  if p.id is null then raise exception 'not_found'; end if;
  return p;
end $$;
create or replace function public.lks_projects_step() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not public.lks_second_step(auth.uid()) then raise exception 'code_required'; end if;
  return new;
end $$;
drop trigger if exists lks_projects_step on public.lks_projects;
create trigger lks_projects_step before insert on public.lks_projects for each row execute function public.lks_projects_step();

create or replace function public.lks_account_save(p_user uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.lks_accounts (user_id) values (p_user) on conflict do nothing;
  update public.lks_accounts a set
    full_name = coalesce(p->>'full_name', a.full_name), phone = coalesce(p->>'phone', a.phone), company = coalesce(p->>'company', a.company), trade_name = coalesce(p->>'trade_name', a.trade_name),
    country = coalesce(p->>'country', a.country), state = coalesce(p->>'state', a.state), city = coalesce(p->>'city', a.city), timezone = coalesce(p->>'timezone', a.timezone),
    prefs = case when p ? 'prefs' then a.prefs || (p->'prefs') else a.prefs end,
    mail_off = case when p ? 'mail_off' then array(select jsonb_array_elements_text(p->'mail_off')) else a.mail_off end,
    news_at = case when p ? 'news' then case when (p->>'news')::boolean then coalesce(a.news_at, now()) end else a.news_at end,
    photo = case when p ? 'photo' then p->>'photo' else a.photo end,
    two_step = coalesce((p->>'two_step')::boolean, a.two_step),
    updated_at = now()
  where a.user_id = p_user;
  if p ? 'display_name' then
    insert into public.profiles (id, display_name) values (p_user, p->>'display_name') on conflict (id) do update set display_name = excluded.display_name;
  end if;
end $$;

-- E-mail de contato: só passa a valer depois do código enviado para ele.
create or replace function public.lks_contact_ask(p_user uuid, p_email text, p_hash text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.lks_accounts (user_id) values (p_user) on conflict do nothing;
  update public.lks_accounts set code_hash = p_hash, code_email = p_email, code_until = now() + interval '15 minutes', code_tries = 0 where user_id = p_user;
end $$;
create or replace function public.lks_contact_confirm(p_user uuid, p_hash text) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.lks_accounts;
begin
  select * into a from public.lks_accounts where user_id = p_user for update;
  if a.code_hash is null or a.code_until < now() then return 'code_expired'; end if;
  if a.code_tries >= 5 then return 'code_locked'; end if;
  if a.code_hash <> p_hash then update public.lks_accounts set code_tries = code_tries + 1 where user_id = p_user; return 'wrong_code'; end if;
  update public.lks_accounts set contact_email = code_email, contact_at = now(), code_hash = null, code_email = null, code_until = null where user_id = p_user;
  perform public.lks_log(p_user, 'cliente', null, 'email_contato_ligado', 'ok');
  return 'ok';
end $$;
create or replace function public.lks_contact_remove(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.lks_accounts set contact_email = null, contact_at = null, code_hash = null, code_email = null, code_until = null where user_id = p_user and (contact_email is not null or code_email is not null);
  if found then perform public.lks_log(p_user, 'cliente', null, 'email_contato_desligado', 'ok'); end if;
end $$;

create or replace function public.lks_session_end(p_user uuid, p_session uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.sessions where id = p_session and user_id = p_user;
  if not found then return false; end if;
  perform public.lks_log(p_user, 'cliente', null, 'acesso_encerrado', 'ok');
  return true;
end $$;

create or replace function public.lks_inbox_mark(p_user uuid, p_clear boolean) returns void
language sql security definer set search_path = '' as $$
  update public.lks_inbox set read_at = coalesce(read_at, now()), hidden_at = case when p_clear then now() end where user_id = p_user and hidden_at is null and (p_clear or read_at is null)
$$;

-- Tudo o que a tela mostra, de uma vez e só de uma pessoa.
create or replace function public.lks_account(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
end $$;

-- O e-mail de contato confirmado, quando existe, recebe os avisos no lugar do e-mail de entrada.
create or replace function public.lks_notices_next() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare out jsonb;
begin
  delete from public.lks_notices where created_at < now() - interval '60 days';
  with x as (update public.lks_notices set attempts = attempts + 1, next_at = now() + make_interval(mins => 5 * (2 ^ attempts)::integer)
    where id in (select id from public.lks_notices where status = 'pendente' and next_at <= now() and created_at > now() - interval '1 day' order by id limit 10 for update skip locked) returning *)
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'audience', x.audience, 'attempts', x.attempts, 'detail', x.detail, 'project_id', x.project_id, 'title', p.title, 'slug', s.slug, 'plan', s.plan, 'paid_until', s.paid_until,
      'to', case x.audience when 'cliente' then (select jsonb_agg(coalesce(a.contact_email, u.email)) from auth.users u left join public.lks_accounts a on a.user_id = u.id where u.id = s.owner_id and u.email is not null)
        else (select jsonb_agg(u.email) from public.lks_admins a join auth.users u on u.id = a.user_id where a.role = 'proprietario') end) order by x.id), '[]')
    into out from x left join public.lks_projects p on p.id = x.project_id left join public.lks_sites s on s.project_id = x.project_id;
  return out;
end $$;

alter table public.lks_accounts enable row level security;
alter table public.lks_inbox enable row level security;
revoke all on public.lks_accounts, public.lks_inbox from anon, authenticated;
grant select on public.lks_accounts, public.lks_inbox to service_role;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('lks_inbox_from_notice', 'lks_inbox_from_order', 'lks_second_step', 'lks_my_project', 'lks_projects_step', 'lks_account_save',
    'lks_contact_ask', 'lks_contact_confirm', 'lks_contact_remove', 'lks_session_end', 'lks_inbox_mark', 'lks_account', 'lks_notices_next') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant execute on function public.lks_second_step(uuid) to authenticated; -- as regras das tabelas usam
commit;
