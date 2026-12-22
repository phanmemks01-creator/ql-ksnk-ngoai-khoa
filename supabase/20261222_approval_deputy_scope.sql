-- Keep individual revocations and narrow deputy approval even if view is delegated across the hospital.
DO $patch$
DECLARE
 original text := pg_get_functiondef('public.nk_approval_scope(public.cx_people,text)'::regprocedure);
 marker text := $before$then case when grant_scope='team' or view_scope='team'$before$;
 replacement text := $after$then case when p.position_policy='deputy' or grant_scope='team' or view_scope='team'$after$;
BEGIN
 if strpos(original,replacement)>0 then return; end if;
 if strpos(original,marker)=0 then raise exception 'Unexpected approval policy';end if;
 execute replace(original,marker,replacement);
END
$patch$;

