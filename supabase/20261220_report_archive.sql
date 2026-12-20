-- Additive only. Revert the app commit and revoke service_role grants
-- for rollback. Retain the independent history for later restoration.
create table public.nk_management_editions (
 id uuid primary key default gen_random_uuid(),
 parent uuid unique references public.nk_management_editions(id),
 source uuid references public.nk_management_editions(id),
 author text not null,
 kind text not null check(kind in ('report','layout','shared')),
 stage integer not null check(stage between 0 and 4),
 name text not null check(length(name) between 1 and 240),
 created_at timestamptz not null default now(),
 payload jsonb,
 check((stage=0 and parent is null and payload is not null) or
       (kind='report' and stage>0 and parent is not null and payload is null and source is not null))
);
alter table public.nk_management_editions enable row level security;
revoke all on public.nk_management_editions from public,anon,authenticated,service_role;
grant select,insert on public.nk_management_editions to service_role;
create index nk_management_history on public.nk_management_editions(kind,created_at desc);
create index nk_management_owner on public.nk_management_editions(author,created_at desc);
