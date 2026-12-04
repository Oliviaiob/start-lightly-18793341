# Roadmap

- [x] Remove automatic shift invitations on booking/shift creation; rollback-only database checks verified empty applications on create/update, manual invites, and independent applications; signed-in viewing unavailable.

- [x] Separate recruiter shift invitations from candidate applications; database invitation/acceptance/application checks and eligibility tests passed; signed-in UI verification unavailable for the user-managed login service.

- [x] Replace candidate sector and specialism choices across existing forms and filters with the requested ordered list; preserve all other behaviour (candidate and temp filters, registration form, job industry selector; no Lists page or profile sector selector exists in this checkout).

- [x] Apply Burro Staffing branding, uploaded logos, colour system, and agency profile details without functionality changes.

- [x] Add "Forgot password?" link to the sign-in page so a forgotten password is recoverable from the app.
- [x] Clear all app code errors (18 link/route typing errors) — typecheck clean, build OK.
- [ ] Get Olivia signed in. Blocked: the app's login system cannot send email (no sender domain configured), so a password-reset link can't be delivered. She needs to set a new password in her Supabase dashboard (Authentication → Users → olivia@iobranding.co.uk), or configure an email sender so the in-app reset works.
