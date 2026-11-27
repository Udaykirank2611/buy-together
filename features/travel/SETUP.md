# Travel & Tourism launch waitlist

The public preview lives at `/travel`. The registration form and guest unsubscribe option are at `/travel#waitlist`. Authorized administrators can view registration totals, daily registrations in Indian Standard Time, preferred destinations, travel interests and consent counts at `/admin/travel`.

## Database and feature flags

Apply the reviewed travel migration to the existing marketplace database after its authentication, profile, role and rate-limit migrations. The ordered travel source is [db/001_travel.sql](db/001_travel.sql). Use the repository’s normal deployment migration when the source is included there. Apply it once.

The `public.feature_flags` rows `travel.landing` and `travel.waitlist` default to enabled. The trip creation, trip joining, booking, payments and marketplace rows default to disabled. Those future capabilities have no public API or route. The responsible database operator can close registration by updating the `travel.waitlist` flag and its `updated_at` timestamp. Existing subscribers can still withdraw consent.

## Runtime configuration

Configure these variables on the TanStack Start server deployment. For the generated Cloudflare Worker, use a secret or variable binding on the Worker itself and deploy with the existing Node.js compatibility setting. Its runtime must expose the bindings through `process.env`, as used by the shared Supabase server client. For local development, supply the same names to the Vite server process. Keep credentials server-side.

| Variable                     | Purpose                                                                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`               | URL of the existing Supabase project.                                                                                                                                                                         |
| `SUPABASE_SERVICE_ROLE_KEY`  | Existing server-only Supabase credential for minting and redeeming guest challenges.                                                                                                                          |
| `RESEND_API_KEY`             | Server-only Resend key with permission to send from the verified sender domain.                                                                                                                               |
| `TRAVEL_WAITLIST_FROM`       | Mailbox on that verified domain, optionally including a display name.                                                                                                                                         |
| `TRAVEL_PUBLIC_ORIGIN`       | Canonical HTTPS origin for confirmation links, such as `https://buytogetherr.lovable.app`. Set a separate preview origin when testing. HTTP localhost is supported for development.                           |
| `TRAVEL_TRUST_CLOUDFLARE_IP` | Set to `true` on a Cloudflare-only ingress that overwrites `CF-Connecting-IP`. The default uses the server’s peer address. When an address is unavailable, requests share a conservative fallback rate limit. |

Verify the sending domain before enabling guest email in production. Domain configuration and sender requirements are documented by [Resend](https://resend.com/docs/dashboard/domains/introduction). For local delivery checks, use a verified test sender and a mailbox controlled by the tester. Automated tests capture the outbound email request in memory.

## Registration and withdrawal

- Signed-in members register with their existing account’s confirmed email. One row per normalized email and one row per account prevent duplicate registrations. A verified member registering after a guest signup claims the same entry. The member can unsubscribe from the same page.
- Guests give explicit consent before requesting a verification email. The form reports when the provider accepts the email. The subscriber must then open the link and press **Confirm registration**. Email readers can open the link for inspection without consuming it. The same flow verifies guest unsubscribe requests. Losing the original email does not prevent a fresh unsubscribe request.
- Tokens are random, single-use and valid for 30 minutes. Only a digest is stored. The token is supplied in a URL fragment and sent to the application server only when the user confirms. The form handles closed registration, expired links, repeated confirmations, mail failures and unconfigured senders. The limits are four email requests per address and thirty per visitor address per hour. IP-derived rate-limit keys are hashed with a server secret.
- Administrators can use **Export CSV** to download the private waitlist with email, consent state, consent version, registration and consent dates, interests and destinations. Filter to **Subscribed** immediately before sending launch notifications. Withdrawn records preserve the consent withdrawal date. Export requires the server’s admin check and row-level permissions on every result page. Spreadsheet formula characters are escaped.
- The waitlist stores launch consent. Delivery of the eventual public launch announcement is a separate action for the team launching the travel product.

## Verification

Run these tests from the repository root.

```sh
npm test -- src/bt/travel
psql -X -v ON_ERROR_STOP=1 -f features/travel/tests/lifecycle.sql
```

Point `psql` at an isolated local database with the marketplace baseline and travel migration applied. The database test creates fixture accounts inside a transaction and rolls it back. It exercises the actual SQL as anonymous, member, service and administrator roles. It verifies double opt-in, single-use and expired links, unique signups, account association, rate limits, consent withdrawal, flags, administrative aggregates and restrictions on access to other users’ contact details.

The UI and transport tests cover upcoming features and destination images, guest and member flows, unsubscribe, provider failures, the content and destination of a captured verification email, admin visibility and CSV formatting. For a deployed smoke test, use a mailbox you control, confirm a guest registration, check the **Subscribed** CSV row as an administrator, request a new unsubscribe link and confirm that the row now reads **Withdrawn**.

## Photo rights

The destination and hero photographs are served from `public/images/travel`. The travel page’s **Photography credits** list each photographer, original Wikimedia Commons file and license. The same source and attribution data are in [photos.ts](../../src/bt/travel/photos.ts). The thumbnails are displayed with a CSS crop. Creative Commons photographs and any modified copies retain the linked source license. The two photographs marked public domain are identified individually.
