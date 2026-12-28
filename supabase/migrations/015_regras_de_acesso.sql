-- LKS Digital Studio: regras de acesso mais rápidas, já aplicadas pelo proprietário nos dois bancos reais em 27/12/2026 com o nome "optimize_rls_initplan".
-- Não muda quem vê o quê: auth.uid() passa a ser calculado uma vez por consulta, e não uma vez por linha. Pode rodar de novo.
begin;
drop policy if exists "Users create own versions" on public.lks_project_versions;
create policy "Users create own versions" on public.lks_project_versions for insert to authenticated
  with check ((select auth.uid()) = user_id and exists (select 1 from public.lks_projects p where p.id = lks_project_versions.project_id and p.user_id = (select auth.uid())));
drop policy if exists "Users delete own versions" on public.lks_project_versions;
create policy "Users delete own versions" on public.lks_project_versions for delete to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users read own versions" on public.lks_project_versions;
create policy "Users read own versions" on public.lks_project_versions for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users manage own projects" on public.lks_projects;
create policy "Users manage own projects" on public.lks_projects for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists profile_insert_own on public.profiles;
create policy profile_insert_own on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists profile_select_own on public.profiles;
create policy profile_select_own on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists profile_update_own on public.profiles;
create policy profile_update_own on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
commit;
