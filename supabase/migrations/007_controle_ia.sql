-- LKS Digital Studio | Plataforma, parte 6: controle do uso e do gasto com inteligência artificial.
-- Só acrescenta: não apaga tabelas nem linhas. Pode ser aplicada de novo sem efeito.
--
-- Como protege: antes de cada chamada paga, o servidor reserva aqui o valor máximo dela. A reserva é feita com uma trava única,
-- então duas chamadas ao mesmo tempo nunca passam juntas pelo último centavo. Depois da resposta, a reserva vira o valor real.
-- Se o servidor cair no meio, a reserva vence em 3 minutos e conta pelo valor máximo: na dúvida, o dinheiro é dado como gasto.
begin;

-- ---------- Orçamento: uma linha só, que o proprietário muda pelo painel ----------
create table if not exists public.lks_ai_config (
  one boolean primary key default true check (one),
  enabled boolean not null default true,                 -- false: ninguém usa a IA
  month_usd numeric(10, 4) not null default 5 check (month_usd between 0 and 10000),
  day_usd numeric(10, 4) not null default 1 check (day_usd between 0 and 10000),
  visitor_percent integer not null default 60 check (visitor_percent between 0 and 100), -- quanto do orçamento quem não tem conta pode usar
  user_month_usd numeric(10, 4) not null default 0.5 check (user_month_usd >= 0),
  project_month_usd numeric(10, 4) not null default 0.3 check (project_month_usd >= 0),
  visitor_day_usd numeric(10, 4) not null default 0.15 check (visitor_day_usd >= 0),      -- por endereço de internet, em 24 horas
  max_open integer not null default 20 check (max_open between 1 and 500),                -- pedidos ao mesmo tempo, somando todos
  strikes integer not null default 30 check (strikes between 5 and 10000),                -- recusas em 1 hora que levam ao bloqueio
  ban_minutes integer not null default 60 check (ban_minutes between 1 and 10080),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.lks_ai_config default values on conflict do nothing;

-- ---------- Um pedido do cliente. Pode usar a IA mais de uma vez ----------
create table if not exists public.lks_ai_ops (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind ~ '^[a-z]{2,20}$'),
  key text,                                              -- resumo do pedido: reconhece a repetição
  user_id uuid references auth.users (id) on delete set null,
  project_id uuid references public.lks_projects (id) on delete set null,
  session text,                                          -- visita assinada pelo servidor, sem dado pessoal
  ip text not null,                                      -- código do endereço de internet, nunca o endereço
  status text not null default 'aberta' check (status in ('aberta', 'concluida', 'falhou', 'expirada')),
  error_code text,
  result jsonb,                                          -- fica 15 minutos, para a repetição não ser paga de novo
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists lks_ai_ops_user_idx on public.lks_ai_ops (user_id, created_at) where user_id is not null;
create index if not exists lks_ai_ops_project_idx on public.lks_ai_ops (project_id, created_at) where project_id is not null;
create index if not exists lks_ai_ops_session_idx on public.lks_ai_ops (session, created_at) where session is not null;
create index if not exists lks_ai_ops_ip_idx on public.lks_ai_ops (ip, created_at);
create index if not exists lks_ai_ops_open_idx on public.lks_ai_ops (created_at) where status = 'aberta';
create index if not exists lks_ai_ops_result_idx on public.lks_ai_ops (finished_at) where result is not null;
create index if not exists lks_ai_ops_key_idx on public.lks_ai_ops (key, created_at) where key is not null;

-- ---------- Uma chamada à Anthropic ----------
create table if not exists public.lks_ai_calls (
  id uuid primary key default gen_random_uuid(),
  op_id uuid not null references public.lks_ai_ops (id) on delete cascade,
  label text not null,
  model text not null,
  status text not null default 'reservada' check (status in ('reservada', 'concluida', 'recusada', 'sem_resposta')),
  reserved_usd numeric(12, 6) not null check (reserved_usd >= 0), -- estimativa máxima, feita antes
  input_tokens integer,                                  -- informados pela Anthropic
  output_tokens integer,
  usd numeric(12, 6),                                    -- o que entrou no orçamento
  measured boolean not null default false,               -- true: tokens informados pela Anthropic; false: ficou a estimativa
  provider_status integer,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists lks_ai_calls_op_idx on public.lks_ai_calls (op_id);
create index if not exists lks_ai_calls_open_idx on public.lks_ai_calls (created_at) where status = 'reservada';
create index if not exists lks_ai_calls_date_idx on public.lks_ai_calls (created_at desc);

-- Total por dia (horário de Brasília). estimated_usd é a parte que não veio de tokens informados.
create table if not exists public.lks_ai_totals (
  day date primary key, usd numeric(12, 6) not null default 0, visitor_usd numeric(12, 6) not null default 0, estimated_usd numeric(12, 6) not null default 0
);
insert into public.lks_ai_totals (day, usd) select day, sum(usd) from public.lks_ai_daily group by day on conflict (day) do nothing;
-- Quantas vezes cada limite segurou alguém
create table if not exists public.lks_ai_blocks (day date not null, reason text not null, hits integer not null default 0, primary key (day, reason));
-- Quem insiste depois de recusado fica bloqueado por um tempo
create table if not exists public.lks_ai_bans (who text primary key, hits integer not null default 1, since timestamptz not null default now(), until timestamptz);

-- ---------- Partes internas ----------
create or replace function public.lks_ai_day(p_at timestamptz default now()) returns date
language sql stable set search_path = '' as $$ select (p_at at time zone 'America/Sao_Paulo')::date $$;

create or replace function public.lks_ai_add(p_op uuid, p_label text, p_day date, p_calls integer, p_input integer, p_output integer, p_usd numeric, p_estimated numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare visitor boolean := (select user_id is null from public.lks_ai_ops where id = p_op);
begin
  insert into public.lks_ai_totals as t (day, usd, visitor_usd, estimated_usd) values (p_day, p_usd, case when visitor then p_usd else 0 end, p_estimated)
  on conflict (day) do update set usd = t.usd + excluded.usd, visitor_usd = t.visitor_usd + excluded.visitor_usd, estimated_usd = t.estimated_usd + excluded.estimated_usd;
  insert into public.lks_ai_daily as a (day, label, calls, input_tokens, output_tokens, usd) values (p_day, left(p_label, 40), p_calls, p_input, p_output, p_usd)
  on conflict (day, label) do update set calls = a.calls + excluded.calls, input_tokens = a.input_tokens + excluded.input_tokens, output_tokens = a.output_tokens + excluded.output_tokens, usd = a.usd + excluded.usd;
end $$;

-- Reserva esquecida conta pelo valor máximo; pedido esquecido é encerrado; resposta guardada some.
create or replace function public.lks_ai_expire() returns void
language plpgsql security definer set search_path = '' as $$
declare c public.lks_ai_calls;
begin
  for c in update public.lks_ai_calls set status = 'sem_resposta', usd = reserved_usd, finished_at = now()
    where status = 'reservada' and created_at < now() - interval '3 minutes' returning * loop
    perform public.lks_ai_add(c.op_id, c.label, public.lks_ai_day(c.created_at), 1, 0, 0, c.usd, c.usd);
  end loop;
  update public.lks_ai_ops set status = 'expirada', finished_at = now() where status = 'aberta' and created_at < now() - interval '3 minutes';
  update public.lks_ai_ops set result = null where result is not null and finished_at < now() - interval '15 minutes';
end $$;

create or replace function public.lks_ai_refuse(p_state text, p_scope text default null, p_value text default null, p_retry integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.lks_ai_config;
begin
  insert into public.lks_ai_blocks as b (day, reason, hits) values (public.lks_ai_day(), left(p_state || coalesce('_' || p_scope, ''), 60), 1) on conflict (day, reason) do update set hits = b.hits + 1;
  if p_value is not null then
    select * into c from public.lks_ai_config;
    insert into public.lks_ai_bans as b (who) values (p_scope || ':' || p_value)
    on conflict (who) do update set
      hits = case when b.since < now() - interval '1 hour' then 1 else b.hits + 1 end,
      since = case when b.since < now() - interval '1 hour' then now() else b.since end,
      until = case when b.since >= now() - interval '1 hour' and b.hits + 1 >= c.strikes then now() + make_interval(mins => c.ban_minutes) else b.until end;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('state', p_state, 'scope', p_scope, 'retry_after', case when p_retry is not null then greatest(p_retry, 1) end));
end $$;

-- ---------- Abrir um pedido: quem é, repetição, simultâneos e quantidade ----------
-- p_rules: [{"scope":"ip|session|user|project","kinds":["site"],"seconds":60,"max":3}], sempre escritas pelo servidor.
create or replace function public.lks_ai_begin(p_kind text, p_key text, p_user uuid, p_project uuid, p_session text, p_ip text, p_rules jsonb, p_open jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cfg public.lks_ai_config; o public.lks_ai_ops; r record; val text; n integer; oldest timestamptz; ban record;
begin
  if coalesce(p_ip, '') = '' or p_rules is null or jsonb_array_length(p_rules) = 0 then raise exception 'invalid_request'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lks-ia', 0));
  perform public.lks_ai_expire();
  select * into strict cfg from public.lks_ai_config;
  if not cfg.enabled then return public.lks_ai_refuse('pausada'); end if;
  -- só vale o projeto que é mesmo da conta
  if p_user is null or not exists (select 1 from public.lks_projects where id = p_project and user_id = p_user) then p_project := null; end if;

  if p_key is not null then
    select * into o from public.lks_ai_ops where key = p_key and created_at > now() - interval '20 minutes' order by created_at desc limit 1;
    if o.status = 'aberta' then return jsonb_build_object('state', 'em_andamento', 'retry_after', 4); end if;
    if o.status = 'concluida' and o.result is not null then return jsonb_build_object('state', 'pronta', 'result', o.result); end if;
  end if;

  -- o bloqueio de um endereço de internet não atinge quem entrou na conta: muita gente divide o mesmo endereço no celular
  select who, until into ban from public.lks_ai_bans where until > now()
    and who = any (case when p_user is null then array['ip:' || p_ip, 'session:' || coalesce(p_session, '')] else array['user:' || p_user] end) order by until desc limit 1;
  if found then return public.lks_ai_refuse('bloqueado', null, null, extract(epoch from ban.until - now())::integer); end if;

  if (select count(*) from public.lks_ai_ops where status = 'aberta') >= cfg.max_open then return public.lks_ai_refuse('lotada', null, null, 15); end if;
  for r in select key as scope, value::integer as max from jsonb_each_text(p_open) loop
    val := case r.scope when 'ip' then p_ip when 'session' then p_session when 'user' then p_user::text else null end;
    continue when val is null;
    execute format('select count(*) from public.lks_ai_ops where status = ''aberta'' and %I = %L', case r.scope when 'user' then 'user_id' else r.scope end, val) into n;
    if n >= r.max then return public.lks_ai_refuse('simultaneas', r.scope, val, 10); end if;
  end loop;

  for r in select * from jsonb_to_recordset(p_rules) as x(scope text, kinds jsonb, seconds integer, max integer) loop
    if r.scope not in ('ip', 'session', 'user', 'project') or r.seconds is null or r.max is null then raise exception 'invalid_request'; end if;
    val := case r.scope when 'ip' then p_ip when 'session' then p_session when 'user' then p_user::text when 'project' then p_project::text end;
    continue when val is null;
    execute format('select count(*), min(created_at) from public.lks_ai_ops where %I = %L and created_at > now() - make_interval(secs => %s) and kind in (select jsonb_array_elements_text(%L::jsonb))',
      case r.scope when 'user' then 'user_id' when 'project' then 'project_id' else r.scope end, val, r.seconds, r.kinds) into n, oldest;
    if n >= r.max then
      return public.lks_ai_refuse('limite', r.scope, case when r.scope <> 'project' then val end, (r.seconds - extract(epoch from now() - oldest))::integer) || jsonb_build_object('window', r.seconds);
    end if;
  end loop;

  insert into public.lks_ai_ops (kind, key, user_id, project_id, session, ip) values (p_kind, p_key, p_user, p_project, p_session, p_ip) returning * into o;
  return jsonb_build_object('state', 'ok', 'op', o.id);
end $$;

-- ---------- Reservar o valor máximo de uma chamada ----------
create or replace function public.lks_ai_reserve(p_op uuid, p_label text, p_model text, p_usd numeric, p_month_cap numeric default null, p_day_cap numeric default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cfg public.lks_ai_config; o public.lks_ai_ops; today date := public.lks_ai_day(); first date := date_trunc('month', today)::date; since timestamptz := first::timestamp at time zone 'America/Sao_Paulo';
  month_max numeric; day_max numeric; t record; h record; used numeric; call uuid;
begin
  if p_usd is null or p_usd < 0 or p_usd = 'NaN' then raise exception 'invalid_request'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lks-ia', 0));
  perform public.lks_ai_expire();
  select * into strict cfg from public.lks_ai_config;
  if not cfg.enabled then return public.lks_ai_refuse('pausada'); end if;
  select * into o from public.lks_ai_ops where id = p_op and status = 'aberta';
  if not found then return public.lks_ai_refuse('encerrada'); end if;
  month_max := least(cfg.month_usd, p_month_cap); day_max := least(cfg.day_usd, p_day_cap); -- o servidor pode apertar, nunca afrouxar

  select coalesce(sum(usd), 0) as month, coalesce(sum(visitor_usd), 0) as visitors, coalesce(sum(usd) filter (where day = today), 0) as day, coalesce(sum(visitor_usd) filter (where day = today), 0) as visitors_day
    into t from public.lks_ai_totals where day >= first;
  select coalesce(sum(c.reserved_usd), 0) as total, coalesce(sum(c.reserved_usd) filter (where x.user_id is null), 0) as visitors
    into h from public.lks_ai_calls c join public.lks_ai_ops x on x.id = c.op_id where c.status = 'reservada';
  if t.month + h.total + p_usd > month_max then return public.lks_ai_refuse('orcamento_mes'); end if;
  if t.day + h.total + p_usd > day_max then return public.lks_ai_refuse('orcamento_dia'); end if;

  if o.user_id is null then
    if t.visitors + h.visitors + p_usd > month_max * cfg.visitor_percent / 100 or t.visitors_day + h.visitors + p_usd > day_max * cfg.visitor_percent / 100 then return public.lks_ai_refuse('orcamento_visitantes'); end if;
    select coalesce(sum(coalesce(c.usd, c.reserved_usd)), 0) into used from public.lks_ai_ops x join public.lks_ai_calls c on c.op_id = x.id where x.ip = o.ip and x.user_id is null and x.created_at > now() - interval '1 day';
    if used + p_usd > cfg.visitor_day_usd then return public.lks_ai_refuse('gasto_origem'); end if;
  else
    select coalesce(sum(coalesce(c.usd, c.reserved_usd)), 0) into used from public.lks_ai_ops x join public.lks_ai_calls c on c.op_id = x.id where x.user_id = o.user_id and x.created_at >= since;
    if used + p_usd > cfg.user_month_usd then return public.lks_ai_refuse('gasto_conta'); end if;
    if o.project_id is not null then
      select coalesce(sum(coalesce(c.usd, c.reserved_usd)), 0) into used from public.lks_ai_ops x join public.lks_ai_calls c on c.op_id = x.id where x.project_id = o.project_id and x.created_at >= since;
      if used + p_usd > cfg.project_month_usd then return public.lks_ai_refuse('gasto_projeto'); end if;
    end if;
  end if;
  insert into public.lks_ai_calls (op_id, label, model, reserved_usd) values (o.id, left(p_label, 40), left(p_model, 80), p_usd) returning id into call;
  return jsonb_build_object('state', 'ok', 'call', call);
end $$;

-- ---------- Trocar a reserva pelo valor real ----------
-- p_input nulo em uma resposta boa: a Anthropic não informou os tokens, então fica a estimativa.
create or replace function public.lks_ai_settle(p_call uuid, p_status text, p_input integer default null, p_output integer default null, p_usd numeric default null, p_http integer default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare c public.lks_ai_calls; final numeric; known boolean; before numeric := 0; guess numeric := 0; late boolean;
begin
  if p_status not in ('concluida', 'recusada', 'sem_resposta') or p_input < 0 or p_output < 0 or p_usd < 0 then raise exception 'invalid_request'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lks-ia', 0));
  select * into c from public.lks_ai_calls where id = p_call for update;
  -- resposta que chegou depois de a reserva vencer: a estimativa é corrigida
  late := c.status = 'sem_resposta' and not c.measured and p_status <> 'sem_resposta';
  if not found or not (c.status = 'reservada' or late) then return false; end if;
  known := p_status = 'recusada' or (p_status = 'concluida' and p_input is not null and p_usd is not null);
  final := case when p_status = 'recusada' then 0 when known then p_usd else c.reserved_usd end;
  if late then before := c.usd; end if;
  if not known then guess := final; end if;
  update public.lks_ai_calls set status = p_status, input_tokens = p_input, output_tokens = p_output, usd = final, measured = known, provider_status = p_http, finished_at = now() where id = p_call;
  perform public.lks_ai_add(c.op_id, c.label, public.lks_ai_day(c.created_at), case when late then 0 else 1 end, coalesce(p_input, 0), coalesce(p_output, 0), final - before, guess - before);
  return true;
end $$;

-- ---------- Encerrar o pedido ----------
create or replace function public.lks_ai_finish(p_op uuid, p_ok boolean, p_error text default null, p_result jsonb default null) returns void
language sql security definer set search_path = '' as $$
  update public.lks_ai_ops set status = case when p_ok then 'concluida' else 'falhou' end, error_code = left(p_error, 60), finished_at = now(),
    result = case when p_ok and key is not null and pg_column_size(p_result) < 400000 then p_result end
  where id = p_op and status in ('aberta', 'expirada')
$$;

-- ---------- Painel ----------
create or replace function public.lks_ai_report() returns jsonb
language sql stable security definer set search_path = '' as $$
  with m as (select date_trunc('month', public.lks_ai_day())::date as first, public.lks_ai_day() as today),
  x as (select o.user_id, o.project_id, o.ip, o.status as op_status, c.*, coalesce(c.usd, c.reserved_usd) as cost from public.lks_ai_calls c join public.lks_ai_ops o on o.id = c.op_id, m
    where c.created_at >= m.first::timestamp at time zone 'America/Sao_Paulo')
  select jsonb_build_object(
    'config', (select to_jsonb(c) - 'one' from public.lks_ai_config c),
    'mes_usd', (select coalesce(sum(t.usd), 0) from public.lks_ai_totals t, m where t.day >= m.first),
    'visitantes_usd', (select coalesce(sum(t.visitor_usd), 0) from public.lks_ai_totals t, m where t.day >= m.first),
    'estimado_usd', (select coalesce(sum(t.estimated_usd), 0) from public.lks_ai_totals t, m where t.day >= m.first),
    'hoje_usd', (select coalesce(sum(t.usd), 0) from public.lks_ai_totals t, m where t.day = m.today),
    'reservado_usd', (select coalesce(sum(reserved_usd), 0) from public.lks_ai_calls where status = 'reservada'),
    'por_tipo', (select coalesce(jsonb_agg(jsonb_build_object('tipo', label, 'chamadas', calls, 'entrada', i, 'saida', o, 'usd', usd) order by usd desc), '[]')
      from (select label, sum(calls) calls, sum(input_tokens) i, sum(output_tokens) o, sum(usd) usd from public.lks_ai_daily d, m where d.day >= m.first group by label) q),
    'contas', (select coalesce(jsonb_agg(jsonb_build_object('email', u.email, 'chamadas', q.n, 'usd', q.usd) order by q.usd desc), '[]')
      from (select user_id, count(*) n, sum(cost) usd from x where user_id is not null group by user_id order by 3 desc limit 10) q join auth.users u on u.id = q.user_id),
    'projetos', (select coalesce(jsonb_agg(jsonb_build_object('id', q.project_id, 'titulo', p.title, 'chamadas', q.n, 'usd', q.usd) order by q.usd desc), '[]')
      from (select project_id, count(*) n, sum(cost) usd from x where project_id is not null group by project_id order by 3 desc limit 10) q join public.lks_projects p on p.id = q.project_id),
    'recusas', (select coalesce(jsonb_agg(jsonb_build_object('motivo', reason, 'vezes', n) order by n desc), '[]') from (select reason, sum(hits) n from public.lks_ai_blocks b, m where b.day >= m.first group by reason) q),
    'bloqueados', (select coalesce(jsonb_agg(jsonb_build_object('quem', b.who, 'conta', u.email, 'ate', b.until, 'recusas', b.hits) order by b.until desc), '[]')
      from public.lks_ai_bans b left join auth.users u on b.who = 'user:' || u.id where b.until > now()),
    'ultimas', (select coalesce(jsonb_agg(jsonb_build_object('quando', q.created_at, 'tipo', q.label, 'modelo', q.model, 'situacao', q.status, 'entrada', q.input_tokens, 'saida', q.output_tokens, 'estimado_usd', q.reserved_usd, 'usd', q.usd, 'medido', q.measured,
        'conta', u.email, 'projeto', q.project_id) order by q.created_at desc), '[]') from (select * from x order by created_at desc limit 25) q left join auth.users u on u.id = q.user_id))
$$;

create or replace function public.lks_ai_set(p_actor uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare old jsonb; new jsonb;
begin
  if not exists (select 1 from public.lks_admins where user_id = p_actor and role = 'proprietario') then raise exception 'role_denied'; end if;
  perform pg_advisory_xact_lock(hashtextextended('lks-ia', 0));
  select to_jsonb(c) - 'one' - 'updated_at' - 'updated_by' into old from public.lks_ai_config c;
  update public.lks_ai_config set enabled = coalesce((p->>'enabled')::boolean, enabled), month_usd = coalesce((p->>'month_usd')::numeric, month_usd), day_usd = coalesce((p->>'day_usd')::numeric, day_usd),
    visitor_percent = coalesce((p->>'visitor_percent')::integer, visitor_percent), user_month_usd = coalesce((p->>'user_month_usd')::numeric, user_month_usd),
    project_month_usd = coalesce((p->>'project_month_usd')::numeric, project_month_usd), visitor_day_usd = coalesce((p->>'visitor_day_usd')::numeric, visitor_day_usd), updated_at = now(), updated_by = p_actor
    where one; -- o Supabase recusa update sem where
  select to_jsonb(c) - 'one' - 'updated_at' - 'updated_by' into new from public.lks_ai_config c;
  perform public.lks_log(p_actor, 'equipe', null, 'ia_orcamento', 'ok', jsonb_build_object('antes', old, 'depois', new));
exception when check_violation or invalid_text_representation or numeric_value_out_of_range then raise exception 'invalid_request';
end $$;
create or replace function public.lks_ai_unban(p_actor uuid, p_who text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.lks_admins where user_id = p_actor and role in ('proprietario', 'equipe')) then raise exception 'role_denied'; end if;
  delete from public.lks_ai_bans where who = p_who;
  if not found then raise exception 'already_done'; end if;
  perform public.lks_log(p_actor, 'equipe', null, 'ia_desbloqueio', 'ok', jsonb_build_object('quem', left(p_who, 80)));
end $$;

-- A faxina de hora em hora também cuida do registro da IA: o detalhe fica 100 dias; os totais por dia ficam para sempre.
create or replace function public.lks_housekeeping() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare gone integer;
begin
  with x as (delete from public.lks_projects where id in (select id from public.lks_projects where deleted_at < now() - interval '30 days' limit 50) returning 1) select count(*) into gone from x;
  delete from public.lks_rate where started_at < now() - interval '2 days';
  delete from public.lks_slug_hold where until < now();
  perform pg_advisory_xact_lock(hashtextextended('lks-ia', 0));
  perform public.lks_ai_expire();
  delete from public.lks_ai_ops where created_at < now() - interval '100 days';
  delete from public.lks_ai_bans where since < now() - interval '2 days' and coalesce(until, now() - interval '1 day') < now();
  return jsonb_build_object('projetos', gone);
end $$;

-- ---------- Permissões: só o servidor, e só pelas funções ----------
alter table public.lks_ai_config enable row level security;
alter table public.lks_ai_ops enable row level security;
alter table public.lks_ai_calls enable row level security;
alter table public.lks_ai_totals enable row level security;
alter table public.lks_ai_blocks enable row level security;
alter table public.lks_ai_bans enable row level security;
revoke all on public.lks_ai_config, public.lks_ai_ops, public.lks_ai_calls, public.lks_ai_totals, public.lks_ai_blocks, public.lks_ai_bans from anon, authenticated, service_role;
grant select on public.lks_ai_config, public.lks_ai_ops, public.lks_ai_calls, public.lks_ai_totals, public.lks_ai_blocks, public.lks_ai_bans to service_role;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and (p.proname like 'lks\_ai\_%' or p.proname = 'lks_housekeeping') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
commit;
