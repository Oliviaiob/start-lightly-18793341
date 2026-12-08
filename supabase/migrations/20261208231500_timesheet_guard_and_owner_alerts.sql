-- Elliot, 8 Dec 2026. Approved by Olivia.
-- A) Timesheet guard: candidates can only move their own timesheet forward (sign, or manager signs on
--    their phone). A manager's in-app signature becomes submitted_to_soar with totals and hours
--    differences worked out. Candidates cannot set any other status or change pay fields.
-- B) Owner alerts: a candidate cancelling a confirmed shift sends an alert to Olivia's fixed contacts
--    straight away, at any time, without approval.

-- ---------- A) timesheet guard ----------
create or replace function public.timesheet_candidate_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_mins int := 0; v_break int := 0; v_disc boolean := false; r record;
begin
  -- Staff, back-end functions and database jobs are not restricted.
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role'
     or exists (select 1 from public.user_roles where user_id = auth.uid() and role::text in ('admin','owner')) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status not in ('in_progress','ready_to_review') then
      raise exception 'A candidate cannot create a timesheet with status %', new.status;
    end if;
    new.approved_at := null; new.paid_at := null; new.payslip_id := null;
    new.manager_name := null; new.manager_position := null; new.manager_signature := null; new.manager_signed_at := null;
    return new;
  end if;

  -- Fields a candidate may never change.
  new.candidate_id := old.candidate_id; new.client_id := old.client_id; new.booking_group_id := old.booking_group_id;
  new.branch_id := old.branch_id; new.week_ending := old.week_ending; new.role := old.role;
  new.booking_reference := old.booking_reference; new.approved_at := old.approved_at; new.paid_at := old.paid_at;
  new.payslip_id := old.payslip_id; new.pdf_url := old.pdf_url; new.manager_email := old.manager_email;
  new.manager_approval_token := old.manager_approval_token;
  new.manager_approval_token_expires_at := old.manager_approval_token_expires_at;
  new.total_submitted_hours := old.total_submitted_hours; new.total_break_minutes := old.total_break_minutes;
  new.hours_discrepancy := old.hours_discrepancy;

  -- Once it has left the candidate's hands, nothing else can change.
  if old.status not in ('in_progress','ready_to_review') then
    raise exception 'This timesheet has already been submitted and cannot be changed';
  end if;

  if new.status is distinct from old.status then
    if new.status = 'ready_to_review' then
      null;  -- candidate has signed
    elsif new.status = 'awaiting_manager' then
      -- Older app versions: Burro sends to the manager, not the app, so it stays with Burro.
      new.status := 'ready_to_review';
      new.approval_method := old.approval_method;
    elsif new.status in ('submitted','submitted_to_soar') then
      -- Manager signed on the candidate's phone.
      if coalesce(btrim(new.manager_name), '') = '' or coalesce(new.manager_signature, '') = '' then
        raise exception 'The manager''s name and signature are required';
      end if;
      for r in select submitted_start, submitted_end, scheduled_start, scheduled_end, break_minutes
               from public.timesheet_submission_shifts where submission_id = new.id loop
        if r.submitted_start is not null and r.submitted_end is not null then
          v_mins := v_mins + (extract(epoch from (r.submitted_end - r.submitted_start)) / 60)::int;
          v_break := v_break + coalesce(r.break_minutes, 0);
        end if;
        if r.submitted_start is distinct from r.scheduled_start or r.submitted_end is distinct from r.scheduled_end then
          v_disc := true;
        end if;
      end loop;
      update public.timesheet_submission_shifts
         set hours_discrepancy_flagged = (submitted_start is distinct from scheduled_start or submitted_end is distinct from scheduled_end)
       where submission_id = new.id;
      new.status := 'submitted_to_soar';
      new.approval_method := 'in_app';
      new.manager_signed_at := coalesce(new.manager_signed_at, now());
      new.submitted_at := coalesce(new.submitted_at, now());
      new.total_submitted_hours := round(greatest(0, v_mins - v_break) / 60.0, 2);
      new.total_break_minutes := v_break;
      new.hours_discrepancy := v_disc;
      new.status_history := coalesce(old.status_history, '[]'::jsonb) || jsonb_build_array(
        jsonb_build_object('status','submitted_to_soar','changed_at',now(),'changed_by','manager_in_app'));
      insert into public.timesheet_status_log (submission_id, previous_status, new_status, changed_by, note)
      values (new.id, old.status, 'submitted_to_soar', 'manager', 'Approved in app by ' || btrim(new.manager_name));
    else
      raise exception 'A candidate cannot change a timesheet to %', new.status;
    end if;
  end if;

  -- Manager details can only be added together with the manager's signature step above.
  if new.status is distinct from 'submitted_to_soar' then
    new.manager_name := old.manager_name; new.manager_position := old.manager_position;
    new.manager_signature := old.manager_signature; new.manager_signed_at := old.manager_signed_at;
  end if;
  return new;
