-- Elliot (CTO), 14 Dec 2026. ALREADY APPLIED. Removes 20261214190000_owner_alert_reference_received:
-- it duplicated the formatted email that the receive-reference function already sends to hello@burrostaffing.co.uk.
select cron.unschedule('reference-received-alert-sweep');
drop trigger if exists trg_reference_received_alert on public."references";
drop function if exists public.trg_reference_received_alert();
drop function if exists public.sweep_reference_received_alerts();
drop function if exists public.queue_reference_received_alert(uuid);
