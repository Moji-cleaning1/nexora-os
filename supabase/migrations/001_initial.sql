-- NEXORA initial multi-tenant schema.
-- Run in Supabase SQL Editor. RLS is enabled on every tenant table.
create extension if not exists pgcrypto;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  workspace_type text not null check (workspace_type in ('personal','organization')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  primary key (organization_id,user_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  status text not null default 'open' check (status in ('open','in_progress','completed','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  requested_by uuid not null references auth.users(id) on delete restrict,
  agent_type text not null,
  status text not null default 'pending' check (status in ('pending','approved','running','completed','failed','rejected')),
  input_summary text,
  output_summary text,
  requires_approval boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists memberships_user_idx on public.memberships(user_id);
create index if not exists tasks_org_created_idx on public.tasks(organization_id,created_at desc);
create index if not exists audit_org_created_idx on public.audit_logs(organization_id,created_at desc);

create or replace function public.is_org_member(org_id uuid)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = org_id and m.user_id = auth.uid()
  );
$$;

revoke all on function public.is_org_member(uuid) from public;
grant execute on function public.is_org_member(uuid) to authenticated;

alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.tasks enable row level security;
alter table public.agent_runs enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "members can view their organizations" on public.organizations;
create policy "members can view their organizations" on public.organizations
for select to authenticated using (public.is_org_member(id));

drop policy if exists "members can view memberships in their organizations" on public.memberships;
create policy "members can view memberships in their organizations" on public.memberships
for select to authenticated using (public.is_org_member(organization_id));

drop policy if exists "members can view tasks" on public.tasks;
create policy "members can view tasks" on public.tasks
for select to authenticated using (public.is_org_member(organization_id));

drop policy if exists "members can view agent runs" on public.agent_runs;
create policy "members can view agent runs" on public.agent_runs
for select to authenticated using (public.is_org_member(organization_id));

drop policy if exists "members can view audit logs" on public.audit_logs;
create policy "members can view audit logs" on public.audit_logs
for select to authenticated using (public.is_org_member(organization_id));

-- Writes are intentionally performed through the authenticated Worker API,
-- which validates the JWT, checks membership and writes audit records.
-- No direct browser INSERT/UPDATE/DELETE policies are created.
