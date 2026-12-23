-- LKS Digital Studio | Plataforma, parte 11: lojas dos clientes, domínio próprio sem serviço pago, e-mail de pagamento e tetos do plano grátis.
-- Só acrescenta: não apaga tabelas nem linhas. Pode ser aplicada de novo sem efeito.
begin;

-- ---------- Domínio próprio: o domínio inteiro entra na conta grátis da Cloudflare ----------
alter table public.lks_domains add column if not exists root text not null default '';
alter table public.lks_domains add column if not exists name_servers text[];
-- Prova de posse: os servidores de DNS precisam mudar DEPOIS do pedido. Domínio que já apontava para a LKS por um pedido antigo não serve de prova.
alter table public.lks_domains add column if not exists proven boolean not null default false;
create index if not exists lks_domains_root_idx on public.lks_domains (root);
grant select (root, name_servers) on public.lks_domains to authenticated;

drop function if exists public.lks_add_domain(uuid, uuid, text, boolean);
create or replace function public.lks_add_domain(p_owner uuid, p_project uuid, p_host text, p_register boolean, p_root text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.lks_sites; d uuid; last_owner uuid;
begin
  select x.* into s from public.lks_sites x join public.lks_projects p on p.id = x.project_id where x.project_id = p_project and x.owner_id = p_owner and p.deleted_at is null for update of x;
  if s.project_id is null then raise exception 'not_found'; end if;
  if s.plan is distinct from 'dominio' or s.paid_until is null or s.paid_until <= now() then raise exception 'domain_plan_required'; end if;
  if s.status = 'suspenso' then raise exception 'suspended'; end if;
  if exists (select 1 from public.lks_domains where project_id = p_project and host = p_host) then raise exception 'already_done'; end if;
  if (select count(*) from public.lks_domains where project_id = p_project) >= 3 then raise exception 'too_many_domains'; end if;
  -- quem foi o último a provar a posse não precisa provar de novo
  select p.user_id into last_owner from public.lks_audit a left join public.lks_projects p on p.id = a.project_id
    where a.action = 'dominio_verificado' and a.detail->>'raiz' = p_root order by a.id desc limit 1;
  insert into public.lks_domains (project_id, owner_id, site_key, host, needs_registration, expires_at, root, proven)
    values (p_project, p_owner, s.storage_key, p_host, p_register, now() + case when p_register then interval '30 days' else interval '7 days' end, p_root, coalesce(last_owner = p_owner, false)) returning id into d;
  perform public.lks_log(p_owner, 'cliente', p_project, 'dominio_pedido', 'ok', jsonb_build_object('dominio', p_host, 'registrar', p_register));
  return d;
end $$;

-- O domínio registrado é de uma conta só: duas contas não dividem "padaria.com.br", nem com nomes diferentes na frente.
create or replace function public.lks_domain_verified(p_domain uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.lks_domains; other uuid;
begin
  select * into d from public.lks_domains where id = p_domain for update;
  if d.id is null then raise exception 'not_found'; end if;
  if d.status <> 'aguardando_dns' then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('lks-dominio-' || d.root, 0));
  select id into other from public.lks_domains where status <> 'aguardando_dns' and (host = d.host or (root = d.root and owner_id <> d.owner_id)) limit 1;
  if other is not null then return other; end if;
  if not d.proven then raise exception 'not_proven'; end if;
  update public.lks_domains set status = 'emitindo_certificado', verified_at = now(), error_code = null, fails = 0, needs_registration = false where id = d.id;
  perform public.lks_touch_site(d.project_id);
  perform public.lks_log(null, 'sistema', d.project_id, 'dominio_verificado', 'ok', jsonb_build_object('dominio', d.host, 'raiz', d.root));
  return null;
end $$;

create or replace function public.lks_domain_zone(p_domain uuid, p_zone text, p_servers text[], p_proven boolean) returns void
language sql security definer set search_path = '' as $$
  update public.lks_domains set cf_id = coalesce(p_zone, cf_id), name_servers = coalesce(p_servers, name_servers), proven = proven or p_proven where id = p_domain
$$;

-- Três por vez: cada conferência faz várias consultas, e o servidor grátis tem um teto por minuto.
create or replace function public.lks_domains_due() returns setof public.lks_domains
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  for x in select id from public.lks_domains where status = 'aguardando_dns' and expires_at < now() limit 50 loop
    perform public.lks_remove_domain(x, null, null, 'sistema', 'expirou sem verificação');
  end loop;
  return query update public.lks_domains set next_check_at = now() + interval '10 minutes' where id in
    (select id from public.lks_domains where next_check_at <= now() order by next_check_at limit 3 for update skip locked) returning *;
end $$;

create or replace function public.lks_domain_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status <> 'aguardando_dns' then
    insert into public.lks_cleanup (kind, ref) values ('host', jsonb_build_object('site', old.site_key, 'host', old.host, 'rev', coalesce(public.lks_touch_site(old.project_id), 9007199254740991)));
  end if;
  if old.cf_id is not null then insert into public.lks_cleanup (kind, ref) values ('dominio', jsonb_build_object('host', old.host, 'raiz', old.root, 'cf_id', old.cf_id)); end if;
  return null;
end $$;

-- ---------- Fotos: o plano grátis tem 500 MB para todos os sites ----------
create or replace function public.lks_add_asset(p_owner uuid, p_project uuid, p_name text, p_mime text, p_bytes integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k uuid; n bigint; b bigint; t bigint;
begin
  select s.storage_key into k from public.lks_projects p join public.lks_sites s on s.project_id = p.id
    where p.id = p_project and p.user_id = p_owner and p.deleted_at is null for update of p;
  if k is null then raise exception 'not_found'; end if;
  if exists (select 1 from public.lks_assets where project_id = p_project and name = p_name) then return k; end if;
  perform pg_advisory_xact_lock(hashtextextended('lks-fotos-' || p_owner, 0));
  select count(*) filter (where project_id = p_project), coalesce(sum(bytes) filter (where project_id = p_project), 0), coalesce(sum(bytes), 0)
    into n, b, t from public.lks_assets where owner_id = p_owner;
  if n >= 160 or b + p_bytes > 20971520 or t + p_bytes > 62914560 then raise exception 'storage_full'; end if;
  insert into public.lks_assets (project_id, name, owner_id, mime, bytes) values (p_project, p_name, p_owner, p_mime, p_bytes);
  return k;
end $$;

-- ---------- Loja do cliente ----------
create table if not exists public.lks_stores (
  project_id uuid primary key references public.lks_projects(id) on delete cascade,
  owner_id uuid not null,
  open boolean not null default true,
  -- a chave Pix é do lojista: o dinheiro vai direto para ele e nunca passa pela LKS
  pix_key text not null default '' check (char_length(pix_key) <= 77),
  pix_name text not null default '' check (char_length(pix_name) <= 25),
  pix_city text not null default '' check (char_length(pix_city) <= 15),
  delivery boolean not null default false,
  pickup boolean not null default true,
  shipping_cents integer not null default 0 check (shipping_cents between 0 and 1000000),
  note text not null default '' check (char_length(note) <= 400),
  updated_at timestamptz not null default now(),
  check (delivery or pickup)
);
create table if not exists public.lks_products (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.lks_projects(id) on delete cascade,
  owner_id uuid not null,
  name text not null check (char_length(name) between 1 and 100),
  description text not null default '' check (char_length(description) <= 600),
  category text not null default '' check (char_length(category) <= 40),
  price_cents integer not null check (price_cents between 1 and 10000000),
  stock integer check (stock between 0 and 100000), -- vazio: não controla estoque
  photo text check (photo ~ '^[0-9a-f]{64}\.(jpg|png|webp)$'),
  active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lks_products_project_idx on public.lks_products (project_id, position, created_at);
create index if not exists lks_products_owner_idx on public.lks_products (owner_id);
create table if not exists public.lks_shop_orders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.lks_projects(id) on delete cascade,
  owner_id uuid not null,
  code text not null,
  secret text not null default replace(gen_random_uuid()::text, '-', ''), -- só quem comprou consulta o pedido
  request_key uuid not null, -- o mesmo envio repetido não vira dois pedidos
  customer_name text not null check (char_length(customer_name) between 2 and 80),
  customer_phone text not null check (customer_phone ~ '^[0-9]{10,13}$'),
  address text not null default '' check (char_length(address) <= 300),
  note text not null default '' check (char_length(note) <= 300),
  delivery text not null check (delivery in ('entrega', 'retirada')),
  items_cents integer not null check (items_cents > 0),
  shipping_cents integer not null default 0 check (shipping_cents >= 0),
  total_cents integer not null check (total_cents = items_cents + shipping_cents),
  pix_code text not null default '',
  status text not null default 'aguardando_pagamento' check (status in ('aguardando_pagamento', 'pago', 'preparando', 'enviado', 'entregue', 'cancelado')),
  history jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, request_key), unique (project_id, code)
);
create index if not exists lks_shop_orders_project_idx on public.lks_shop_orders (project_id, created_at desc);
create index if not exists lks_shop_orders_owner_idx on public.lks_shop_orders (owner_id);
create index if not exists lks_shop_orders_wait_idx on public.lks_shop_orders (created_at) where status = 'aguardando_pagamento';
create table if not exists public.lks_shop_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.lks_shop_orders(id) on delete cascade,
  product_id uuid references public.lks_products(id) on delete set null,
  name text not null, -- nome e preço da hora da compra: mudar o produto depois não muda o pedido
  price_cents integer not null,
  quantity integer not null check (quantity between 1 and 99),
  tracked boolean not null default false
);
create index if not exists lks_shop_items_order_idx on public.lks_shop_items (order_id);
create index if not exists lks_shop_items_product_idx on public.lks_shop_items (product_id);

