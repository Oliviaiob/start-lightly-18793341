# Roadmap

- [x] Read candidate app payment submissions and show Outstanding/Submitted instead of the bank-link token status.
- [x] Remove the bank-details URL and copy-link action; add an on-demand admin payroll view.
- [x] Verify payment-status and admin-access behaviour: status tests, policy inspection, TypeScript and preview builds passed; signed-in visual checks unavailable with user-managed authentication.

- [x] Collapse compliance Latest Activity panels by default and add recent-activity markers to candidate rows.
- [x] Add a timestamped candidate activity feed to each candidate compliance page.
- [x] Verify compliance activity behaviour: four targeted tests, TypeScript and preview builds passed; signed-in visual checks unavailable because this project uses user-managed authentication.

- [x] Rename client name labels and add optional candidate-facing display name to Add/Edit Client.
- [x] Apply display-name fallback to shared candidate reads and CRM invitation/decision/cancellation notifications without changing internal names.
- [x] Verify name rules with rollback-only database tests; signed-in Add/Edit Client checks unavailable because this user-managed login service cannot supply a test session.
- [ ] Update Burro App's legacy `notify-new-shift` push sender to select `display_name` and use its trimmed value before `company_name` in both client lookups. Blocked: cross-project snapshots are read-only, and importing its function here is not permitted; open Burro App to make this remaining change.

- [x] Remove automatic shift invitations on booking/shift creation; rollback-only database checks verified empty applications on create/update, manual invites, and independent applications; signed-in viewing unavailable.

- [x] Separate recruiter shift invitations from candidate applications; database invitation/acceptance/application checks and eligibility tests passed; signed-in UI verification unavailable for the user-managed login service.

- [x] Replace candidate sector and specialism choices across existing forms and filters with the requested ordered list; preserve all other behaviour (candidate and temp filters, registration form, job industry selector; no Lists page or profile sector selector exists in this checkout).

- [x] Apply Burro Staffing branding, uploaded logos, colour system, and agency profile details without functionality changes.

- [x] Add "Forgot password?" link to the sign-in page so a forgotten password is recoverable from the app.
- [x] Clear all app code errors (18 link/route typing errors) — typecheck clean, build OK.
- [ ] Get Olivia signed in. Blocked: the app's login system cannot send email (no sender domain configured), so a password-reset link can't be delivered. She needs to set a new password in her Supabase dashboard (Authentication → Users → olivia@iobranding.co.uk), or configure an email sender so the in-app reset works.

- [x] Add candidate_first_name and candidate_last_name to the reference code lookup reply so the referee form shows the candidate's name. The project editor blocks creating supabase/functions/receive-reference/index.ts, so the owner applied the change in the Supabase dashboard; a live lookup now returns both names and a wrong referee name is still rejected.

- [x] Add administrator candidate archive/restore controls and an Archived candidates view; exclude archived profiles from normal discovery while preserving linked history.
- [x] Verify archive visibility and confirmation with simulated browser records, archive value/validation tests and clean preview checks. Live archive/restore writes could not be exercised because this user-managed sign-in cannot supply a test session.

- [x] Remove the five retired public routes; generated routes updated. Remaining CRM pages stay under the unchanged staff gate. Anonymous redirects and retired-page 404s passed browser checks.
- [x] Display manager_rejected in red and show latest logged manager/reason on timesheet detail. Three parsing tests, simulated staff/non-staff browser checks and preview build checks passed; no Supabase files, backend functions or database data were changed.
