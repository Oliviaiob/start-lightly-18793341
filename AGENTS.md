<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep brand identity and asset URLs in `src/lib/brand.ts` and colours in `src/styles.css`; shared sources keep pages, exports, and metadata consistent without renaming persisted identifiers.
- Use `src/lib/candidate-sectors.ts` for selectable candidate sectors and industry preferences so forms and filters offer the same ordered choices.
- Recruiter shift invitations use the public invoker RPC backed by a staff-authorised private function; keep invitation creation atomic and reuse the existing offer notification and acceptance triggers.
- Booking and shift writes must not create candidate offers; only the explicit invitation RPC and candidate application workflow create them, preventing automatic invitation broadcasts.
- Use `src/lib/shift-applications.ts` to distinguish candidate responses from unanswered invitations in booking displays; render invitations from offers without inserting shortlist rows.
- Use the shared quarter-hour time input for booking date and per-date time selections; explicit minute choices avoid browser-native time pickers ignoring minute steps.
- Resolve candidate-facing client names in the shared database function/RPC projections and `src/lib/client-names.ts` for CRM-sent notifications, preserving response keys for candidate-app compatibility; internal queries continue reading the stored company name.

- Use the shared booking role input and `src/lib/booking-roles.ts` for booking and per-date selections; preserve existing keys and save validated Other text in the existing text field without changing matching logic.
- Format dashboard, candidate profile and notification-menu activity descriptions with `src/lib/activity-description.ts`; app JSON metadata must become readable text while preserving the recorded event type and each view's wording.

- Use the shared candidate profile edit dialog and allowlisted profile values for both profile Edit controls; this keeps writes limited to editable details and shows success only after Supabase returns the saved record.

- Candidate archiving uses archived_at and an authenticated server function with an admin role check; filter normal discovery queries, but retain by-ID historical lookups and linked records.

- Keep /auth as the only public page; every CRM page stays under the unchanged _authenticated staff gate, and retired application/reference/manager-approval routes must not be recreated.
- Parse manager rejection details with src/lib/timesheet-manager-rejection.ts from the latest matching status log, avoiding stale submission-level manager details.
- Timesheet hours corrections, void and resend rules live in src/lib/timesheet-hours-edit.ts; all timesheet changes are staff-initiated button actions, never automatic.
