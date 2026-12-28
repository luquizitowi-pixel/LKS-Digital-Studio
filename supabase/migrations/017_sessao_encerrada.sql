-- LKS Digital Studio: sair da conta vale na hora também para quem consulta o banco direto.
-- Antes, o passe de uma sessão encerrada ainda lia e gravava os próprios dados até vencer (até 1 hora). A API da LKS já recusava.
-- Só troca a regra que as tabelas já usam. Pode rodar mais de uma vez. Precisa da 011.
begin;
create or replace function public.lks_second_step(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with c as (select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) as j)
  select coalesce(p_user = auth.uid()
    and exists (select 1 from auth.sessions s, c where s.id = nullif(c.j ->> 'session_id', '')::uuid and s.user_id = p_user and (s.not_after is null or s.not_after > now()))
    and (coalesce((select j ->> 'aal' from c), 'aal1') = 'aal2'
      or not exists (select 1 from public.lks_accounts a where a.user_id = p_user and a.two_step
        and exists (select 1 from auth.mfa_factors f where f.user_id = p_user and f.status = 'verified'))), false)
$$;
revoke execute on function public.lks_second_step(uuid) from public, anon;
grant execute on function public.lks_second_step(uuid) to authenticated, service_role;
commit;
