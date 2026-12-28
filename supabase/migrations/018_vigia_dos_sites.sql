-- 018: avisa o dono por e-mail quando um site que estava no ar deixa de abrir.
-- Só acrescenta uma função e um gatilho. Não muda tabelas nem dados. Pode ser rodada de novo.
-- Sem ela a vigia já funciona e registra tudo no painel; só não envia o e-mail.
begin;
create or replace function public.lks_notice_site_down() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.project_id is not null then
    -- um aviso por dia: da hospedagem inteira, ou de cada site
    insert into public.lks_notices (key, kind, audience, project_id, detail)
      values ('fora:' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') || ':' || case when new.detail->>'geral' = 'true' then 'geral' else new.project_id::text end, 'site_fora', 'dono', new.project_id, new.detail)
      on conflict (key) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists lks_notice_site_down on public.lks_audit;
create trigger lks_notice_site_down after insert on public.lks_audit for each row when (new.action = 'site_fora') execute function public.lks_notice_site_down();
revoke execute on function public.lks_notice_site_down() from public, anon, authenticated;
grant execute on function public.lks_notice_site_down() to service_role;
commit;