create or replace function public.lks_store_save(p_owner uuid, p_project uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.lks_projects where id = p_project and user_id = p_owner and deleted_at is null) then raise exception 'not_found'; end if;
  insert into public.lks_stores (project_id, owner_id, open, pix_key, pix_name, pix_city, delivery, pickup, shipping_cents, note)
    values (p_project, p_owner, (p_data->>'open')::boolean, p_data->>'pix_key', p_data->>'pix_name', p_data->>'pix_city', (p_data->>'delivery')::boolean, (p_data->>'pickup')::boolean, (p_data->>'shipping_cents')::integer, p_data->>'note')
  on conflict (project_id) do update set open = excluded.open, pix_key = excluded.pix_key, pix_name = excluded.pix_name, pix_city = excluded.pix_city, delivery = excluded.delivery,
    pickup = excluded.pickup, shipping_cents = excluded.shipping_cents, note = excluded.note, updated_at = now();
end $$;

-- Estoque: a tela manda o número que o lojista viu. Se uma venda mudou o estoque nesse meio tempo, o banco recusa em vez de apagar a venda.
create or replace function public.lks_product_save(p_owner uuid, p_project uuid, p_product uuid, p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare x public.lks_products; made uuid;
begin
  perform 1 from public.lks_projects where id = p_project and user_id = p_owner and deleted_at is null for update;
  if not found then raise exception 'not_found'; end if;
  if p_data->>'photo' is not null and not exists (select 1 from public.lks_assets where project_id = p_project and name = p_data->>'photo') then raise exception 'photos_not_sent'; end if;
  if p_product is null then
    if (select count(*) from public.lks_products where project_id = p_project) >= 100 then raise exception 'too_many_products'; end if;
    insert into public.lks_products (project_id, owner_id, name, description, category, price_cents, stock, photo, active, position)
      values (p_project, p_owner, p_data->>'name', p_data->>'description', p_data->>'category', (p_data->>'price_cents')::integer, (p_data->>'stock')::integer, p_data->>'photo', (p_data->>'active')::boolean,
        coalesce((select max(position) + 1 from public.lks_products where project_id = p_project), 0)) returning id into made;
    return made;
  end if;
  select * into x from public.lks_products where id = p_product and project_id = p_project for update;
  if x.id is null then raise exception 'product_not_found'; end if;
  if (p_data->>'stock')::integer is distinct from x.stock and (p_data->>'stock_seen')::integer is distinct from x.stock then raise exception 'stock_changed'; end if;
  update public.lks_products set name = p_data->>'name', description = p_data->>'description', category = p_data->>'category', price_cents = (p_data->>'price_cents')::integer,
    stock = (p_data->>'stock')::integer, photo = p_data->>'photo', active = (p_data->>'active')::boolean, updated_at = now() where id = x.id;
  return x.id;
end $$;
create or replace function public.lks_product_delete(p_owner uuid, p_project uuid, p_product uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.lks_products x using public.lks_projects p where x.id = p_product and x.project_id = p_project and p.id = x.project_id and p.user_id = p_owner and p.deleted_at is null;
  if not found then raise exception 'product_not_found'; end if;
end $$;

-- Duplicar: leva fotos, produtos e configuração. Pedidos e estoque são de cada loja, e a cópia nasce fechada.
create or replace function public.lks_copy_shop_and_photos(p_owner uuid, p_from uuid, p_to uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare x record; n jsonb := '[]';
begin
  if (select count(*) from public.lks_projects where id in (p_from, p_to) and user_id = p_owner and deleted_at is null) <> 2 or p_from = p_to then raise exception 'not_found'; end if;
  for x in select name, mime, bytes from public.lks_assets a where a.project_id = p_from and (exists (select 1 from public.lks_products q where q.project_id = p_from and q.photo = a.name)
    or position(a.name in (select project_data::text from public.lks_projects where id = p_from)) > 0) loop
    perform public.lks_add_asset(p_owner, p_to, x.name, x.mime, x.bytes); n := n || to_jsonb(x.name);
  end loop;
  insert into public.lks_products (project_id, owner_id, name, description, category, price_cents, stock, photo, active, position)
    select p_to, p_owner, name, description, category, price_cents, stock, photo, active, position from public.lks_products where project_id = p_from;
  insert into public.lks_stores (project_id, owner_id, open, pix_key, pix_name, pix_city, delivery, pickup, shipping_cents, note)
    select p_to, p_owner, false, pix_key, pix_name, pix_city, delivery, pickup, shipping_cents, note from public.lks_stores where project_id = p_from on conflict do nothing;
  return n;
end $$;

-- O que a vitrine mostra. Só existe enquanto o site está no ar e pago.
create or replace function public.lks_shop_site(p_site uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.project_id from public.lks_sites s join public.lks_projects p on p.id = s.project_id
    where s.storage_key = p_site and p.deleted_at is null and s.live_release is not null and s.status <> 'suspenso'
$$;
create or replace function public.lks_shop_window(p_site uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('open', t.open, 'delivery', t.delivery, 'pickup', t.pickup, 'shipping_cents', t.shipping_cents, 'note', t.note, 'pix', t.pix_key <> '',
    'products', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'description', x.description, 'category', x.category, 'price_cents', x.price_cents, 'photo', x.photo,
      'left', case when x.stock is null then null else least(x.stock, 99) end) order by x.position, x.created_at) from public.lks_products x where x.project_id = t.project_id and x.active), '[]'))
  from public.lks_stores t where t.project_id = public.lks_shop_site(p_site)
$$;

-- Compra: preço, frete e estoque saem do banco. O que o navegador diz é só quais produtos e quantos.
create or replace function public.lks_shop_buy(p_site uuid, p_key uuid, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t public.lks_stores; o public.lks_shop_orders; i record; x public.lks_products; total integer := 0; lines integer; ship integer; c text; way text := p_data->>'delivery';
begin
  select * into t from public.lks_stores where project_id = public.lks_shop_site(p_site) for share;
  if t.project_id is null or not t.open then raise exception 'store_closed'; end if;
  select * into o from public.lks_shop_orders where project_id = t.project_id and request_key = p_key;
  if o.id is not null then return jsonb_build_object('id', o.id, 'code', o.code, 'secret', o.secret, 'total_cents', o.total_cents, 'again', true, 'pix_key', t.pix_key, 'pix_name', t.pix_name, 'pix_city', t.pix_city); end if;
  if not coalesce((way = 'entrega' and t.delivery) or (way = 'retirada' and t.pickup), false) then raise exception 'delivery_invalid'; end if;
  if way = 'entrega' and char_length(p_data->>'address') < 8 then raise exception 'address_required'; end if;
  if (select count(*) from public.lks_shop_orders where project_id = t.project_id and created_at > now() - interval '1 day') >= 300 then raise exception 'store_busy'; end if;
  ship := case when way = 'entrega' then t.shipping_cents else 0 end;
  select count(*) into lines from jsonb_array_elements(p_data->'items');
  if lines not between 1 and 50 or lines <> (select count(distinct e->>'id') from jsonb_array_elements(p_data->'items') e) then raise exception 'cart_invalid'; end if;
  loop -- código curto, fácil de ditar; sem letras que se confundem
    select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, n) % 31), 1), '') into c from (select uuid_send(gen_random_uuid()) b) r, generate_series(0, 5) n;
    exit when not exists (select 1 from public.lks_shop_orders where project_id = t.project_id and code = c);
  end loop;
  insert into public.lks_shop_orders (project_id, owner_id, code, request_key, customer_name, customer_phone, address, note, delivery, items_cents, shipping_cents, total_cents, history)
    values (t.project_id, t.owner_id, c, p_key, p_data->>'name', p_data->>'phone', case when way = 'entrega' then p_data->>'address' else '' end, p_data->>'note', way, 1, ship, 1 + ship,
      jsonb_build_array(jsonb_build_object('status', 'aguardando_pagamento', 'at', now()))) returning * into o;
  -- sempre na mesma ordem: duas compras ao mesmo tempo esperam uma pela outra em vez de travar
  for i in select (e->>'id')::uuid as id, (e->>'q')::integer as q from jsonb_array_elements(p_data->'items') e order by 1 loop
    select * into x from public.lks_products where id = i.id and project_id = t.project_id for update;
    if x.id is null or not x.active then raise exception 'product_gone'; end if;
    if i.q not between 1 and 99 then raise exception 'cart_invalid'; end if;
    if x.stock is not null then
      if x.stock < i.q then raise exception 'out_of_stock' using detail = x.name; end if;
      update public.lks_products set stock = stock - i.q where id = x.id;
    end if;
    insert into public.lks_shop_items (order_id, product_id, name, price_cents, quantity, tracked) values (o.id, x.id, x.name, x.price_cents, i.q, x.stock is not null);
    if total::bigint + x.price_cents::bigint * i.q > 99999999 then raise exception 'cart_invalid'; end if;
    total := total + x.price_cents * i.q;
  end loop;
  update public.lks_shop_orders set items_cents = total, total_cents = total + ship where id = o.id;
  -- até 20 e-mails de pedido por dia em cada loja: o limite grátis de envio é de todos. Na tela aparecem todos.
  if (select count(*) from public.lks_notices where project_id = t.project_id and kind = 'pedido' and created_at > now() - interval '1 day') < 20 then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('pedido:' || o.id, 'pedido', 'cliente', t.project_id, jsonb_build_object('codigo', c, 'centavos', total + ship, 'itens', lines)) on conflict (key) do nothing;
  end if;
  return jsonb_build_object('id', o.id, 'code', c, 'secret', o.secret, 'total_cents', total + ship, 'again', false, 'pix_key', t.pix_key, 'pix_name', t.pix_name, 'pix_city', t.pix_city);
