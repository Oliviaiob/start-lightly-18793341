-- Elliot (CTO), 14 Dec 2026. ALREADY APPLIED to the live database.
-- The candidate app saves dbs_status and dbs_update_service; the CRM reads has_dbs and
-- dbs_update_service_registered. Copy the app answers across whenever they are saved.
-- CRM-only records (dbs_status null) are left alone. Backfilled Faridat, Lashana and the test account.
create or replace function public.sync_app_dbs_answers()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.dbs_status is not null and (tg_op = 'INSERT'
     or new.dbs_status is distinct from old.dbs_status
     or new.dbs_update_service is distinct from old.dbs_update_service) then
    new.has_dbs := (new.dbs_status = 'yes');
    new.dbs_update_service_registered := (new.dbs_status = 'yes' and coalesce(new.dbs_update_service, false));
  end if;
  return new;
end $$;

drop trigger if exists trg_sync_app_dbs_answers on public.candidates;
create trigger trg_sync_app_dbs_answers before insert or update of dbs_status, dbs_update_service
  on public.candidates for each row execute function public.sync_app_dbs_answers();
