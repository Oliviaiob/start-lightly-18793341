DO $$
DECLARE v_definition text;
BEGIN
  SELECT pg_get_functiondef('private.invite_candidate_to_booking(uuid,uuid)'::regprocedure) INTO v_definition;
  v_definition := replace(v_definition,'''candidate_invited''','''system''');
  v_definition := replace(v_definition,
    $match$jsonb_build_object('candidate_id',p_candidate_id,'shift_count',v_count)::text$match$,
    $match$'Shift invitation sent to ' || (SELECT concat_ws(' ',first_name,last_name) FROM public.candidates WHERE id=p_candidate_id)$match$);
  EXECUTE v_definition;
END;
$$;
CREATE TRIGGER notify_renewed_crm_shift_invite
AFTER UPDATE OF status ON public.shift_offers
FOR EACH ROW
WHEN (NEW.source='crm_invite' AND NEW.status='offered' AND OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION public.trigger_notify_new_shift();