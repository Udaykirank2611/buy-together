# Dealationship media deployment investigation and rollout

## Observed failure and root-cause boundary

Checked on 28 November 2026 against `https://delationship.vercel.app`:

| Request | Observed result before this rollout |
| --- | --- |
| `/` | HTTP 200 |
| `/auth/callback` | HTTP 200 |
| The supplied `/api/public/media/listing-images/...jpeg` | HTTP **500**, HTML containing the application's custom `This page didn't load` error page |
| `/api/public/media/attachments/invalid.jpeg` | HTTP **404**, plain text `Image not found.` from the media handler |

**The currently deployed route is not missing from Vercel.** An invalid path reaches its exact handler response. The valid path throws and is caught by `src/server.ts`. Therefore the current failure is inside the valid-image server execution path, not a Vercel routing 404. The original reported 404 was not reproduced for the supplied valid path.

The exact exception cannot be confirmed without the Vercel runtime logs or environment settings. The existing privileged client throws when `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` is absent; this is the most likely configuration problem, because browser database reads use the existing embedded publishable client configuration and can succeed without either server variable. A storage download returning an ordinary error would previously return a plain-text 404, not this HTML 500. A server import/runtime exception is another possibility. Do not describe missing credentials as definitively proven until Vercel logs or the new diagnostic response confirm it.

The same object downloads locally as HTTP 200, `image/jpeg`, and decodes to 1280 × 1280. This verifies the existing bucket, object path, and local credentials without changing any stored data.

## Architecture audit

- Route: `src/routes/api/public/media.$bucket.$.ts`, declared as `/api/public/media/$bucket/$` with a GET server handler.
- `src/routeTree.gen.ts` already imports and registers that route correctly. It was not edited.
- `src/server.ts` remains the TanStack server-entry wrapper. Its `fetch` entry continues handling SSR, API routes, and server functions; no alternate authentication system was added.
- The installed `@lovable.dev/vite-tanstack-config` already includes TanStack Start and Nitro. Its installed version supports Nitro platform detection and a `vercel` preset outside Lovable, while Lovable pins its own output target. No duplicate plugin or replacement adapter was installed.
- Before this change there was no repository `vercel.json`. Vercel dashboard settings were not accessible for inspection.
- `/api/public/media/...` is the only explicit server API route currently in `src/routes/api/`.
- Other server operations are `approveImageUpload` in `src/bt/data/moderation.functions.ts` and travel email request/confirmation in `src/bt/travel/mail.functions.ts`. They also need the full-stack server artifact and their existing server variables. They were not functionally changed.
- Existing browser database writes, RLS, OAuth handling, image approval, listings, private buckets, chats, and UI remain unchanged.

## Changes and files

| File | Change |
| --- | --- |
| `src/routes/api/public/media.$bucket.$.ts` | Check required runtime variable presence inside the handler; issue a safe non-cacheable 503 when absent; preserve lazy privileged-client loading and the public-image allowlist. |
| `src/lib/media-response.ts` | Testable shared image-response handling; original image bytes and immutable success caching; non-cacheable failures; safe error markers without raw provider details. |
| `vite.config.ts` | Explicitly require the existing Nitro deployment adapter, preserving the existing server entry and Lovable-managed preset. |
| `package.json` | Add `build:vercel` to select `NITRO_PRESET=vercel` and verify emitted full-stack output; add `verify:vercel`. |
| `vercel.json` | Select TanStack Start, run `bun run build:vercel`, and leave output directory auto-detected rather than publishing only static pages. No SPA rewrites or preview-domain proxy. |
| `scripts/verify-vercel-output.mjs` | Fail deployment if Build Output API v3, server fallback routing, function configuration, or emitted entry is missing for media, server-function, or OAuth callback paths. |
| `src/test/media-response.test.ts` | Check image bytes, avatar access, attachment exclusion, path restrictions, missing objects, non-images, safe failures, and missing runtime configuration. |
| `src/test/vercel-deployment.test.ts` | Check generated-style full-stack output; reject static-only, missing-function, SPA-rewrite, and cross-domain-proxy outputs. |
| `src/test/setup.ts` | Guard browser-only test shims so server-response tests can run in a Node test environment without changing browser test behavior. |
| `AGENTS.md`, `roadmap.md`, this report | Document deployment rules, outstanding rollout, and evidence. |

All returned media responses now carry `X-Dealationship-Media`:

| Marker | Status | Meaning |
| --- | --- | --- |
| `ok` | 200 | Image downloaded and delivered. |
| `invalid-path` | 404 | Bucket/path is not allowed; storage is not accessed. |
| `not-found` | 404 | Storage returned an error, no object, or a non-image. Check function logs/storage configuration if the object is known to exist. |
| `configuration` | 503 | Required server variable absent; logs name missing variables, never values. |
| `unavailable` | 503 | Download/import threw; generic safe logging, no raw secret-bearing error. |

No marker with Vercel's own `NOT_FOUND` response means the request did not reach this handler. HTML `This page didn't load` means a failure outside the new media handling or an older deployment. Failure responses are `Cache-Control: no-store`; successful images retain `public, max-age=31536000, immutable` and `nosniff`.

