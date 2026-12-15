-- Applied to Burro (ltpsljknjenpomsxixlx) on 15 Dec 2026 via MCP. Recorded here for history.
-- Temp status simplified (Olivia): pending / active / inactive / blocked.
-- "Unqualified" is a qualification fact (candidates.is_unqualified), not a status.

create or replace function public.normalise_status_temp()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status_temp in ('pending_compliance','compliance_in_progress','compliance_review','unqualified') then
    new.status_temp := 'pending';
  elsif new.status_temp = 'placed' then
    new.status_temp := 'active';
  end if;
  return new;
end $$;
drop trigger if exists trg_00_normalise_status_temp on public.candidates;
create trigger trg_00_normalise_status_temp before insert or update of status_temp on public.candidates
  for each row execute function public.normalise_status_temp();

alter table public.candidates drop constraint if exists candidates_status_temp_check;
update public.candidates set is_unqualified = true where status_temp = 'unqualified' and coalesce(is_unqualified, false) = false;
update public.candidates set status_temp = 'pending' where status_temp in ('pending_compliance','compliance_in_progress','compliance_review','unqualified');
update public.candidates set status_temp = 'active' where status_temp = 'placed';
alter table public.candidates alter column status_temp set default 'pending';
alter table public.candidates add constraint candidates_status_temp_check
  check (status_temp is null or status_temp in ('pending','active','inactive','blocked'));

-- candidate_self_service_guard: candidates can never change status_temp (INSERT forces 'pending').
-- activate_candidate_on_compliance_complete: only Pending -> Active; never overrides Inactive/Blocked.
-- block_shift_offers_for_blocked + trigger a0_block_shift_offers_for_blocked on shift_offers.
-- burro_private.candidate_open_shifts(): hides open shifts from blocked candidates.
-- (Full function bodies as applied are in the database; see pg_get_functiondef.)
