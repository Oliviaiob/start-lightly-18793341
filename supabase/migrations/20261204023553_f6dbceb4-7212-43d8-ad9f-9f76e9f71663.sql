CREATE OR REPLACE FUNCTION public.invite_candidate_to_booking(p_booking_id uuid, p_candidate_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_shift record;
  v_offer public.shift_offers%ROWTYPE;
  v_count integer := 0;
  v_new_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'owner', 'recruiter')
  ) THEN RAISE EXCEPTION 'Only authorised staff can invite candidates'; END IF;
  PERFORM 1 FROM public.bookings WHERE id = p_booking_id AND status = 'active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Booking is not active'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.candidates WHERE id = p_candidate_id) THEN
    RAISE EXCEPTION 'Candidate not found';
  END IF;
  FOR v_shift IN SELECT s.*, b.client_id AS booking_client_id, b.branch_id AS booking_branch_id
    FROM public.temp_shifts s JOIN public.bookings b ON b.id = s.booking_id
    WHERE s.booking_id = p_booking_id AND s.candidate_id IS NULL
      AND s.status = 'unfilled' AND s.shift_status = 'unfilled'
  LOOP
    SELECT * INTO v_offer FROM public.shift_offers
    WHERE candidate_id = p_candidate_id AND temp_shift_id = v_shift.id
    ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
    IF FOUND AND v_offer.status IN ('pending','accepted','confirmed','completed') THEN CONTINUE; END IF;
    IF v_offer.id IS NULL THEN
      INSERT INTO public.shift_offers (candidate_id, booking_group_id, temp_shift_id, client_id, branch_id,
        role, qualification_required, shift_type, location_postcode, shift_date, start_time, end_time,
        pay_rate, hours, charge_rate, total_amount, notes, status, source, is_new, is_multi_day)
      VALUES (p_candidate_id, p_booking_id, v_shift.id, COALESCE(v_shift.client_id,v_shift.booking_client_id),
        COALESCE(v_shift.branch_id,v_shift.booking_branch_id), v_shift.qualification_required,
        v_shift.qualification_required,v_shift.shift_type,v_shift.location_postcode,v_shift.shift_date,
        v_shift.start_time,v_shift.end_time,v_shift.rate_per_hour,v_shift.total_hours,v_shift.charge_rate,
        v_shift.total_amount,v_shift.notes,'offered','crm_invite',true,
        (SELECT count(*) > 1 FROM public.temp_shifts WHERE booking_id = p_booking_id));
    ELSIF v_offer.status IS DISTINCT FROM 'offered' OR v_offer.source IS DISTINCT FROM 'crm_invite' THEN
      UPDATE public.shift_offers SET status='offered',source='crm_invite',is_new=true,
        cancelled_at=NULL,cancellation_reason=NULL,cancellation_within_24h=false
      WHERE id=v_offer.id;
    END IF;
    v_count := v_count + 1;
  END LOOP;
  IF v_count = 0 THEN RAISE EXCEPTION 'No available shifts to invite this candidate to'; END IF;
  INSERT INTO public.shift_invitations (booking_id,candidate_id,invited_by,status,invited_at)
  VALUES (p_booking_id,p_candidate_id,auth.uid(),'invited',now())
  ON CONFLICT (booking_id,candidate_id) DO UPDATE SET status='invited',invited_by=EXCLUDED.invited_by,invited_at=EXCLUDED.invited_at;
  INSERT INTO public.activity_log (entity_type,entity_id,activity_type,description,source,created_by)
  VALUES ('booking',p_booking_id,'candidate_invited',jsonb_build_object('candidate_id',p_candidate_id,'shift_count',v_count)::text,'crm',auth.uid());
  RETURN jsonb_build_object('success',true,'offer_count',v_count);
END;
$$;
REVOKE ALL ON FUNCTION public.invite_candidate_to_booking(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invite_candidate_to_booking(uuid,uuid) TO authenticated;

-- An offered shift is not an application yet: applying explicitly converts it.
DO $$
DECLARE v_definition text;
BEGIN
  SELECT pg_get_functiondef('public.apply_for_shift(uuid,uuid[],uuid)'::regprocedure) INTO v_definition;
  IF position($match$v_existing_status IN ('cancelled', 'declined', 'withdrawn', 'unavailable')$match$ in v_definition) = 0 THEN
    RAISE EXCEPTION 'Unexpected apply_for_shift definition';
  END IF;
  v_definition := replace(v_definition,
    $match$v_existing_status IN ('cancelled', 'declined', 'withdrawn', 'unavailable')$match$,
    $match$v_existing_status IN ('cancelled', 'declined', 'withdrawn', 'unavailable', 'offered')$match$);
  EXECUTE v_definition;
END;
$$;