-- Read-only prefilter. Unrecognized legacy keys/dates go to the existing TS parser.
create or replace function public.nk_checklist_page_v1(
 p_details boolean, p_after integer, p_from text, p_to text, p_ids text[]
) returns table(id bigint,row_no integer,legacy_id text,data jsonb)
language sql stable security invoker set search_path='' as $$
 select r.id,r.row_no,r.legacy_id,r.data
 from public.ksnk_legacy_rows r
 where r.sheet_name=case when p_details then 'CT_PHIEU_GIAMSAT' else 'PHIEU_GIAMSAT' end
 and (p_after is null or r.row_no>p_after)
 and case when p_details then
   (r.data->>'Mã phiếu'=any(p_ids)
    or jsonb_typeof(r.data->'Mã phiếu') is distinct from 'string'
    or coalesce(r.data->>'Mã phiếu','') !~ '^[A-Za-z0-9_.:/-]+$')
 else
   (coalesce(r.data->>'Ngày giám sát','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
    or ((p_from is null or left(r.data->>'Ngày giám sát',10)>=p_from)
     and (p_to is null or left(r.data->>'Ngày giám sát',10)<=p_to)))
 end
 order by r.row_no limit 1000
$$;
revoke all on function public.nk_checklist_page_v1(boolean,integer,text,text,text[]) from public,anon,authenticated;
grant execute on function public.nk_checklist_page_v1(boolean,integer,text,text,text[]) to service_role;
notify pgrst,'reload schema';
