-- Desfaz a migração 012 e devolve o banco ao estado anterior. Não toca em contas, projetos, pagamentos nem sites.
-- Para sozinho, sem mudar nada, se alguma loja, produto, pedido ou domínio já tiver sido criado depois da 012.
begin;
do $$ begin
  if exists (select 1 from public.lks_stores) or exists (select 1 from public.lks_products) or exists (select 1 from public.lks_shop_orders) or exists (select 1 from public.lks_domains where root <> '') then
    raise exception 'há dados criados depois da 012: copie antes de desfazer'; end if;
end $$;
drop trigger if exists lks_notice_paid on public.lks_audit;
drop function public.lks_add_domain(uuid,uuid,text,boolean,text), public.lks_copy_shop_and_photos(uuid,uuid,uuid), public.lks_domain_zone(uuid,text,text[],boolean), public.lks_free_usage(), public.lks_notice_paid(), public.lks_product_delete(uuid,uuid,uuid), public.lks_product_save(uuid,uuid,uuid,jsonb), public.lks_shop_buy(uuid,uuid,jsonb), public.lks_shop_expire(), public.lks_shop_order(uuid,text,text), public.lks_shop_pix(uuid,text), public.lks_shop_site(uuid), public.lks_shop_status(uuid,uuid,uuid,text), public.lks_shop_window(uuid), public.lks_store_save(uuid,uuid,jsonb);
CREATE OR REPLACE FUNCTION public.lks_add_asset(p_owner uuid, p_project uuid, p_name text, p_mime text, p_bytes integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare k uuid; n bigint; b bigint; t bigint;
begin
  select s.storage_key into k from public.lks_projects p join public.lks_sites s on s.project_id = p.id
    where p.id = p_project and p.user_id = p_owner and p.deleted_at is null for update of p;
  if k is null then raise exception 'not_found'; end if;
  if exists (select 1 from public.lks_assets where project_id = p_project and name = p_name) then return k; end if;
  perform pg_advisory_xact_lock(hashtextextended('lks-fotos-' || p_owner, 0));
  select count(*) filter (where project_id = p_project), coalesce(sum(bytes) filter (where project_id = p_project), 0), coalesce(sum(bytes), 0)
    into n, b, t from public.lks_assets where owner_id = p_owner;
  if n >= 60 or b + p_bytes > 41943040 or t + p_bytes > 209715200 then raise exception 'storage_full'; end if;
  insert into public.lks_assets (project_id, name, owner_id, mime, bytes) values (p_project, p_name, p_owner, p_mime, p_bytes);
  return k;
end $function$;
revoke all on function public.lks_add_asset(uuid,uuid,text,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.lks_add_asset(uuid,uuid,text,text,integer) to service_role;
CREATE OR REPLACE FUNCTION public.lks_add_domain(p_owner uuid, p_project uuid, p_host text, p_register boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.lks_sites; d uuid;
begin
  select x.* into s from public.lks_sites x join public.lks_projects p on p.id = x.project_id where x.project_id = p_project and x.owner_id = p_owner and p.deleted_at is null for update of x;
  if s.project_id is null then raise exception 'not_found'; end if;
  if s.plan is distinct from 'dominio' or s.paid_until is null or s.paid_until <= now() then raise exception 'domain_plan_required'; end if;
  if s.status = 'suspenso' then raise exception 'suspended'; end if;
  if exists (select 1 from public.lks_domains where project_id = p_project and host = p_host) then raise exception 'already_done'; end if;
  if (select count(*) from public.lks_domains where project_id = p_project) >= 3 then raise exception 'too_many_domains'; end if;
  insert into public.lks_domains (project_id, owner_id, site_key, host, needs_registration, expires_at)
    values (p_project, p_owner, s.storage_key, p_host, p_register, now() + case when p_register then interval '30 days' else interval '7 days' end) returning id into d;
  perform public.lks_log(p_owner, 'cliente', p_project, 'dominio_pedido', 'ok', jsonb_build_object('dominio', p_host, 'registrar', p_register));
  return d;
end $function$;
revoke all on function public.lks_add_domain(uuid,uuid,text,boolean) from public, anon, authenticated, service_role;
grant execute on function public.lks_add_domain(uuid,uuid,text,boolean) to service_role;
CREATE OR REPLACE FUNCTION public.lks_domain_gone()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if old.status <> 'aguardando_dns' then
    insert into public.lks_cleanup (kind, ref) values
      ('host', jsonb_build_object('site', old.site_key, 'host', old.host, 'rev', coalesce(public.lks_touch_site(old.project_id), 9007199254740991))),
      ('dominio', jsonb_build_object('host', old.host, 'cf_id', old.cf_id));
  end if;
  return null;
end $function$;
revoke all on function public.lks_domain_gone() from public, anon, authenticated, service_role;
grant execute on function public.lks_domain_gone() to service_role;
CREATE OR REPLACE FUNCTION public.lks_domain_verified(p_domain uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d public.lks_domains; other uuid;
begin
  select * into d from public.lks_domains where id = p_domain for update;
  if d.id is null then raise exception 'not_found'; end if;
  if d.status <> 'aguardando_dns' then return null; end if;
  select id into other from public.lks_domains where host = d.host and status <> 'aguardando_dns';
  if other is not null then return other; end if;
  update public.lks_domains set status = 'emitindo_certificado', verified_at = now(), error_code = null, fails = 0, needs_registration = false where id = d.id;
  perform public.lks_touch_site(d.project_id);
  perform public.lks_log(null, 'sistema', d.project_id, 'dominio_verificado', 'ok', jsonb_build_object('dominio', d.host));
  return null;
exception when unique_violation then
  return (select id from public.lks_domains where host = d.host and status <> 'aguardando_dns');
end $function$;
revoke all on function public.lks_domain_verified(uuid) from public, anon, authenticated, service_role;
grant execute on function public.lks_domain_verified(uuid) to service_role;
CREATE OR REPLACE FUNCTION public.lks_domains_due()
 RETURNS SETOF lks_domains
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare x uuid;
begin
  for x in select id from public.lks_domains where status = 'aguardando_dns' and expires_at < now() limit 50 loop
    perform public.lks_remove_domain(x, null, null, 'sistema', 'expirou sem verificação');
  end loop;
  return query update public.lks_domains set next_check_at = now() + interval '10 minutes' where id in
    (select id from public.lks_domains where next_check_at <= now() order by next_check_at limit 10 for update skip locked) returning *;
end $function$;
revoke all on function public.lks_domains_due() from public, anon, authenticated, service_role;
grant execute on function public.lks_domains_due() to service_role;
CREATE OR REPLACE FUNCTION public.lks_inbox_from_notice()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;
revoke all on function public.lks_inbox_from_notice() from public, anon, authenticated, service_role;
grant execute on function public.lks_inbox_from_notice() to service_role;
CREATE OR REPLACE FUNCTION public.lks_notices_next()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;
revoke all on function public.lks_notices_next() from public, anon, authenticated, service_role;
grant execute on function public.lks_notices_next() to service_role;
CREATE OR REPLACE FUNCTION public.lks_unused_assets()
 RETURNS TABLE(project_id uuid, name text, site uuid)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.lks_assets a using public.lks_sites s
  where s.project_id = a.project_id and (a.project_id, a.name) in (select b.project_id, b.name from public.lks_assets b where b.created_at < now() - interval '30 days'
    and not exists (select 1 from public.lks_project_versions v where v.project_id = b.project_id and position(b.name in v.project_data::text) > 0) limit 50)
  returning a.project_id, a.name, s.storage_key
$function$;
revoke all on function public.lks_unused_assets() from public, anon, authenticated, service_role;
grant execute on function public.lks_unused_assets() to service_role;
drop table public.lks_shop_items, public.lks_shop_orders, public.lks_products, public.lks_stores;
drop index public.lks_domains_root_idx;
alter table public.lks_domains drop column root, drop column name_servers, drop column proven;
commit;