end $$;
create or replace function public.lks_shop_pix(p_order uuid, p_code text) returns void
language sql security definer set search_path = '' as $$ update public.lks_shop_orders set pix_code = p_code where id = p_order and pix_code = '' $$;
create or replace function public.lks_shop_order(p_site uuid, p_code text, p_secret text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('code', o.code, 'status', o.status, 'delivery', o.delivery, 'items_cents', o.items_cents, 'shipping_cents', o.shipping_cents, 'total_cents', o.total_cents, 'created_at', o.created_at, 'history', o.history,
    'pix', case when o.status = 'aguardando_pagamento' then o.pix_code else '' end,
    'items', (select jsonb_agg(jsonb_build_object('name', i.name, 'price_cents', i.price_cents, 'quantity', i.quantity) order by i.id) from public.lks_shop_items i where i.order_id = o.id))
  from public.lks_shop_orders o where o.project_id = public.lks_shop_site(p_site) and o.code = p_code and o.secret = p_secret
$$;

-- Troca de situação. Cancelar devolve os produtos ao estoque, uma vez só: pedido cancelado não muda mais.
create or replace function public.lks_shop_status(p_owner uuid, p_project uuid, p_order uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.lks_shop_orders; steps text[] := array['aguardando_pagamento', 'pago', 'preparando', 'enviado', 'entregue'];
begin
  select * into o from public.lks_shop_orders where id = p_order and project_id = p_project and (p_owner is null or owner_id = p_owner) for update;
  if o.id is null then raise exception 'order_not_found'; end if;
  if o.status = p_status then return; end if;
  if o.status in ('cancelado', 'entregue') or not (p_status = 'cancelado' or coalesce(array_position(steps, p_status) > array_position(steps, o.status), false)) then raise exception 'status_invalid'; end if;
  if p_status = 'cancelado' then
    update public.lks_products x set stock = least(100000, x.stock + i.q) from (select product_id, sum(quantity) q from public.lks_shop_items where order_id = o.id and tracked group by product_id) i where x.id = i.product_id and x.stock is not null;
  end if;
  update public.lks_shop_orders set status = p_status, updated_at = now(), history = history || jsonb_build_object('status', p_status, 'at', now(), 'by', case when p_owner is null then 'sistema' else 'loja' end) where id = o.id;
end $$;
-- Pedido sem pagamento confirmado por 3 dias é cancelado sozinho e devolve o estoque.
create or replace function public.lks_shop_expire() returns integer
language plpgsql security definer set search_path = '' as $$
declare o record; n integer := 0;
begin
  for o in select id, project_id from public.lks_shop_orders where status = 'aguardando_pagamento' and created_at < now() - interval '3 days' order by created_at limit 200 loop
    perform public.lks_shop_status(null, o.project_id, o.id, 'cancelado'); n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- E-mail: o cliente recebe a confirmação de cada pagamento ----------
create or replace function public.lks_notice_paid() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.action = 'pagamento_aprovado' and new.result = 'liberado' and new.project_id is not null then
    insert into public.lks_notices (key, kind, audience, project_id, detail) values ('pago:' || new.id, 'pago', 'cliente', new.project_id, new.detail) on conflict (key) do nothing;
  end if;
  return null;
exception when others then
  raise warning 'aviso de pagamento não criado: %', sqlerrm;
  return null;
end $$;
drop trigger if exists lks_notice_paid on public.lks_audit;
create trigger lks_notice_paid after insert on public.lks_audit for each row execute function public.lks_notice_paid();

-- Pedidos de loja saem por último: nunca atrasam um aviso de pagamento ou de site no ar.
create or replace function public.lks_notices_next() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare out jsonb;
begin
  delete from public.lks_notices where created_at < now() - interval '60 days';
  with x as (update public.lks_notices set attempts = attempts + 1, next_at = now() + make_interval(mins => 5 * (2 ^ attempts)::integer)
    where id in (select id from public.lks_notices where status = 'pendente' and next_at <= now() and created_at > now() - interval '1 day' order by kind = 'pedido', id limit 10 for update skip locked) returning *)
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'audience', x.audience, 'attempts', x.attempts, 'detail', x.detail, 'project_id', x.project_id, 'title', p.title, 'slug', s.slug, 'plan', s.plan, 'paid_until', s.paid_until, 'live', s.live_release is not null,
      'to', case x.audience when 'cliente' then (select jsonb_agg(coalesce(a.contact_email, u.email)) from auth.users u left join public.lks_accounts a on a.user_id = u.id where u.id = s.owner_id and u.email is not null)
        else (select jsonb_agg(u.email) from public.lks_admins a join auth.users u on u.id = a.user_id where a.role = 'proprietario') end) order by x.id), '[]')
    into out from x left join public.lks_projects p on p.id = x.project_id left join public.lks_sites s on s.project_id = x.project_id;
  return out;