## Required Vercel environment variables

Add variables in Vercel → Project → Settings → Environment Variables for Production and Preview, and Development if using Vercel local tools. Lovable secrets do not automatically transfer to Vercel.

### Required for this media endpoint

| Name | Value/source | Exposure |
| --- | --- | --- |
| `SUPABASE_URL` | `https://vvehwbwmcorsudyscmri.supabase.co` — the existing project | Server |
| `SUPABASE_SERVICE_ROLE_KEY` | Existing project's service-role/secret key from secure Supabase settings | **Server secret; never prefix with `VITE_`, commit, or share in chat** |

### Optional ad thumbnails on custom domains and Lovable builds

Listing cards request a 640-pixel thumbnail from [Vercel Image Optimization](https://vercel.com/docs/image-optimization) when the website or app media origin is on `*.vercel.app`. For a custom domain or Lovable build, set the corresponding public build variable to the verified HTTPS origin of the Vercel deployment for **the same environment and Supabase project**. Use the origin alone, without a path, token or query.

- Website builds use `VITE_THUMBNAIL_ORIGIN`.
- Expo builds use `EXPO_PUBLIC_THUMBNAIL_ORIGIN` and keep `EXPO_PUBLIC_LOVABLE_API_URL` for the existing API and full-size photos.

Check that a card requests `/_vercel/image` with width 640 and quality 75. Expanding the photo must still load the full-size source. The optimizer only accepts the existing moderated listing route and public vehicle covers. Private previews, avatars and attachments bypass it. Unconfigured hosts use the original image. A failed thumbnail retries the original. Monitor image optimization usage in Vercel after rollout.

### Required for other existing server features

| Name | Used by |
| --- | --- |
| `SUPABASE_PUBLISHABLE_KEY` | Existing authenticated server middleware; use the publishable key for the same project. |
| `LOVABLE_API_KEY` | Existing AI image approval; configure securely for external hosting without changing the approval logic. |
| `RESEND_API_KEY` | Existing guest travel waitlist email delivery, if enabled. |
| `TRAVEL_WAITLIST_FROM` | Existing verified Resend sender, if email is enabled. |
| `TRAVEL_PUBLIC_ORIGIN` | Actual site origin, e.g. `https://delationship.vercel.app`, for existing email confirmation links. Update if that feature moves to a custom domain. |
| `TRAVEL_TRUST_CLOUDFLARE_IP` | Leave unset/false on Vercel; do not trust a client-supplied Cloudflare IP header. |

The generated browser Supabase singleton currently embeds the public URL/key. Browser data reads and OAuth do **not** prove the server variables are configured. This task does not rewrite that generated client or change OAuth settings. `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` are safe public conventions if used elsewhere, but cannot replace unprefixed runtime variables. Google client secrets stay in the existing Supabase provider configuration, never in frontend code.

`NITRO_PRESET=vercel` is supplied by the build command; no duplicate environment setting is needed. Never transfer Lovable-only sandbox variables such as `LOVABLE_NITRO_PRESET` into external CI.

## Manual setup and redeployment

1. Ensure Vercel is connected to the repository/branch receiving this commit and its Root Directory points at the folder containing `package.json` and `vite.config.ts`.
2. Use Node.js **24.x** in Vercel project settings (compatible with installed Vite and Nitro). Install all dependencies, including build-time dev dependencies; the repository uses `bun.lock`. Do not run a production-only install before building.
3. Add the server variables above securely. At minimum, the media endpoint needs the existing project's `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
4. Let repository `vercel.json` select TanStack Start and `bun run build:vercel`. Remove stale dashboard overrides that publish `dist`, `dist/client`, or `.output/public` alone, or any catch-all `/index.html` rewrite. Output directory should be automatically detected, using `.vercel/output/config.json` as the Build Output API artifact rather than treating that directory as static files.
5. Redeploy the latest commit from Vercel, disabling the old build cache for the first rollout. Environment changes affect the newly redeployed deployment, not the old one.
6. Confirm build logs show the Nitro **vercel** target and the verifier's success line. The artifact should include `.vercel/output/config.json`, `static/`, and `functions/__server.func/` with `.vc-config.json` and its `index.mjs` entry (installed Nitro's current names).
7. Open the exact image URL below. It must return HTTP 200, `Content-Type: image/jpeg`, and `X-Dealationship-Media: ok`; inspect the new marker/logs if it fails.
8. Check a real listing photo, approved upload, page refresh, and `/auth/callback` on the redeployed domain. Do not change existing OAuth or bucket privacy to fix an image-delivery failure.

