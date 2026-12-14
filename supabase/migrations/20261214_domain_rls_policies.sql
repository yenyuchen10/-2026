-- Apply RLS to the application tables that already exist in the Supabase project.
-- app_group_events must be a table (not a view); a view must be secured through
-- its underlying table instead.
do $$
declare
  table_name text;
  relation_kind "char";
begin
  foreach table_name in array array[
    'categories',
    'events',
    'groups',
    'group_members',
    'app_member_colors',
    'app_group_events'
  ]
  loop
    select c.relkind
      into relation_kind
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relname = table_name;

    if relation_kind is null then
      raise exception 'Required RLS relation public.% does not exist', table_name;
    end if;

    if relation_kind not in ('r', 'p') then
      raise exception 'public.% must be a table or partitioned table to apply this RLS migration (found relkind=%)', table_name, relation_kind;
    end if;
  end loop;
end;
$$;

alter table public.categories enable row level security;
alter table public.events enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.app_member_colors enable row level security;
alter table public.app_group_events enable row level security;

-- Replace any legacy policies on these tables so permissive policies cannot
-- widen the domain boundaries defined below.
do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select p.polname, p.polrelid::regclass as relation_name
      from pg_policy p
     where p.polrelid in (
       'public.categories'::regclass,
       'public.events'::regclass,
       'public.groups'::regclass,
       'public.group_members'::regclass,
       'public.app_member_colors'::regclass,
       'public.app_group_events'::regclass
     )
  loop
    execute format(
      'drop policy %I on %s',
      existing_policy.polname,
      existing_policy.relation_name
    );
  end loop;
end;
$$;

revoke all on table
  public.categories,
  public.events,
  public.groups,
  public.group_members,
  public.app_member_colors,
  public.app_group_events
from anon, authenticated;

grant select, insert, update, delete on table
  public.categories,
  public.events,
  public.app_member_colors
to authenticated;

grant select, insert, update on table public.groups to authenticated;
grant select, insert on table public.group_members to authenticated;
grant select, insert, delete on table public.app_group_events to authenticated;

create index if not exists categories_owner_id_rls_idx
  on public.categories (owner_id);
create index if not exists events_owner_id_rls_idx
  on public.events (owner_id);
create index if not exists groups_owner_id_rls_idx
  on public.groups (owner_id);
create index if not exists group_members_group_id_user_id_rls_idx
  on public.group_members (group_id, user_id);
create index if not exists app_member_colors_group_id_user_id_rls_idx
  on public.app_member_colors (group_id, user_id);
create index if not exists app_group_events_group_id_rls_idx
  on public.app_group_events (group_id);

create policy categories_select_own
  on public.categories for select
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy categories_insert_own
  on public.categories for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy categories_update_own
  on public.categories for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy categories_delete_own
  on public.categories for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy events_select_own
  on public.events for select
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy events_insert_own
  on public.events for insert
  to authenticated
  with check (
    (select auth.uid()) = owner_id
    and (
      category_id is null
      or exists (
        select 1
          from public.categories c
         where c.id = category_id
           and c.owner_id = (select auth.uid())
      )
    )
  );

create policy events_update_own
  on public.events for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and (
      category_id is null
      or exists (
        select 1
          from public.categories c
         where c.id = category_id
           and c.owner_id = (select auth.uid())
      )
    )
  );

create policy events_delete_own
  on public.events for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

create policy groups_select_member
  on public.groups for select
  to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1
        from public.group_members gm
       where gm.group_id = id
         and gm.user_id = (select auth.uid())
    )
  );

create policy groups_insert_owner
  on public.groups for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

create policy groups_update_owner
  on public.groups for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy group_members_select_self
  on public.group_members for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy group_members_insert_group_owner
  on public.group_members for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'owner'
    and exists (
      select 1
        from public.groups g
       where g.id = group_id
         and g.owner_id = (select auth.uid())
    )
  );

create policy app_member_colors_select_group_members
  on public.app_member_colors for select
  to authenticated
  using (
    exists (
      select 1
        from public.group_members gm
       where gm.group_id = app_member_colors.group_id
         and gm.user_id = (select auth.uid())
    )
  );

create policy app_member_colors_insert_own
  on public.app_member_colors for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
        from public.group_members gm
       where gm.group_id = app_member_colors.group_id
         and gm.user_id = (select auth.uid())
    )
  );

create policy app_member_colors_update_own
  on public.app_member_colors for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
        from public.group_members gm
       where gm.group_id = app_member_colors.group_id
         and gm.user_id = (select auth.uid())
    )
  );

create policy app_member_colors_delete_own
  on public.app_member_colors for delete
  to authenticated
  using (user_id = (select auth.uid()));

create policy app_group_events_select_group_members
  on public.app_group_events for select
  to authenticated
  using (
    exists (
      select 1
        from public.group_members gm
       where gm.group_id = app_group_events.group_id
         and gm.user_id = (select auth.uid())
    )
  );

create policy app_group_events_insert_group_members
  on public.app_group_events for insert
  to authenticated
  with check (
    exists (
      select 1
        from public.group_members gm
       where gm.group_id = app_group_events.group_id
         and gm.user_id = (select auth.uid())
    )
  );

create policy app_group_events_delete_group_members
  on public.app_group_events for delete
  to authenticated
  using (
    exists (
      select 1
        from public.group_members gm
       where gm.group_id = app_group_events.group_id
         and gm.user_id = (select auth.uid())
    )
  );