end $$;

-- Na tela o pagamento já aparece pelo próprio pedido (lks_inbox_from_order): aqui ele só vira e-mail. Quem desligou os e-mails da loja vê os pedidos na conta.
create or replace function public.lks_inbox_from_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who uuid; name text; off text[];
begin
  if new.audience <> 'cliente' or new.kind = 'pago' then return new; end if;
  select user_id, title into who, name from public.lks_projects where id = new.project_id;
  if who is null then return new; end if;
  insert into public.lks_inbox (user_id, key, kind, project_id, title, detail) values (who, new.key, new.kind, new.project_id, name, new.detail) on conflict (user_id, key) do nothing;
  select mail_off into off from public.lks_accounts where user_id = who;
  if (new.kind in ('no_ar', 'voltou') and 'sites' = any(off)) or (new.kind = 'dominio_ativo' and 'dominios' = any(off)) or (new.kind = 'pedido' and 'loja' = any(off)) then return null; end if;
  return new;
exception when others then
  raise warning 'aviso na tela não criado: %', sqlerrm;
  return new;
end $$;

-- Foto de produto não é "foto sem uso"
create or replace function public.lks_unused_assets() returns table (project_id uuid, name text, site uuid)
language sql security definer set search_path = '' as $$
  delete from public.lks_assets a using public.lks_sites s
  where s.project_id = a.project_id and (a.project_id, a.name) in (select b.project_id, b.name from public.lks_assets b where b.created_at < now() - interval '30 days'
    and not exists (select 1 from public.lks_products x where x.project_id = b.project_id and x.photo = b.name)
    and not exists (select 1 from public.lks_project_versions v where v.project_id = b.project_id and position(b.name in v.project_data::text) > 0) limit 50)
  returning a.project_id, a.name, s.storage_key
