-- Run with migration-owner privileges. All fixtures roll back; no notifications are sent.
DO $test$
DECLARE
  v_client uuid := gen_random_uuid();
  v_booking uuid := gen_random_uuid();
  v_shift uuid := gen_random_uuid();
  v_candidate uuid;
  v_user uuid;
  v_name text;
  v_case record;
BEGIN
  FOR v_case IN SELECT * FROM (VALUES
    ('Display name takes precedence', public.candidate_client_name('Jane Bower', 'Private Family, Croydon'), 'Private Family, Croydon'),
    ('Missing display name falls back', public.candidate_client_name('Jane Bower', NULL), 'Jane Bower'),
    ('Empty display name falls back', public.candidate_client_name('Jane Bower', ''), 'Jane Bower'),
    ('Whitespace display name falls back', public.candidate_client_name('Jane Bower', '   '), 'Jane Bower'),
    ('Display name is trimmed', public.candidate_client_name('Jane Bower', ' Private Family, Croydon '), 'Private Family, Croydon')
  ) AS cases(rule, actual, expected) LOOP
    IF v_case.actual IS DISTINCT FROM v_case.expected THEN RAISE EXCEPTION 'Failed: %', v_case.rule; END IF;
  END LOOP;

  SELECT id, candidate_user_id INTO v_candidate, v_user FROM public.candidates WHERE candidate_user_id IS NOT NULL LIMIT 1;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Candidate lookup test requires an existing candidate account'; END IF;
  BEGIN
    PERFORM set_config('request.jwt.claims', jsonb_build_object('sub',v_user)::text, true);
    INSERT INTO public.clients (id,company_name,display_name,client_type,status)
    VALUES (v_client,'Jane Bower','Private Family, Croydon','private_family','active');
    INSERT INTO public.bookings (id,client_id,status) VALUES (v_booking,v_client,'active');
    INSERT INTO public.temp_shifts (id,booking_id,client_id,shift_date,start_time,end_time,status,shift_status)
    VALUES (v_shift,v_booking,v_client,current_date + 2,'09:00','17:00','unfilled','unfilled');
    SELECT client_name INTO v_name FROM public.candidate_open_shifts() WHERE id=v_shift;
    IF v_name IS DISTINCT FROM 'Private Family, Croydon' THEN RAISE EXCEPTION 'Open shift must show display name'; END IF;
    IF EXISTS (SELECT 1 FROM public.shift_offers WHERE temp_shift_id=v_shift) THEN RAISE EXCEPTION 'Creating shift must not invite anyone'; END IF;

    UPDATE public.temp_shifts SET candidate_id=v_candidate WHERE id=v_shift;
    SELECT company_name INTO v_name FROM public.candidate_shift_clients(ARRAY[v_client]);
    IF v_name IS DISTINCT FROM 'Private Family, Croydon' THEN RAISE EXCEPTION 'Assigned shift must show display name'; END IF;
    SELECT company_name INTO v_name FROM public.clients WHERE id=v_client;
    IF v_name IS DISTINCT FROM 'Jane Bower' THEN RAISE EXCEPTION 'Internal CRM must retain Company / Client name'; END IF;
    UPDATE public.clients SET display_name='' WHERE id=v_client;
    SELECT company_name INTO v_name FROM public.candidate_shift_clients(ARRAY[v_client]);
    IF v_name IS DISTINCT FROM 'Jane Bower' THEN RAISE EXCEPTION 'Candidate lookup must fall back after clearing display name'; END IF;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback client-name fixtures';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
END $test$;