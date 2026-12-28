-- Desfaz a migração 014. Para sozinho se houver algum pedido de registro com dados do titular.
begin;
do $$ begin
  if exists (select 1 from public.lks_domain_holders) then raise exception 'há pedidos de registro com titular: conclua ou copie antes de desfazer'; end if;
end $$;
drop trigger if exists lks_holder_done on public.lks_domains;
drop function if exists public.lks_register_domain(uuid, uuid, text, text, jsonb), public.lks_domain_holder(uuid, uuid), public.lks_holder_done();
drop table public.lks_domain_holders;
commit;