$$;

-- ---------- Consumo dos serviços grátis, para o painel ----------
create or replace function public.lks_free_usage() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('banco_bytes', pg_database_size(current_database()), 'contas', (select count(*) from auth.users),
    'emails_hoje', (select count(*) from public.lks_notices where sent_at > now() - interval '1 day'), 'emails_mes', (select count(*) from public.lks_notices where sent_at > now() - interval '30 days'),
    'acessos_hoje', (select coalesce(sum(requests), 0) from public.lks_usage_daily where day = (now() at time zone 'utc')::date),
    'sites', (select count(*) from public.lks_sites where live_release is not null), 'dominios', (select count(distinct root) from public.lks_domains where status <> 'aguardando_dns'),
    'lojas', (select count(*) from public.lks_stores), 'pedidos_mes', (select count(*) from public.lks_shop_orders where created_at > now() - interval '30 days'))
$$;

-- ---------- Permissões ----------
do $$ declare t text; begin
  foreach t in array array['lks_stores', 'lks_products', 'lks_shop_orders'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = owner_id)', t || '_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_etapas', t);
    execute format('create policy %I on public.%I as restrictive for all to authenticated using (public.lks_second_step((select auth.uid())))', t || '_etapas', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
alter table public.lks_shop_items enable row level security;
drop policy if exists lks_shop_items_own on public.lks_shop_items;
create policy lks_shop_items_own on public.lks_shop_items for select to authenticated using (exists (select 1 from public.lks_shop_orders o where o.id = order_id and o.owner_id = (select auth.uid())));
revoke all on public.lks_shop_items from anon, authenticated;
grant select on public.lks_shop_items to authenticated;
grant select, insert, update, delete on public.lks_shop_items to service_role;
-- a chave de consulta do comprador não sai pela conta do lojista
revoke select on public.lks_shop_orders from authenticated;
grant select (id, project_id, owner_id, code, customer_name, customer_phone, address, note, delivery, items_cents, shipping_cents, total_cents, status, history, created_at, updated_at) on public.lks_shop_orders to authenticated;

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'lks\_shop\_%' or p.proname in ('lks_add_domain', 'lks_domain_verified', 'lks_domain_zone', 'lks_domain_gone', 'lks_domains_due', 'lks_add_asset',
    'lks_store_save', 'lks_product_save', 'lks_product_delete', 'lks_copy_shop_and_photos', 'lks_notice_paid', 'lks_free_usage', 'lks_inbox_from_notice', 'lks_notices_next', 'lks_unused_assets')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
