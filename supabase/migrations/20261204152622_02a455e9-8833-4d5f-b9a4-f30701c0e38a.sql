CREATE OR REPLACE FUNCTION public.handle_candidate_shift_cancellation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_temp_shift_id uuid;
  v_candidate_name text;
  v_client_name text;
  v_date_label text;
  v_message text;
BEGIN
  IF OLD.status = 'cancelled' OR NEW.status != 'cancelled' THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'cancelled' AND OLD.source = 'crm_invite' AND OLD.status IN ('offered') THEN
    RETURN NEW;
  END IF;

  SELECT id INTO v_temp_shift_id
  FROM temp_shifts
  WHERE booking_id = NEW.booking_group_id
    AND candidate_id = NEW.candidate_id
    AND shift_date = NEW.shift_date
  LIMIT 1;

  IF v_temp_shift_id IS NOT NULL THEN
    UPDATE temp_shifts
    SET candidate_id  = NULL,
        shift_status  = 'unfilled',
        status        = 'unfilled',
        updated_at    = now()
    WHERE id = v_temp_shift_id;

    UPDATE shift_shortlist
    SET status = 'declined'
    WHERE booking_id = NEW.booking_group_id
      AND candidate_id = NEW.candidate_id;
  END IF;

  SELECT concat_ws(' ', first_name, last_name) INTO v_candidate_name
  FROM candidates WHERE id = NEW.candidate_id;

  SELECT company_name INTO v_client_name
  FROM clients WHERE id = NEW.client_id;

  v_date_label := COALESCE(to_char(NEW.shift_date, 'Dy, FMDD Mon'), NEW.shift_date::text);
  v_message := COALESCE(NULLIF(btrim(v_candidate_name), ''), 'Candidate')
    || ' has cancelled their confirmed shift on ' || v_date_label
    || ' at ' || COALESCE(NULLIF(btrim(v_client_name), ''), 'the client') || '.';

  INSERT INTO activity_log (entity_type, entity_id, activity_type, description, source, created_at)
  VALUES (
    'booking',
    NEW.booking_group_id,
    'candidate_cancellation',
    jsonb_build_object(
      'candidate_id',        NEW.candidate_id,
      'candidate_name',      COALESCE(NULLIF(btrim(v_candidate_name), ''), 'Unknown'),
      'client_name',         COALESCE(NULLIF(btrim(v_client_name), ''), 'the client'),
      'shift_date',          NEW.shift_date,
      'original_status',     OLD.status,
      'cancelled_at',        COALESCE(NEW.cancelled_at, now()),
      'cancellation_reason', NEW.cancellation_reason,
      'within_24h',          NEW.cancellation_within_24h,
      'source',              'app'
    )::text,
    'app',
    now()
  );

  IF OLD.status = 'confirmed' THEN
    INSERT INTO public.outbox (
      created_by, entity_type, entity_id, item_type, channel,
      recipient_type, recipient_label, subject, body, level, status
    ) VALUES (
      'system', 'booking', NEW.booking_group_id, 'candidate_shift_cancellation', 'email',
      'recruiter', 'hello@burrostaffing.co.uk',
      'Confirmed shift cancelled: ' || v_date_label,
      v_message, 1, 'pending'
    );
  END IF;

  RETURN NEW;
END;
$function$;