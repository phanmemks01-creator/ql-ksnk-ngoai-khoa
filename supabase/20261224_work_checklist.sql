begin;
create table if not exists public.nk_work_checklist (
 id uuid primary key default gen_random_uuid(),
 thread uuid not null references public.cx_threads(id) on delete cascade,
 group_name text not null default 'Danh sách kiểm tra #1' check (char_length(group_name) between 1 and 180),
 label text not null check (char_length(label) between 1 and 1000),
 position integer not null default 0,
 created_by uuid not null,
 created_at timestamptz not null default now(),
 completed_by uuid,
 completed_at timestamptz,
 constraint nk_checklist_completion_pair check ((completed_by is null) = (completed_at is null))
);
create index if not exists nk_work_checklist_thread_idx on public.nk_work_checklist(thread,position,id);
alter table public.nk_work_checklist enable row level security;
revoke all on public.nk_work_checklist from public, anon, authenticated;
grant select,insert,update,delete on public.nk_work_checklist to service_role;
commit;
