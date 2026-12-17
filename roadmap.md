# Split-bill image review

- [x] Remove misleading stock photos from split offers and admin review; keep failed uploads from silently publishing and show the selected photo on final review.
- [x] Let split-bill uploads proceed privately with processing status.
- [x] Add admin approval/rejection with required reasons and owner notifications.
- [x] Check isolated database/privacy rules; leave full owner/admin and mobile flow testing to the user as requested.
- [x] Stop further testing and remove the temporary test account at the user's request.

# Media deployment

- [x] Diagnose the media route and external-hosting adapter configuration.
- [x] Add explicit Vercel deployment configuration and safe runtime diagnostics while preserving Lovable, private storage, and authentication.
- [x] Test media responses and deployment configuration; document verified results and redeployment requirements.
- [ ] Verify the redeployed Vercel media endpoint and exact runtime failure (requires Vercel secrets/logs and redeployment; domain is https://delationship.vercel.app).

# Content safety

- [x] Add reusable English, Telugu, and Hindi text screening with tests.
- [x] Enforce text screening inside the database write function so bypassed clients cannot publish unsafe text.
- [x] Check every image once before upload and issue a short-lived approved upload token; fail closed without publishing unclear images.
- [x] Apply checks to listings, profiles, messages, reports, avatars, and attachments; show a clear safe error.
- [x] Verify tests, build, and the real upload/listing flow.

# Offer sharing and chats

- [x] Make saved listings easy to open on desktop and mobile.
- [x] Replace bundle-price entry with price per piece and the owner's requested pieces.
- [x] Record requested pieces atomically, with owner removal and matching chat membership.
- [x] Name offer chats after the product and display its photo.
- [x] Run quantity/permission tests and verify the signed-in offer lifecycle.

# Google authentication

- [x] Harden Google initiation, callback initialization, safe redirects, and error handling using the existing client.
- [x] Reuse existing profiles and customer permissions; complete private contact/locality onboarding without phone verification.
- [x] Verify callback/session logic, logout cache isolation, permissions, and existing authentication through automated tests and signed-out browser checks.
- [x] Document changed files, exact provider URLs, deployment limitations, and test results.
- [ ] Complete real new/existing-user Google OAuth checks (requires provider configuration and user-driven Google consent).
- [x] Check direct callback deployment on the user's confirmed current origin, https://buytogetherr.lovable.app (HTTP 200; currently deployed code, not this unpublished update).
- [ ] Work on a separate feature branch (blocked: this workspace prohibits branch changes).

# Phone app (iPhone and Android)

- [ ] Add a phone app beside the website that shares its accounts, listings, rooms and chats.
- [ ] Match the website's look (Dealationship wordmark, colours, type).
- [ ] Sign-in, browse deals/groups/rooms, saved items and chats on the phone.
