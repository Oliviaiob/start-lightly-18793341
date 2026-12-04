-- Remove the broadcast path, not the explicit invitation/application workflows.
DROP TRIGGER IF EXISTS trg_auto_shift_offers ON public.temp_shifts;
DROP FUNCTION IF EXISTS public.auto_create_shift_offers_from_temp();

-- Regression checks use real workflows; all fixture writes and queued push messages roll back.
DO $test$
DECLARE
  v_staff uuid;
  v_candidate uuid := gen_random_uuid();
  v_applicant uuid := gen_random_uuid();
  v_booking uuid := gen_random_uuid();
  v_shift uuid := gen_random_uuid();
  v_later_shift uuid := gen_random_uuid();
  v_offer uuid;
  v_notifications bigint;
  v_result jsonb;
BEGIN
  SELECT user_id INTO v_staff FROM public.user_roles WHERE role IN ('admin','owner','recruiter') LIMIT 1;
  IF v_staff IS NULL THEN RAISE EXCEPTION 'Test requires an existing staff account'; END IF;
  BEGIN
    PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',v_staff)::text,true);
    INSERT INTO public.candidates (id,first_name,last_name,status_temp) VALUES
      (v_candidate,'Manual Invite','Regression Test','inactive'),
      (v_applicant,'Independent Application','Regression Test','inactive');
    UPDATE public.candidates SET compliance_status='approved' WHERE id=v_applicant;
    SELECT count(*) INTO v_notifications FROM public.candidate_notifications;

    -- Rule: new bookings and shifts start with zero applications or notifications.
    INSERT INTO public.bookings (id,status) VALUES (v_booking,'active');
    INSERT INTO public.temp_shifts (id,booking_id,shift_date,status,shift_status,qualification_required,start_time,end_time)
      VALUES (v_shift,v_booking,current_date + 1,'unfilled','unfilled','unqualified','08:00','17:00');
    IF EXISTS (SELECT 1 FROM public.shift_offers WHERE booking_group_id=v_booking)
       OR EXISTS (SELECT 1 FROM public.shift_invitations WHERE booking_id=v_booking)
       OR EXISTS (SELECT 1 FROM public.shift_shortlist WHERE booking_id=v_booking)
       OR (SELECT count(*) FROM public.candidate_notifications) <> v_notifications THEN
      RAISE EXCEPTION 'Creating a booking or shift must not invite, populate applications, or notify candidates';
    END IF;

    -- Rule: booking and shift updates also do not invite anyone.
    UPDATE public.bookings SET notes='Edited booking',qualification_required='unqualified' WHERE id=v_booking;
    UPDATE public.temp_shifts SET notes='Edited shift',end_time='17:15' WHERE id=v_shift;
    IF EXISTS (SELECT 1 FROM public.shift_offers WHERE booking_group_id=v_booking)
       OR EXISTS (SELECT 1 FROM public.shift_invitations WHERE booking_id=v_booking)
       OR EXISTS (SELECT 1 FROM public.shift_shortlist WHERE booking_id=v_booking)
       OR (SELECT count(*) FROM public.candidate_notifications) <> v_notifications THEN
      RAISE EXCEPTION 'Updating a booking or shift must not invite, populate applications, or notify candidates';
    END IF;

    -- Rule: explicit Invite creates offers and notifications for only the chosen candidate.
    PERFORM public.invite_candidate_to_booking(v_booking,v_candidate);
    SELECT id INTO v_offer FROM public.shift_offers WHERE booking_group_id=v_booking
      AND candidate_id=v_candidate AND temp_shift_id=v_shift AND source='crm_invite' AND status='offered';
    IF v_offer IS NULL OR (SELECT count(*) FROM public.shift_offers WHERE booking_group_id=v_booking) <> 1 THEN
      RAISE EXCEPTION 'Manual Invite must create only the selected candidate offer';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.shift_invitations WHERE booking_id=v_booking AND candidate_id=v_candidate AND invited_by=v_staff)
       OR NOT EXISTS (SELECT 1 FROM public.candidate_notifications WHERE candidate_id=v_candidate AND link_to='/shift-offers/' || v_offer)
       OR EXISTS (SELECT 1 FROM public.shift_shortlist WHERE booking_id=v_booking) THEN
      RAISE EXCEPTION 'Manual Invite must notify the selected candidate without creating a self-application';
    END IF;

    -- Rule: adding another shift after an invitation does not auto-invite even that candidate.
    SELECT count(*) INTO v_notifications FROM public.candidate_notifications;
    INSERT INTO public.temp_shifts (id,booking_id,shift_date,status,shift_status,qualification_required)
      VALUES (v_later_shift,v_booking,current_date + 2,'unfilled','unfilled','unqualified');
    UPDATE public.bookings SET notes='Updated after invite' WHERE id=v_booking;
    UPDATE public.temp_shifts SET notes='Updated after invite' WHERE id=v_shift;
    IF (SELECT count(*) FROM public.shift_offers WHERE booking_group_id=v_booking) <> 1
       OR EXISTS (SELECT 1 FROM public.shift_offers WHERE temp_shift_id=v_later_shift)
       OR (SELECT count(*) FROM public.candidate_notifications) <> v_notifications THEN
      RAISE EXCEPTION 'Adding or updating shifts must not automatically extend invitations or notify candidates';
    END IF;

    -- Rule: independent application still creates the candidate application and shortlist, without an invitation.
    v_result := public.apply_for_shift(v_applicant,ARRAY[v_shift],v_booking);
    IF NOT EXISTS (SELECT 1 FROM public.shift_offers WHERE candidate_id=v_applicant AND temp_shift_id=v_shift AND source='self_application' AND status='pending')
       OR NOT EXISTS (SELECT 1 FROM public.shift_shortlist WHERE booking_id=v_booking AND candidate_id=v_applicant AND source='app' AND status='shortlisted')
       OR EXISTS (SELECT 1 FROM public.shift_invitations WHERE booking_id=v_booking AND candidate_id=v_applicant)
       OR (SELECT count(*) FROM public.candidate_notifications) <> v_notifications THEN
      RAISE EXCEPTION 'Independent application must remain available without an invitation notification: %',v_result;
    END IF;

    RAISE EXCEPTION USING ERRCODE='ZX001', MESSAGE='rollback booking invitation regression fixtures';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
  RAISE NOTICE 'PASS: booking/shift create and update stay empty; manual invitations and independent applications preserved';
END;
$test$;