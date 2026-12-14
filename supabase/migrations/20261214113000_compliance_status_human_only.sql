-- Elliot (CTO), 14 Dec 2026. ALREADY APPLIED to the live database (recorded here for history). Olivia's rule:
-- only a human can set a compliance item to approved / rejected / not required. AI agents (profiles.is_ai) and
-- system calls can only record 'uploaded' / 'not_submitted'. Reference outcomes arrive via the references sync
-- (nested trigger, allowed); manage-reference only lets a human approve/reject. Candidates are only notified on
-- approved/rejected, so nothing reaches a candidate until a person decides.
create or replace function public.compliance_status_human_only()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cols text[] := array['right_to_work','proof_of_id','proof_of_address_1','proof_of_address_2','passport_photo',
    'ni_number_check','dbs_certificate','dbs_update_service_check','childrens_barred_list','qualification_certificates',
    'paediatric_first_aid_cert','safeguarding_training_cert','work_reference_1','work_reference_2','character_reference'];
  c text; v_new jsonb; v_old jsonb; changed boolean := false;
begin
  if public.is_human_admin(auth.uid()) or pg_trigger_depth() > 1 then
    return new;
  end if;
  v_new := to_jsonb(new);
  v_old := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  foreach c in array cols loop
    if (v_new->>c) is distinct from (v_old->>c) and (v_new->>c) in ('approved','rejected','not_required') then
      v_new := jsonb_set(v_new, array[c], coalesce(v_old->c, to_jsonb('not_submitted'::text)));
      changed := true;
    end if;
  end loop;
  if changed then
    new := jsonb_populate_record(new, v_new);
  end if;
  return new;
end $$;
revoke execute on function public.compliance_status_human_only() from public, anon, authenticated;
drop trigger if exists trg_compliance_status_human_only on public.compliance_checklists;
drop trigger if exists trg_0_compliance_status_human_only on public.compliance_checklists;
create trigger trg_0_compliance_status_human_only before insert or update on public.compliance_checklists
  for each row execute function public.compliance_status_human_only();
