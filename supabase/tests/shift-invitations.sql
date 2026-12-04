-- Transactional integration checks: fixture writes and queued notifications roll back.
DO $test$
DECLARE
  v_staff uuid;
  v_candidate uuid := gen_random_uuid();
  v_booking uuid := gen_random_uuid();
  v_shift uuid := gen_random_uuid();
  v_offer uuid;
  v_result jsonb;
BEGIN
  SELECT user_id INTO v_staff FROM public.user_roles WHERE role IN ('admin','owner','recruiter') LIMIT 1;
  IF v_staff IS NULL THEN RAISE EXCEPTION 'Test requires an existing staff account'; END IF;
  BEGIN
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_staff)::text,true);
    INSERT INTO public.candidates (id,first_name,last_name,status_temp) VALUES (v_candidate,'Invitation','Regression Test','inactive');
    UPDATE public.candidates SET compliance_status='approved' WHERE id=v_candidate;
    INSERT INTO public.bookings (id,status) VALUES (v_booking,'active');
    -- Avoid the automatic broadcast INSERT trigger when creating the fixture.
    INSERT INTO public.temp_shifts (id,booking_id,shift_date,status,shift_status)
    VALUES (v_shift,v_booking,current_date + 1,'cancelled','cancelled');
    UPDATE public.temp_shifts SET status='unfilled',shift_status='unfilled' WHERE id=v_shift;

    PERFORM public.invite_candidate_to_booking(v_booking,v_candidate);
    SELECT id INTO v_offer FROM public.shift_offers WHERE candidate_id=v_candidate AND temp_shift_id=v_shift
      AND source='crm_invite' AND status='offered';
    IF v_offer IS NULL THEN RAISE EXCEPTION 'Invitation must create offered / crm_invite'; END IF;
    IF EXISTS (SELECT 1 FROM public.shift_shortlist WHERE booking_id=v_booking AND candidate_id=v_candidate) THEN
      RAISE EXCEPTION 'Invitation must not create a shortlist entry';
    END IF;
    PERFORM public.invite_candidate_to_booking(v_booking,v_candidate);
    IF (SELECT count(*) FROM public.shift_offers WHERE candidate_id=v_candidate AND temp_shift_id=v_shift) <> 1 THEN
      RAISE EXCEPTION 'Repeat invitations must be idempotent';
    END IF;

    UPDATE public.shift_offers SET status='accepted' WHERE id=v_offer;
    IF NOT EXISTS (SELECT 1 FROM public.shift_shortlist WHERE booking_id=v_booking AND candidate_id=v_candidate AND status='shortlisted') THEN
      RAISE EXCEPTION 'Candidate acceptance must add the shortlist entry';
    END IF;

    -- A separate fixture tests applying to an unanswered invitation.
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback accepted fixture';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;

  BEGIN
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_staff)::text,true);
    INSERT INTO public.candidates (id,first_name,last_name,status_temp) VALUES (v_candidate,'Application','Regression Test','inactive');
    UPDATE public.candidates SET compliance_status='approved' WHERE id=v_candidate;
    INSERT INTO public.bookings (id,status) VALUES (v_booking,'active');
    INSERT INTO public.temp_shifts (id,booking_id,shift_date,status,shift_status)
    VALUES (v_shift,v_booking,current_date + 1,'cancelled','cancelled');
    UPDATE public.temp_shifts SET status='unfilled',shift_status='unfilled' WHERE id=v_shift;
    PERFORM public.invite_candidate_to_booking(v_booking,v_candidate);
    v_result := public.apply_for_shift(v_candidate,ARRAY[v_shift],v_booking);
    IF NOT EXISTS (SELECT 1 FROM public.shift_offers WHERE candidate_id=v_candidate AND temp_shift_id=v_shift AND source='self_application' AND status='pending') THEN
      RAISE EXCEPTION 'Applying must convert offered invitation to pending self_application: %',v_result;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.shift_shortlist WHERE booking_id=v_booking AND candidate_id=v_candidate AND status='shortlisted') THEN
      RAISE EXCEPTION 'Candidate application must add the shortlist entry';
    END IF;
    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback application fixture';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
END;
$test$;