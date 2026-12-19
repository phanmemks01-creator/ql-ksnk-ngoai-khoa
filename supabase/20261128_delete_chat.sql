create or replace function public.nk_delete_chat(who uuid, chat_id uuid)
returns boolean language plpgsql set search_path = public as $$
begin
 perform 1 from cx_threads t join cx_people a on a.id = who
 where t.id = chat_id and t.kind = 'chat' and t.owner_id = who
 and a.active and a.unit = 'general' and t.units = array['general']
 for update of t;
 if not found then return false; end if;
 delete from nk_work_events where thread = chat_id;
 delete from cx_reads where thread = chat_id;
 delete from cx_messages where thread = chat_id;
 delete from cx_threads where id = chat_id;
 return true;
end $$;
revoke all on function public.nk_delete_chat(uuid,uuid) from public,anon,authenticated;
grant execute on function public.nk_delete_chat(uuid,uuid) to service_role;
