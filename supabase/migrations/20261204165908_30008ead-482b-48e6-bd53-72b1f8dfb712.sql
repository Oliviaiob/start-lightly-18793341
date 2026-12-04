ALTER TABLE public.clients ADD COLUMN display_name text;
COMMENT ON COLUMN public.clients.display_name IS 'Optional candidate-facing client name; blank falls back to company_name. Internal CRM uses company_name.';
CREATE OR REPLACE FUNCTION public.candidate_client_name(company_name text, display_name text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$ SELECT COALESCE(NULLIF(btrim(display_name), ''), company_name) $$;
REVOKE ALL ON FUNCTION public.candidate_client_name(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.candidate_client_name(text,text) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION burro_private.candidate_shift_clients(p_ids uuid[])
RETURNS TABLE(id uuid, company_name text, address text, postcode text, client_type text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
 SELECT cl.id, public.candidate_client_name(cl.company_name,cl.display_name), cl.address, cl.postcode, cl.client_type
 FROM public.clients cl
 WHERE auth.uid() IS NOT NULL AND cl.id = ANY(p_ids) AND EXISTS (
  SELECT 1 FROM public.candidates ca WHERE ca.candidate_user_id = auth.uid() AND (
   EXISTS (SELECT 1 FROM public.shift_offers so WHERE so.candidate_id = ca.id AND so.client_id = cl.id)
   OR EXISTS (SELECT 1 FROM public.temp_shifts ts LEFT JOIN public.bookings bk ON bk.id=ts.booking_id WHERE ts.candidate_id=ca.id AND COALESCE(ts.client_id,bk.client_id)=cl.id)
   OR EXISTS (SELECT 1 FROM public.timesheet_submissions sub WHERE sub.candidate_id=ca.id AND sub.client_id=cl.id)
  )
 );
$$;
CREATE OR REPLACE FUNCTION burro_private.candidate_open_shifts()
RETURNS TABLE(id uuid, booking_id uuid, shift_date date, start_time time without time zone, end_time time without time zone, qualification_required text, client_name text, branch_name text, branch_location text, branch_postcode text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $$
 SELECT ts.id, ts.booking_id, ts.shift_date, ts.start_time, ts.end_time,
 coalesce(ts.qualification_required,bk.qualification_required), public.candidate_client_name(cl.company_name,cl.display_name), br.branch_name,
 coalesce(br.location,cl.address), coalesce(br.postcode,ts.location_postcode,cl.postcode)
 FROM public.temp_shifts ts JOIN public.bookings bk ON bk.id=ts.booking_id
 LEFT JOIN public.clients cl ON cl.id=coalesce(ts.client_id,bk.client_id)
 LEFT JOIN public.client_branches br ON br.id=coalesce(ts.branch_id,bk.branch_id)
 WHERE EXISTS (SELECT 1 FROM public.candidates c WHERE c.candidate_user_id=auth.uid())
 AND burro_private.open_market_shift_eligible(bk.status,ts.status,ts.shift_status,ts.shift_date,ts.start_time,ts.candidate_id IS NOT NULL,
   EXISTS (SELECT 1 FROM public.shift_offers so WHERE so.status='confirmed' AND (so.temp_shift_id=ts.id OR (so.temp_shift_id IS NULL AND so.booking_group_id=ts.booking_id AND so.shift_date=ts.shift_date))),now())
 ORDER BY ts.shift_date,ts.start_time,ts.id
$$;
DO $$
DECLARE fn text; definition text;
BEGIN
 FOREACH fn IN ARRAY ARRAY['trigger_notify_new_shift','trigger_notify_shift_confirmed'] LOOP
  SELECT pg_get_functiondef(p.oid) INTO definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=fn AND p.pronargs=0;
  IF definition IS NULL OR position('SELECT company_name INTO v_client FROM public.clients WHERE id = NEW.client_id;' in definition)=0 THEN
   RAISE EXCEPTION 'Unexpected notification definition: %', fn;
  END IF;
  EXECUTE replace(definition,'SELECT company_name INTO v_client FROM public.clients WHERE id = NEW.client_id;',
   'SELECT public.candidate_client_name(company_name, display_name) INTO v_client FROM public.clients WHERE id = NEW.client_id;');
 END LOOP;
 IF public.candidate_client_name('Jane Bower','Private Family, Croydon') IS DISTINCT FROM 'Private Family, Croydon' THEN RAISE EXCEPTION 'Display name precedence failed'; END IF;
 IF public.candidate_client_name('Jane Bower',NULL) IS DISTINCT FROM 'Jane Bower' THEN RAISE EXCEPTION 'Null fallback failed'; END IF;
 IF public.candidate_client_name('Jane Bower','') IS DISTINCT FROM 'Jane Bower' THEN RAISE EXCEPTION 'Empty fallback failed'; END IF;
 IF public.candidate_client_name('Jane Bower','   ') IS DISTINCT FROM 'Jane Bower' THEN RAISE EXCEPTION 'Whitespace fallback failed'; END IF;
END $$;