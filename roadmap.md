# Content safety

- [x] Add reusable English, Telugu, and Hindi text screening with tests.
- [x] Enforce text screening inside the database write function so bypassed clients cannot publish unsafe text.
- [x] Check every image once before upload and issue a short-lived approved upload token; fail closed without publishing unclear images.
- [x] Apply checks to listings, profiles, messages, reports, avatars, and attachments; show a clear safe error.
- [x] Verify tests, build, and the real upload/listing flow.
