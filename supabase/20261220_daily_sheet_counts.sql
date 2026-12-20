create table public.nk_daily_sheet_counts(
 dept text not null,source_id text not null,sheet_id text not null,tab text not null,date_column text not null,
 counts jsonb not null check(jsonb_typeof(counts)='object'),captured_at timestamptz default now() not null,
 primary key(dept,source_id,sheet_id,tab,date_column)
);
alter table public.nk_daily_sheet_counts enable row level security;
revoke all on public.nk_daily_sheet_counts from public,anon,authenticated,service_role;
grant select,insert,update on public.nk_daily_sheet_counts to service_role;
