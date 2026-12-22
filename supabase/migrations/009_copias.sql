-- LKS Digital Studio | Plataforma, parte 8: registro das cópias de segurança e aviso quando elas falham ou atrasam.
-- Só acrescenta: não apaga tabelas nem linhas. Pode ser aplicada de novo sem efeito.
begin;

create table if not exists public.lks_backups (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 120),
  ok boolean not null,
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  bytes bigint not null default 0,
  detail jsonb not null default '{}', -- só contagens e etapas: nunca dados de clientes, endereços de banco ou chaves
  error text
);
create index if not exists lks_backups_time_idx on public.lks_backups (finished_at desc);

create or replace function public.lks_backup_add(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.lks_backups (name, ok, started_at, bytes, detail, error)
  values (left(p->>'name', 120), (p->>'ok')::boolean, (p->>'started_at')::timestamptz, coalesce((p->>'bytes')::bigint, 0), coalesce(p->'detail', '{}'), left(p->>'error', 200));
  delete from public.lks_backups where finished_at < now() - interval '400 days';
end $$;

-- estado: nunca | ok | falhou (a última tentativa falhou) | atrasada (faz mais de 36 horas que nenhuma dá certo)
create or replace function public.lks_backup_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('estado', case when last.id is null then 'nunca' when good.at is null or good.at < now() - interval '36 hours' then case when last.ok then 'atrasada' else 'falhou' end when not last.ok then 'falhou' else 'ok' end,
    'ultima_boa', good.at, 'ultima', last.finished_at, 'bytes', good.bytes, 'detalhe', good.detail, 'erro', case when not last.ok then last.error end,
    'horas', round(extract(epoch from now() - good.at) / 3600))
  from (select 1) x left join lateral (select * from public.lks_backups order by finished_at desc, id desc limit 1) last on true
    left join lateral (select finished_at as at, bytes, detail from public.lks_backups where ok order by finished_at desc, id desc limit 1) good on true
$$;

-- Avisos que não são de um projeto
alter table public.lks_notices alter column project_id drop not null;
create or replace function public.lks_backup_watch() returns void
language plpgsql security definer set search_path = '' as $$
declare s jsonb := public.lks_backup_state();
begin
  if s->>'estado' not in ('falhou', 'atrasada') then return; end if;
  insert into public.lks_notices (key, kind, audience, detail)
  values ('copia:' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') || ':' || (s->>'estado'), 'copia_' || (s->>'estado'), 'dono', jsonb_build_object('horas', s->'horas', 'erro', s->'erro'))
  on conflict (key) do nothing;
end $$;

-- Quem faz a cópia só consegue ler. Nasce sem senha e sem poder entrar: o passo a passo está em docs/plataforma/BACKUP.md
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'lks_backup') then create role lks_backup nologin bypassrls; end if;
end $$;
grant pg_read_all_data to lks_backup;
alter role lks_backup set default_transaction_read_only = on;
alter role lks_backup set statement_timeout = '15min';

alter table public.lks_backups enable row level security;
revoke all on public.lks_backups from public, anon, authenticated, service_role;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'lks\_backup\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
grant usage on schema public to lks_backup;
grant execute on function public.lks_backup_add(jsonb) to lks_backup;
commit;
