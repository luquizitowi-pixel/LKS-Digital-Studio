-- Desfaz a migração 016. Para sozinho se houver algum pedido de revisão esperando resposta.
begin;
do $$ begin
  if exists (select 1 from public.lks_reviews where status = 'aberto') then raise exception 'há pedidos de revisão abertos: responda antes de desfazer'; end if;
end $$;
drop trigger if exists lks_reviews_settle on public.lks_sites;
drop function if exists public.lks_review_ask(uuid, uuid, text), public.lks_review_refuse(uuid, bigint, text), public.lks_review_accept(uuid, bigint, integer), public.lks_reviews_settle(), public.lks_admin_reviews(text, integer);
drop table public.lks_reviews;
commit;
