-- Cópia do esquema que está no Supabase da LKS em dezembro de 2026 (consultado só para leitura).
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, display_name text, avatar_url text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint profiles_display_name_length check (display_name is null or char_length(display_name) between 1 and 80));
create table public.lks_projects (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
  title text not null, tagline text not null default '', theme text not null check (theme in ('dark', 'light', 'minimal')), project_data jsonb not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index lks_projects_user_idx on public.lks_projects (user_id);
create table public.lks_project_versions (id uuid primary key default gen_random_uuid(), project_id uuid not null references public.lks_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade, version_number integer not null check (version_number > 0), project_data jsonb not null,
  created_at timestamptz not null default now(), unique (project_id, version_number));
create index lks_versions_project_idx on public.lks_project_versions (project_id, version_number desc);
create function public.set_profile_updated_at() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin insert into public.profiles (id, display_name) values (new.id, nullif(trim(new.raw_user_meta_data ->> 'display_name'), '')) on conflict (id) do nothing; return new; end $$;
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_profile_updated_at();
create trigger on_auth_user_created_profile after insert on auth.users for each row execute function public.handle_new_user();
alter table public.profiles enable row level security;
alter table public.lks_projects enable row level security;
alter table public.lks_project_versions enable row level security;
create policy "Users manage own projects" on public.lks_projects for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users delete own versions" on public.lks_project_versions for delete to authenticated using (auth.uid() = user_id);
create policy "Users read own versions" on public.lks_project_versions for select to authenticated using (auth.uid() = user_id);
create policy "Users create own versions" on public.lks_project_versions for insert to authenticated
  with check (auth.uid() = user_id and exists (select 1 from public.lks_projects p where p.id = project_id and p.user_id = auth.uid()));
create policy profile_select_own on public.profiles for select to authenticated using (auth.uid() = id);
create policy profile_insert_own on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy profile_update_own on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
grant select, insert, update, delete on public.lks_projects to authenticated;
grant select, insert, delete on public.lks_project_versions to authenticated;
grant select, insert, update on public.profiles to authenticated;
