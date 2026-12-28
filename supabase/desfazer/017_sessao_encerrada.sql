-- Volta a regra anterior à 017. Não mexe em dados.
begin;
create or replace function public.lks_second_step(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = auth.uid() and (coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from public.lks_accounts a where a.user_id = p_user and a.two_step
      and exists (select 1 from auth.mfa_factors f where f.user_id = p_user and f.status = 'verified')))
$$;
commit;
