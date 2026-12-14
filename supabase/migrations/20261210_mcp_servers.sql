-- 外部 MCP Server 設定資料表（搭配 RLS 確保使用者僅能存取自己的設定）
create table if not exists public.mcp_servers (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  url text not null,
  transport text not null check (transport in ('http', 'sse')),
  headers jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  require_confirmation boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.mcp_servers enable row level security;

drop policy if exists "mcp_servers_select_own" on public.mcp_servers;
create policy "mcp_servers_select_own"
  on public.mcp_servers
  for select
  using (auth.uid() = user_id);

drop policy if exists "mcp_servers_insert_own" on public.mcp_servers;
create policy "mcp_servers_insert_own"
  on public.mcp_servers
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "mcp_servers_update_own" on public.mcp_servers;
create policy "mcp_servers_update_own"
  on public.mcp_servers
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "mcp_servers_delete_own" on public.mcp_servers;
create policy "mcp_servers_delete_own"
  on public.mcp_servers
  for delete
  using (auth.uid() = user_id);
