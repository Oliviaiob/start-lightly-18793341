-- Elliot (CTO), 9 Dec 2026.
-- Candidates could mark their own documents "approved" and set themselves compliant / active / DBS-verified
-- from the app, which unlocks shift booking. These guards stop that. Staff, agents (service role) and
-- system jobs (no signed-in user) are not affected.

create or replace function public.candidate_self_service_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role'
     or exists (select 1 from public.user_roles where user_id = auth.uid() and role::text in ('admin','owner')) then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status_perm := null; new.compliance_status := null;
    new.dbs_verified := null; new.dbs_verified_date := null; new.dbs_next_check_due := null;
    new.right_to_work_verified := null; new.right_to_work_verified_date := null;
    new.is_starred := false; new.hourly_rate := null; new.assigned_recruiter_id := null;
    new.recruiter_personality_notes := null; new.career_aspiration_notes := null; new.notes := null;
    new.archived_at := null; new.created_by := null;
    if new.status_temp is not null and new.status_temp not in ('pending_compliance','unqualified') then
      new.status_temp := 'pending_compliance';
    end if;
    return new;
  end if;

  -- UPDATE: staff-only fields always keep their existing values.
  new.status_perm := old.status_perm; new.compliance_status := old.compliance_status;
  new.dbs_verified := old.dbs_verified; new.dbs_verified_date := old.dbs_verified_date; new.dbs_next_check_due := old.dbs_next_check_due;
  new.right_to_work_verified := old.right_to_work_verified; new.right_to_work_verified_date := old.right_to_work_verified_date;
  new.is_starred := old.is_starred; new.hourly_rate := old.hourly_rate; new.assigned_recruiter_id := old.assigned_recruiter_id;
  new.recruiter_personality_notes := old.recruiter_personality_notes; new.career_aspiration_notes := old.career_aspiration_notes;
  new.notes := old.notes; new.archived_at := old.archived_at; new.created_by := old.created_by;
  new.source := old.source; new.candidate_user_id := old.candidate_user_id; new.user_id := old.user_id;
  -- The app may only switch between "unqualified" and "pending compliance", and only before Burro has moved them on.
  if new.status_temp is distinct from old.status_temp then
    if not (coalesce(old.status_temp, 'pending_compliance') in ('pending_compliance','unqualified')
            and new.status_temp in ('pending_compliance','unqualified')) then
      new.status_temp := old.status_temp;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_candidate_self_service_guard on public.candidates;
create trigger trg_candidate_self_service_guard before insert or update on public.candidates
  for each row execute function public.candidate_self_service_guard();

create or replace function public.candidate_document_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role'
     or exists (select 1 from public.user_roles where user_id = auth.uid() and role::text in ('admin','owner')) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if coalesce(new.status, 'pending') not in ('pending','uploaded') then new.status := 'pending'; end if;
    new.ai_notes := null; new.checked_at := null;
    return new;
  end if;
  -- A candidate may only mark an older upload as superseded; Burro decides everything else.
  if new.status is distinct from old.status
     and not (new.status = 'superseded' and old.status in ('pending','uploaded')) then
    new.status := old.status;
  end if;
  new.ai_notes := old.ai_notes; new.checked_at := old.checked_at; new.candidate_id := old.candidate_id;
  return new;
end $$;

drop trigger if exists trg_candidate_document_guard on public.candidate_documents;
create trigger trg_candidate_document_guard before insert or update on public.candidate_documents
  for each row execute function public.candidate_document_guard();

revoke execute on function public.candidate_self_service_guard() from public, anon, authenticated;
revoke execute on function public.candidate_document_guard() from public, anon, authenticated;
