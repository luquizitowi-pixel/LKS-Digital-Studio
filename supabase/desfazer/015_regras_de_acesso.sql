-- LKS Digital Studio: regras de acesso volta à escrita anterior à 015.
-- Também não muda quem vê o quê.
begin;
drop policy if exists "Users create own versions" on public.lks_project_versions;
create policy "Users create own versions" on public.lks_project_versions for insert to authenticated
  with check (auth.uid() = user_id and exists (select 1 from public.lks_projects p where p.id = lks_project_versions.project_id and p.user_id = auth.uid()));
drop policy if exists "Users delete own versions" on public.lks_project_versions;
create policy "Users delete own versions" on public.lks_project_versions for delete to authenticated using (auth.uid() = user_id);
drop policy if exists "Users read own versions" on public.lks_project_versions;
create policy "Users read own versions" on public.lks_project_versions for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users manage own projects" on public.lks_projects;
create policy "Users manage own projects" on public.lks_projects for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists profile_insert_own on public.profiles;
create policy profile_insert_own on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists profile_select_own on public.profiles;
create policy profile_select_own on public.profiles for select to authenticated using (auth.uid() = id);
drop policy if exists profile_update_own on public.profiles;
create policy profile_update_own on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
commit;
