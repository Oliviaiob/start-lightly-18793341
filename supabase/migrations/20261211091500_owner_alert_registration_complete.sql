-- Elliot (CTO), 11 Dec 2026. ALREADY APPLIED to the live database (recorded here for history).
-- When a candidate finishes app registration (onboarding_complete becomes true), email each owner alert
-- contact (system_settings.owner_alert_contacts, currently hello@burrostaffing.co.uk) once per candidate,
-- via the outbox as an exempt internal_notice.
create or replace function public.alert_owner_registration_complete()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_contact text; v_name text; v_docs int; v_refs int; v_body text;
begin
  if not coalesce(new.onboarding_complete, false) then return new; end if;
  if tg_op = 'UPDATE' and coalesce(old.onboarding_complete, false) then return new; end if;
  if exists (select 1 from outbox where entity_type = 'candidate' and entity_id = new.id
             and item_type = 'internal_notice' and subject like 'Registration complete:%') then
    return new;
  end if;
  v_name := coalesce(nullif(btrim(concat_ws(' ', new.first_name, new.last_name)), ''), new.email, 'A candidate');
  select count(*) into v_docs from candidate_documents where candidate_id = new.id;
  select count(*) into v_refs from candidate_references where candidate_id = new.id;
  v_body := v_name || ' has completed their registration in the Burro app.' || chr(10) || chr(10)
    || 'Email: ' || coalesce(new.email, '-') || chr(10)
    || 'Phone: ' || coalesce(new.phone, '-') || chr(10)
    || 'Postcode: ' || coalesce(new.postcode, '-') || chr(10)
    || 'Documents uploaded: ' || v_docs || chr(10)
    || 'Referees added: ' || v_refs || ' (reference requests are paused, so chase these yourself)' || chr(10) || chr(10)
    || 'Review their compliance in the CRM: https://crm.burrostaffing.co.uk/candidates/' || new.id;
  begin
    for v_contact in select c from system_settings s, jsonb_array_elements_text(s.value) c where s.key = 'owner_alert_contacts' loop
      insert into public.outbox (created_by, entity_type, entity_id, item_type, channel, recipient_type, recipient_label, subject, body, level, status)
      values ('system', 'candidate', new.id, 'internal_notice',
              case when v_contact like '%@%' then 'email' else 'whatsapp' end,
              'olivia', v_contact, 'Registration complete: ' || v_name, v_body, 1, 'approved');
    end loop;
  exception when others then
    raise warning 'registration complete alert not queued: %', sqlerrm;
  end;
  return new;
end $$;
revoke execute on function public.alert_owner_registration_complete() from public, anon, authenticated;
drop trigger if exists trg_alert_owner_registration_complete on public.candidates;
create trigger trg_alert_owner_registration_complete after insert or update of onboarding_complete on public.candidates
  for each row execute function public.alert_owner_registration_complete();
