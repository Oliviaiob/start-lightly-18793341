ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS role_title text;

DROP FUNCTION IF EXISTS public.candidate_open_shifts();
DROP FUNCTION IF EXISTS burro_private.candidate_open_shifts();

CREATE FUNCTION burro_private.candidate_open_shifts()
 RETURNS TABLE(
   id uuid,
   booking_id uuid,
   shift_date date,
   start_time time without time zone,
   end_time time without time zone,
   qualification_required text,
   client_name text,
   branch_name text,
   branch_location text,
   branch_postcode text,
   created_at timestamp with time zone,
   notes text,
   client_type text,
   approx_lat double precision,
   approx_lng double precision,
   role_title text
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT ts.id, ts.booking_id, ts.shift_date, ts.start_time, ts.end_time,
 coalesce(ts.qualification_required,bk.qualification_required), public.candidate_client_name(cl.company_name,cl.display_name), br.branch_name,
 coalesce(br.location,cl.address), coalesce(br.postcode,ts.location_postcode,cl.postcode), ts.created_at,
 nullif(coalesce(nullif(btrim(ts.notes),''),bk.notes),''),
 cl.client_type,
 round(coalesce(br.latitude,cl.latitude)::numeric,2)::double precision,
 round(coalesce(br.longitude,cl.longitude)::numeric,2)::double precision,
 nullif(btrim(bk.role_title),'')
 FROM public.temp_shifts ts JOIN public.bookings bk ON bk.id=ts.booking_id
 LEFT JOIN public.clients cl ON cl.id=coalesce(ts.client_id,bk.client_id)
 LEFT JOIN public.client_branches br ON br.id=coalesce(ts.branch_id,bk.branch_id)
 WHERE EXISTS (SELECT 1 FROM public.candidates c WHERE c.candidate_user_id=auth.uid())
 AND burro_private.open_market_shift_eligible(bk.status,ts.status,ts.shift_status,ts.shift_date,ts.start_time,ts.candidate_id IS NOT NULL,
   EXISTS (SELECT 1 FROM public.shift_offers so WHERE so.status='confirmed' AND (so.temp_shift_id=ts.id OR (so.temp_shift_id IS NULL AND so.booking_group_id=ts.booking_id AND so.shift_date=ts.shift_date))),now())
 ORDER BY ts.shift_date,ts.start_time,ts.id
$function$;

CREATE FUNCTION public.candidate_open_shifts()
 RETURNS TABLE(
   id uuid,
   booking_id uuid,
   shift_date date,
   start_time time without time zone,
   end_time time without time zone,
   qualification_required text,
   client_name text,
   branch_name text,
   branch_location text,
   branch_postcode text,
   created_at timestamp with time zone,
   notes text,
   client_type text,
   approx_lat double precision,
   approx_lng double precision,
   role_title text
 )
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ SELECT * FROM burro_private.candidate_open_shifts() $function$;

REVOKE ALL ON FUNCTION burro_private.candidate_open_shifts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION burro_private.candidate_open_shifts() TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.candidate_open_shifts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.candidate_open_shifts() TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.candidate_shift_bookings(uuid[]);
DROP FUNCTION IF EXISTS burro_private.candidate_shift_bookings(uuid[]);

CREATE FUNCTION burro_private.candidate_shift_bookings(p_ids uuid[])
 RETURNS TABLE(
   id uuid,
   client_id uuid,
   branch_id uuid,
   qualification_required text,
   status text,
   role_title text
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT bk.id,bk.client_id,bk.branch_id,bk.qualification_required,bk.status,nullif(btrim(bk.role_title),'')
 FROM public.bookings bk
 WHERE auth.uid() IS NOT NULL AND bk.id=ANY(p_ids) AND EXISTS (
  SELECT 1 FROM public.candidates ca WHERE ca.candidate_user_id=auth.uid() AND (
   EXISTS (SELECT 1 FROM public.temp_shifts ts WHERE ts.candidate_id=ca.id AND ts.booking_id=bk.id)
   OR EXISTS (SELECT 1 FROM public.shift_offers so WHERE so.candidate_id=ca.id AND so.booking_group_id=bk.id)
  )
 );
$function$;

CREATE FUNCTION public.candidate_shift_bookings(p_ids uuid[])
 RETURNS TABLE(
   id uuid,
   client_id uuid,
   branch_id uuid,
   qualification_required text,
   status text,
   role_title text
 )
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$ SELECT * FROM burro_private.candidate_shift_bookings(p_ids); $function$;

REVOKE ALL ON FUNCTION burro_private.candidate_shift_bookings(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION burro_private.candidate_shift_bookings(uuid[]) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.candidate_shift_bookings(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.candidate_shift_bookings(uuid[]) TO authenticated, service_role;