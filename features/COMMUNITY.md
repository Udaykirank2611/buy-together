# Room Sharing and Travel & Tourism

## Pages and workflows

| Page | What it does |
| --- | --- |
| `/rooms` | Search and filter approved vacancies and requirements by locality, approximate distance, monthly cost, deposit, availability and roommate preferences. Switch between list and map views. |
| `/rooms/new`, `/rooms/<id>/edit` | Create any of four post types, save a private draft, split rent and expenses, upload and arrange photos, preview the public details and submit for review. |
| `/rooms/<id>`, `/rooms/safety` | Compare per-person costs, review house rules and preferences, save or report a listing and send a private interest request. The safety guide covers visits, deposits and agreements. |
| `/dashboard/rooms` | Manage posts and vacancies, see recorded views, accept or decline requests, close a connection, manage saved rooms and control optional preferences. |
| `/dashboard/messages` | Use the existing inbox. An accepted room request creates a two-person conversation with a link to the listing. Filling a vacancy is a separate owner action. |
| `/admin/rooms` | Review and moderate listings, act on reports, suspend abusive posters, manage categories, amenities and expiry, and inspect aggregate statistics and the audit log. |
| `/travel`, `/travel#waitlist`, `/admin/travel` | Explore upcoming travel features and ten destinations, register or unsubscribe, and review consent and export registrations as an authorized administrator. |

The existing home navigation, global search and post chooser lead to both features. The profile links to separate accommodation preferences. All dates, costs, locations and metrics on room listings come from the marketplace database. Views count signed-in visitors once per listing per day and omit the owner.

## Applying the database changes

The feature branch contains ordered SQL for review. Apply the database changes before serving this frontend. Each file is one transaction and should be applied once.

1. Open a Lovable preview connected to a staging copy of the existing marketplace schema. Confirm it includes the existing profiles, roles, conversations, storage and content moderation migrations.
2. Ask Lovable to import and apply the five files in [rooms/db](rooms/db) in numeric order, then [travel/db/001_travel.sql](travel/db/001_travel.sql). These source files live outside the migration directory managed by Lovable. On an isolated PostgreSQL test copy the same files can be run with `psql -v ON_ERROR_STOP=1 -f <file>`.
3. Run the rollback-only [room lifecycle](rooms/tests/lifecycle.sql) and [travel lifecycle](travel/tests/lifecycle.sql) checks on the test copy. They need a privileged fixture connection and use the existing `anon`, `authenticated` and `service_role` database roles for access checks.
4. Confirm map tiles, photo moderation, account return URLs and guest email delivery on the intended preview origin. Use the same reviewed database changes in the existing Supabase project before promoting the frontend.
5. If pg_cron is enabled, the final room migration schedules the expiry and reminder job at 02:10 UTC daily on a UTC scheduler. Otherwise schedule `select public.room_maintenance()` daily with the existing server scheduler. Public discovery checks the expiry timestamp on every search.

## Data and access

- Listings, preferences, interests, saves, views and settings have dedicated RLS-enabled tables. Photos, amenities, the per-expense modes and integer-paise amounts live in the validated listing document. The transaction updates indexed location, vacancy and cost fields together. A snapshot of the last approved listing keeps later private edits out of historical conversations.
- Public room reads use limited projections. Authenticated writes enforce ownership, account status and rate limits. Coordinates are rounded to two decimals before storage. Exact-address fields are excluded. Approved images use existing signed uploads, file checks, moderation and storage policies.
- A partial unique index allows one pending or accepted request per user and listing. Accepting a request creates both chat memberships in the same transaction. Existing message RLS, blocking, unread states and notifications apply. Closing the connection disables new room messages.
- Rooms reuse marketplace reports, moderator roles and audit logs. Optional preferences and applicant messages are scoped to the participants. The dashboard shares lifestyle details with posters only when the applicant opts in.
- Travel adds a private waitlist, email verification challenges and launch flags. Only the preview and registration flags start enabled. See the [travel configuration and verification guide](travel/SETUP.md) for server secrets, email verification, CSV access and unsubscribe behavior.

## Operations and limits

Map views need a reachable tile service. A deployment can set its existing `VITE_MAP_STYLE_URL`; manual city and locality search works when GPS is unavailable. Approximate map positions cannot identify a particular flat. Photo approval uses the existing server-side Lovable gateway configuration. Existing Google sign-in uses the project's configured provider and redirect URLs.

Run `npm test`, `npm run build` and `node node_modules/typescript/bin/tsc --noEmit` to validate the application. The build regenerates TanStack's route tree. Both SQL suites run against PostgreSQL separately from the browser component tests. Real Google OAuth, external tile availability, delivery to a real mailbox and the hosted photo moderation service require a configured deployment.