```text
https://delationship.vercel.app/api/public/media/listing-images/72412cc6-7d74-4e6f-a231-07449f9589d1/d81e3b63-ccc9-4fdd-9f4f-6e3af4e1589f.jpeg
```

The media URL is same-origin and contains no hardcoded Lovable domain. The same handler works on localhost, Lovable, Vercel, and future custom domains when the host runs the correct server artifact and has the existing project's secrets. No public bucket, new database, image deletion, or CORS workaround is needed.

## Testing and verification boundaries

- **Real local route:** supplied existing image HTTP 200; JPEG decoded at 1280 × 1280; original bucket/path unchanged.
- **Real local failures:** disallowed attachment path HTTP 404 `invalid-path`; nonexistent allowed object HTTP 404 `not-found`; both `no-store`.
- **Browser:** supplied image rendered visibly; home page and its existing imagery loaded; no captured page errors.
- **Automatic Lovable checks:** current post-change build signal reported `build OK`. No manual project production build was executed: this environment requires its automatic checks instead.
- **Vercel configuration:** current official schema accepts `framework: tanstack-start` and `outputDirectory: null`; installed adapter/preset source and generated-style fixture tests were inspected.
- **Production Vercel build/artifact:** not yet executed here; no Vercel deployment access was available. The new build command runs the output verifier in Vercel CI. A fixture test is not proof of a real Vercel artifact.
- **Redeployed Vercel endpoint:** not verified; current pre-rollout observation is HTTP 500 for the existing image. Runtime logs/environment settings remain needed to confirm the precise thrown cause.
- **Regression suite:** `bunx vitest run --maxWorkers=2` passed **131 tests across 27 files**, including 16 new media/deployment tests. Existing RoomWorkspace tests emitted React `act(...)` warnings but passed; no unrelated changes were made to suppress them.
- **Image preservation:** the real downloaded image has the same SHA-256 digest as the pre-change local download. Existing `/auth/callback`, `/login`, `/rooms`, and `/travel` routes still returned HTTP 200 locally.

## References

- [Vercel: Deploy a TanStack Start app](https://vercel.com/kb/guide/deploy-a-tanstack-start-app-to-vercel)
- [TanStack Start hosting](https://tanstack.com/start/latest/docs/framework/react/guide/hosting)
- Installed Nitro Vercel preset documentation: `node_modules/nitro/dist/docs/1.deploy/2.providers/21.vercel.md`.
