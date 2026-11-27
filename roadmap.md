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
