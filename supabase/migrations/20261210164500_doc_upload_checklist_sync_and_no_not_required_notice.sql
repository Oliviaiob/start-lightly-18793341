-- Elliot (CTO), 10 Dec 2026. ALREADY APPLIED to the live database (recorded here for history).
-- 1) Candidate uploads now mark their compliance checklist item "uploaded" (the sync step ran with the
--    candidate's permissions, which can't change the checklist). It can only ever set "uploaded", never "approved".
-- 2) Candidates are no longer notified when an item is marked "not required" (Olivia's request).
alter function public.sync_doc_to_compliance() security definer;
revoke execute on function public.sync_doc_to_compliance() from public, anon, authenticated;
-- trigger_notify_compliance_status: notifiable states reduced to ARRAY['approved','rejected'] (full body applied via apply_migration).
