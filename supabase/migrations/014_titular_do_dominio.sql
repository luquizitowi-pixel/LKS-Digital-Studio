-- LKS Digital Studio: dados do titular, para registrar o domínio no nome do cliente.
-- Decisão do proprietário em 28/12/2026. Só acrescenta e pode rodar mais de uma vez. Precisa da 013.
-- Ficam guardados só enquanto o registro está pendente: somem quando o domínio é confirmado, removido ou expira.
begin;
create table if not exists public.lks_domain_holders (
  domain_id uuid primary key references public.lks_domains(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 5 and 120),
  document text not null check (document ~ '^([0-9]{11}|[0-9A-Z]{12}[0-9]{2})$'),
  responsible text check (char_length(responsible) between 5 and 120),
  phone text not null check (phone ~ '^[0-9]{10,11}$'),
  address text not null check (char_length(address) between 10 and 200),
  zip text not null check (zip ~ '^[0-9]{8}$'),
  created_at timestamptz not null default now()
);
create index if not exists lks_domain_holders_owner_idx on public.lks_domain_holders (owner_id);
alter table public.lks_domain_holders enable row level security;
drop policy if exists lks_domain_holders_own on public.lks_domain_holders;
create policy lks_domain_holders_own on public.lks_domain_holders for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists lks_domain_holders_etapas on public.lks_domain_holders;
create policy lks_domain_holders_etapas on public.lks_domain_holders as restrictive for all to authenticated using (public.lks_second_step((select auth.uid())));
revoke all on public.lks_domain_holders from anon, authenticated, service_role;
grant select on public.lks_domain_holders to authenticated;

-- o pedido e os dados do titular entram juntos ou não entram
create or replace function public.lks_register_domain(p_owner uuid, p_project uuid, p_host text, p_root text, p_holder jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d uuid;
begin
  d := public.lks_add_domain(p_owner, p_project, p_host, true, p_root);
  insert into public.lks_domain_holders (domain_id, owner_id, name, document, responsible, phone, address, zip)
    values (d, p_owner, p_holder->>'nome', p_holder->>'documento', p_holder->>'responsavel', p_holder->>'telefone', p_holder->>'endereco', p_holder->>'cep');
  return d;
end $$;

-- só o proprietário lê, e cada leitura fica na auditoria, sem os dados
create or replace function public.lks_domain_holder(p_actor uuid, p_domain uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare h public.lks_domain_holders; d public.lks_domains; mail text;
begin
  if not exists (select 1 from public.lks_admins where user_id = p_actor and role = 'proprietario') then raise exception 'role_denied'; end if;
  select * into h from public.lks_domain_holders where domain_id = p_domain;
  if h.domain_id is null then raise exception 'not_found'; end if;
  select * into d from public.lks_domains where id = p_domain;
  select email into mail from auth.users where id = h.owner_id;
  perform public.lks_log(p_actor, 'equipe', d.project_id, 'titular_visto', 'ok', jsonb_build_object('dominio', d.host));
  return jsonb_build_object('dominio', d.root, 'nome', h.name, 'documento', h.document, 'responsavel', h.responsible, 'telefone', h.phone, 'endereco', h.address, 'cep', h.zip, 'email', mail);
end $$;

create or replace function public.lks_holder_done() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.lks_domain_holders where domain_id = new.id;
  return new;
end $$;
drop trigger if exists lks_holder_done on public.lks_domains;
create trigger lks_holder_done after update of needs_registration on public.lks_domains for each row when (old.needs_registration and not new.needs_registration) execute function public.lks_holder_done();

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('lks_register_domain', 'lks_domain_holder', 'lks_holder_done') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