end $$;

drop trigger if exists trg_timesheet_candidate_guard on public.timesheet_submissions;
create trigger trg_timesheet_candidate_guard
  before insert or update on public.timesheet_submissions
  for each row execute function public.timesheet_candidate_guard();

-- Candidates cannot change shift hours once the timesheet has left their hands.
create or replace function public.timesheet_shift_candidate_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_status text; v_sub uuid;
begin
  -- Changes made by other database rules (e.g. the timesheet guard) are not candidate edits.
  if pg_trigger_depth() > 1 then return coalesce(new, old); end if;
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role'
     or exists (select 1 from public.user_roles where user_id = auth.uid() and role::text in ('admin','owner')) then
    return coalesce(new, old);
  end if;
  v_sub := coalesce(new.submission_id, old.submission_id);
  select status into v_status from public.timesheet_submissions where id = v_sub;
  if v_status is null or v_status not in ('in_progress','ready_to_review') then
    raise exception 'This timesheet has already been submitted and its hours cannot be changed';
  end if;
  if tg_op = 'UPDATE' then
    new.scheduled_start := old.scheduled_start; new.scheduled_end := old.scheduled_end;
    new.submission_id := old.submission_id; new.hours_discrepancy_flagged := old.hours_discrepancy_flagged;
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_timesheet_shift_candidate_guard on public.timesheet_submission_shifts;
create trigger trg_timesheet_shift_candidate_guard
  before insert or update or delete on public.timesheet_submission_shifts
  for each row execute function public.timesheet_shift_candidate_guard();

-- ---------- B) owner alerts ----------
-- Fixed contacts that owner alerts may go to. Changing this list is a deliberate, audited setting change.
insert into public.system_settings (key, value)
values ('owner_alert_contacts', '["hello@burrostaffing.co.uk"]'::jsonb)
on conflict (key) do nothing;

create or replace function public.is_owner_alert(p_item_type text, p_recipient_type text, p_label text)
returns boolean language sql stable security definer set search_path = public as $$
  select p_item_type = 'internal_notice' and p_recipient_type = 'olivia'
     and exists (select 1 from public.system_settings s, jsonb_array_elements_text(s.value) c(addr)
                 where s.key = 'owner_alert_contacts' and lower(c.addr) = lower(btrim(coalesce(p_label, ''))));
$$;
revoke execute on function public.is_owner_alert(text, text, text) from public, anon, authenticated;

create or replace function public.outbox_integrity()
returns trigger language plpgsql security definer set search_path = public as $function$
declare
  h text;
  v_uid uuid := auth.uid();
  v_human boolean := public.is_human_admin(auth.uid());
  v_service boolean := coalesce(auth.role(), '') = 'service_role';
  v_exempt boolean;
  v_owner_alert boolean := public.is_owner_alert(new.item_type, new.recipient_type, new.recipient_label);
