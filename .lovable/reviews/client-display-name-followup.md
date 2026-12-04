# Remaining Burro App update

The shared database now has `clients.display_name`. Candidate RPCs (`candidate_shift_clients`, `candidate_open_shifts`) resolve the candidate-facing name while retaining their existing output keys. The candidate dashboard, booking cards, shift details, schedules, timesheets and support lookups already consume these RPCs. CRM queries still use the stored `company_name`.

CRM database invitation and decision notification triggers and the existing `cancel-shift-booking` sender now resolve Display name first.

One older sender belongs to Burro App and cannot be changed through this CRM checkout:

- In `supabase/functions/notify-new-shift/index.ts`, add `display_name` to both client lookups currently selecting `company_name, latitude, longitude`.
- Set `clientName` to `client?.display_name?.trim() || client?.company_name || ''`.
- Set `locationLabel` to `client.display_name?.trim() || client.company_name || ''`.
- Preserve all invitation, notification, distance and deduplication rules; deploy the existing function from Burro App.

Until that existing sender is updated, it may still use an internal client name in older invitation notifications. Shared candidate screen reads and CRM-generated notifications already use the display-name fallback.