begin
  h := md5(coalesce(new.subject,'') || '|' || coalesce(new.body,'') || '|' || coalesce(new.channel,'') || '|' ||
           coalesce(new.recipient_type,'') || '|' || coalesce(new.recipient_id::text,'') || '|' || coalesce(new.recipient_label,''));

  -- Exempt: listed types written by back-end functions, or alerts to Olivia's fixed contacts (any writer).
  v_exempt := v_owner_alert or (v_service and exists (
    select 1 from public.exempt_message_types e
    where e.item_type = new.item_type and e.recipient_type = new.recipient_type
  ));

  if new.hours_window = 'urgent_cover' and lower(coalesce(new.created_by,'')) not in ('sammie','mia') then
    new.hours_window := 'standard';
  end if;

  if tg_op = 'INSERT' then
    -- Owner alerts go at any time (Olivia's decision, 8 Dec 2026); otherwise only a human can mark send-now.
    if v_owner_alert then new.send_now := true;
    elsif new.send_now and not v_human then new.send_now := false; end if;
    if new.status in ('approved','sending','sent') then
      if v_exempt then
        new.approval_basis := 'exempt'; new.approved_hash := h;
      elsif v_human then
        new.reviewed_by := v_uid; new.reviewed_at := now(); new.approval_basis := 'olivia'; new.approved_hash := h;
      else
        new.status := 'pending_approval'; new.approval_basis := null; new.approved_hash := null;
      end if;
    end if;
    return new;
  end if;

  -- UPDATE
  if new.status in ('sending','sent','failed','blocked_testing_mode')
     and new.status is distinct from old.status and v_uid is not null then
    raise exception 'Only the outbox sender can set status %', new.status;
  end if;

  if new.send_now and not old.send_now and not v_human and not v_owner_alert then
    raise exception 'Only a human admin can mark a message send-now';
  end if;

  if new.status = 'approved' and old.status is distinct from 'approved' then
    if old.status = 'sending' and v_service and old.approval_basis is not null and h is not distinct from old.approved_hash then
      null;  -- the sender returning a claimed, still-valid message to the queue (retry)
    elsif v_exempt then
      new.approval_basis := 'exempt'; new.approved_hash := h;
    elsif v_human then
      new.reviewed_by := v_uid; new.reviewed_at := now(); new.approval_basis := 'olivia'; new.approved_hash := h;
    else
      raise exception 'Only a human admin can approve this message';
    end if;
  end if;

  if old.status = 'approved' and new.status = 'approved' and new.approval_basis is distinct from 'exempt'
     and h is distinct from old.approved_hash then
    new.status := 'pending_approval'; new.approved_hash := null; new.approval_basis := null;
    new.reviewed_by := null; new.reviewed_at := null; new.send_now := false;
  end if;

  if new.status = 'sending' and old.status = 'approved' and h is distinct from old.approved_hash then
    raise exception 'Message changed since approval';
  end if;

  return new;
end;
$function$;

-- Candidate cancels a confirmed shift: alert Olivia straight away (was: waited for approval).
create or replace function public.handle_candidate_shift_cancellation()
returns trigger language plpgsql security definer set search_path = public as $function$
DECLARE v_temp_shift_id uuid; v_candidate_name text; v_client_name text; v_date_label text; v_message text; v_contact text;
BEGIN
  IF OLD.status = 'cancelled' OR NEW.status != 'cancelled' THEN RETURN NEW; END IF;
  IF OLD.source = 'crm_invite' AND OLD.status IN ('offered') THEN RETURN NEW; END IF;
  v_temp_shift_id := NEW.temp_shift_id;
  IF v_temp_shift_id IS NULL THEN
    SELECT id INTO v_temp_shift_id FROM temp_shifts WHERE booking_id = NEW.booking_group_id AND candidate_id = NEW.candidate_id AND shift_date = NEW.shift_date LIMIT 1;
  END IF;
  IF v_temp_shift_id IS NOT NULL THEN
    UPDATE temp_shifts SET candidate_id = NULL, shift_status = 'unfilled', status = 'unfilled', updated_at = now()
     WHERE id = v_temp_shift_id AND candidate_id = NEW.candidate_id;
    IF NOT EXISTS (SELECT 1 FROM shift_offers WHERE booking_group_id = NEW.booking_group_id AND candidate_id = NEW.candidate_id AND id <> NEW.id AND status IN ('pending','accepted','confirmed')) THEN
      UPDATE shift_shortlist SET status = 'declined' WHERE booking_id = NEW.booking_group_id AND candidate_id = NEW.candidate_id;
    END IF;
  END IF;
  SELECT concat_ws(' ', first_name, last_name) INTO v_candidate_name FROM candidates WHERE id = NEW.candidate_id;
  SELECT company_name INTO v_client_name FROM clients WHERE id = NEW.client_id;
  v_date_label := COALESCE(to_char(NEW.shift_date, 'Dy, FMDD Mon'), NEW.shift_date::text);
  v_message := COALESCE(NULLIF(btrim(v_candidate_name), ''), 'Candidate') || ' has cancelled their confirmed shift on ' || v_date_label || ' at ' || COALESCE(NULLIF(btrim(v_client_name), ''), 'the client') || '.'
    || COALESCE(' Reason: ' || NULLIF(btrim(NEW.cancellation_reason), ''), '') || ' The shift is now unfilled.';
  INSERT INTO activity_log (entity_type, entity_id, activity_type, description, source, created_at)
  VALUES ('booking', NEW.booking_group_id, 'candidate_cancellation', jsonb_build_object(
    'candidate_id', NEW.candidate_id, 'candidate_name', COALESCE(NULLIF(btrim(v_candidate_name), ''), 'Unknown'),
    'client_name', COALESCE(NULLIF(btrim(v_client_name), ''), 'the client'), 'shift_date', NEW.shift_date,
    'original_status', OLD.status, 'cancelled_at', COALESCE(NEW.cancelled_at, now()), 'cancellation_reason', NEW.cancellation_reason,
    'within_24h', NEW.cancellation_within_24h, 'source', 'app')::text, 'app', now());
  IF OLD.status = 'confirmed' AND NEW.cancelled_by = 'candidate' THEN
    -- An alert must never block the candidate's cancellation.
    BEGIN
      FOR v_contact IN SELECT c FROM system_settings s, jsonb_array_elements_text(s.value) c WHERE s.key = 'owner_alert_contacts' LOOP
        INSERT INTO public.outbox (created_by, entity_type, entity_id, item_type, channel, recipient_type, recipient_label, subject, body, level, status)
        VALUES ('system', 'booking', NEW.booking_group_id, 'internal_notice',
                CASE WHEN v_contact LIKE '%@%' THEN 'email' ELSE 'whatsapp' END,
                'olivia', v_contact, 'Shift cancelled: ' || v_date_label, v_message, 1, 'approved');
      END LOOP;
    EXCEPTION WHEN others THEN
      RAISE WARNING 'candidate cancellation alert not queued: %', SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$function$;
