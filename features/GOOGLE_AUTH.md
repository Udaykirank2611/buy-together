# Dealationship Google authentication — implementation and verification

## Current sign-in flow

Login and signup both offer **Continue with Google**. A phone number is optional during onboarding unless the buyer selects Cars or Bikes and Scooters. Buyers also confirm a contact number when expressing interest in a vehicle group. Marketplace administrators can view the number submitted for that group.

## Original Google OAuth rollout

The implementation notes, configuration steps and test results below describe the initial rollout, when the app still offered email and password.

Implemented in the existing application, using its existing connected Supabase project and shared client. **Actual new-user and existing-user Google consent/sign-in have NOT been completed in testing; this is not a claim that Google authentication is fully working.** The changes are saved to the connected workspace branch, not published. No live users, memberships, listings, or other database rows were changed or deleted during this request; no migration was necessary.

The request for a separate GitHub feature branch could not be followed: this workspace prohibits branch creation/switching. No Git history was rewritten. The user confirmed the current website URL remains https://buytogetherr.lovable.app; no separate Vercel URL or Vercel deployment configuration exists in this checkout.

## Implementation

- The login and signup pages use the existing `supabase.auth.signInWithOAuth` path, provider `google`, `queryParams: { prompt: 'select_account' }`, and **exactly** `${window.location.origin}/auth/callback`.
- A sanitized internal destination is carried separately in same-origin sessionStorage. Redirects are restricted to supported application paths; external URLs and unauthorized admin destinations fall back to the customer dashboard. Default Google login sends an authorized administrator to `/admin/cars` and other customers to `/dashboard`.
- `/auth/callback` already existed and was hardened rather than duplicated. It awaits the shared SDK's automatic URL/session initialization, then revalidates the user through Auth's `getUser()`, reloads the existing application profile, and redirects to onboarding when incomplete.
- **Code exchange ownership:** the SDK is the only code exchanger. The callback does not manually call `exchangeCodeForSession`, avoiding double exchanges. The generated shared client currently retains its default implicit OAuth flow; it has not been rewritten or duplicated. When that shared client is configured for PKCE, the same callback waits for the SDK's automatic exchange; this behavior was tested with an actual SDK instance, a stored verifier, and mocked Auth responses. A code still present after initialization is rejected rather than used with a stale session. PKCE was not enabled by changing generated configuration in this request.
- Cancellation, unavailable providers, expired links, unverified sessions and callback errors have safe visible error states. Provider error descriptions are not rendered verbatim.
- Supabase creates the auth account. The existing `auth_user_profile` trigger calls `bootstrap_profile()` to create the profile and owner-only preferences once. There is no frontend profile insert/upsert and no login-time overwrite of an existing profile.
- The existing trigger reads the Google name and avatar metadata, ignores role and phone-verification metadata, and leaves verification false. Email remains in Supabase Auth, accessible to the signed-in account rather than copied into public profiles.
- Existing completed email-signup profiles remain compatible. Supabase owns supported identity linking and verified-email conflict resolution. The application does not resolve users by public email lookup, manually merge accounts, or force-link unverified identities. Those provider-side cases still need real account tests.
- Customer is the existing default permission set: **no admin role row**. The role table currently supports `admin` only; no new `customer` role was added. Administrative authorization still uses the existing backend `is_admin()` and RLS, not Google/user-editable metadata.
- Google onboarding collects full name, mobile number, city, state, locality and optional shopping preferences. Mobile and locality are saved through the existing profile RPC into **owner-only `user_preferences.preferences`**, alongside `onboarding_complete`. Mobile is never written into public profiles or marked verified. The existing SMS/WhatsApp service paths were left unchanged; this work does not configure a phone provider.
- Saved items, listings, requests, room interests and chats continue to use the same authenticated user ID and existing APIs; there are no account migrations or data resets.
- The existing persistent session storage and token refresh settings are retained. Marketplace identity reads now call `getUser()` when a session is present. Both logout buttons cancel queries, clear private cached data, sign out, and replace navigation with `/login`; the existing store listener clears user-specific state.

## Exact provider setup

### Google Cloud Console — existing Web application OAuth client

Authorized JavaScript origins:

```text
https://buytogetherr.lovable.app
https://id-preview--68248897-6b4f-47d2-8d6e-663168f820f7.lovable.app
```

Authorized redirect URI (**Google returns to Supabase, not directly to the website**):

```text
https://vvehwbwmcorsudyscmri.supabase.co/auth/v1/callback
```

Consent-screen authorized domain: `vvehwbwmcorsudyscmri.supabase.co` as required by the Supabase Google configuration. Use scopes `openid`, `https://www.googleapis.com/auth/userinfo.email`, and `https://www.googleapis.com/auth/userinfo.profile`. If the Google app remains in Testing, add the real Google accounts used for testing as test users; publish its consent screen when ready for public use.

### Supabase — existing project only

1. Authentication → Providers → Google: enable the provider and enter your existing Google client ID and client secret **there**, never in frontend code or a `VITE_` variable.
2. Authentication → URL Configuration → Site URL:

```text
https://buytogetherr.lovable.app
```

3. Add these exact Redirect URLs, while retaining existing signup and password-recovery redirect entries:

```text
https://buytogetherr.lovable.app/auth/callback
https://id-preview--68248897-6b4f-47d2-8d6e-663168f820f7.lovable.app/auth/callback
```

Local development only, if you choose to test it:

```text
http://localhost:8080/auth/callback
```

No localhost origin is hardcoded into the application. The actual callback follows the browser's website origin.

4. Do not disable existing email/password authentication, change confirmation settings, enable unsafe linking, or grant admin privileges to Google metadata.
5. Test Google sign-in from the published website or preview opened in a new tab, not inside an editor iframe. The external preview URL returned HTTP 200 during this check, but its rendered sign-in content was not verified externally; localhost preview rendering was verified.

## Deployment

- Direct navigation to the currently published `/auth/callback?error=access_denied` returned **HTTP 200** and displayed sign-in recovery content. This proves the existing deployed callback path resolves, not that the new changes have been deployed.
- The existing TanStack Start routes, generated client, server entry and deployment configuration were preserved. No SPA catch-all rewrite or new Vercel configuration was added.
- This checkout targets Lovable-managed hosting; there is no independent Vercel deployment to test. If moving to Vercel later, deploy the TanStack Start server correctly rather than treating this full-stack application as the source repository's old static Vite SPA.
- Publish the updated application before production acceptance testing. No publication was performed as part of this request.

## Testing results

**Automated:** `bunx vitest run` — **115 tests passed across 25 files**. The platform's latest build/typecheck status is **build OK**; no manual build command was run because the platform owns that check. Existing offer, car, room, travel, chat, and moderation tests also passed. An existing room test emitted non-failing React `act` warnings; unrelated behavior was not changed.

| Requested check | Result and scope |
| --- | --- |
| New user Google signup | Real Google account consent not tested; existing signup trigger tested in an isolated local database with Google-style metadata. |
| Existing user Google login | Real OAuth not tested; callback reuses an existing profile without writing it in component tests. |
| Google account selection | Real browser click reached Google's sign-in page; captured request had `provider=google` and `prompt=select_account`. No Google account was entered. |
| Profile creation | Inspected the live trigger; local-database test verified one profile and one preferences row with name/avatar, no admin row and verification false. |
| Profile completion/onboarding | Component test completed required mobile/locality fields with no interests and reached the dashboard; private storage payload independently tested. Not verified with a live Google account. |
| Existing accounts/data preservation | No live data writes or deletions; same-user profile reuse tested; existing regression tests pass. Real existing-account linking/data readback remains untested. |
| Dashboard redirection | Customer/admin destination logic, malicious redirects, completed-profile redirect and onboarding flow passed automated tests. |
| Refresh/session persistence | Existing persistence/auto-refresh retained; SDK initialization/user verification tested. Real signed-in refresh and token renewal were not tested. |
| Logout | Query cancellation/cache clearing/sign-out/replacement navigation ordering passed; no live signed-in logout test available. |
| Cancelled Google authentication | Cancellation URL produced a visible error and return-to-sign-in link in the browser. Actual Google cancellation not performed. |
| Authentication errors | Invalid code browser check and provider/session/error tests passed. |
| Duplicate accounts/profiles | Local DB enforced unique auth/profile IDs and no login-time profile overwrite; real provider email/identity-link conflicts untested. |
| Unauthorized admin access | Signed-out admin navigation redirected to login in browser; customer/admin metadata rejection tests and existing admin regression tests passed. Existing backend role functions inspected, unchanged. |
| Mobile responsiveness | Login, signup and cancelled callback checked at 390×844 with no horizontal overflow; desktop checked at the user's 889×542 viewport. |
| Existing login/signup methods | Existing validation and regression tests passed; email/password fields remain available. Real email/password login, confirmation delivery and recovery were not performed. |
| Production build | Platform build/typecheck reported build OK. This is not a Vercel production deployment test. |

Browser checks reported **no page errors**. The managed sign-in tool cannot mint a session for this user-managed Supabase project, so live signed-in checks were unavailable; no credentials were requested.

## Changed files

- `src/bt/auth/oauth.ts` — OAuth options, safe errors, destinations, profile completeness, coalesced SDK initialization.
- `src/bt/auth/service.ts` — Google initiation and private onboarding updates.
- `src/bt/auth/validation.ts` — mobile/locality onboarding schema with optional interests.
- `src/bt/auth/Auth.tsx` — branded Google buttons on login/signup, callback and onboarding forms.
- `src/bt/auth/useSignOut.ts` — common cache-safe logout.
- `src/bt/auth/auth.css`, `src/bt/styles/global.css` — Google-branded button and semantic color tokens.
- `src/bt/data/store.ts` — server-validated Auth identity for marketplace initialization.
- `src/bt/admin/Admin.tsx`, `src/bt/dashboard/Dashboard.tsx` — use shared safe logout.
- `src/bt/auth/{oauth,service,profileDatabase,pkce}.test.ts`, `src/bt/auth/{flow,useSignOut}.test.tsx` — authentication/security/regression tests.
- `src/test/admin-cars.test.tsx` — test wrapper supplies the same query provider the real app uses.
- `AGENTS.md`, `roadmap.md`, `features/GOOGLE_AUTH.md` — architecture rule, remaining tasks and this report.

The generated Supabase client, database functions/RLS, existing routes, image moderation and paused text moderation were not changed.

## Remaining acceptance checks

1. Confirm the exact Google/Supabase settings above (provider handoff reached Google, but dashboard settings were not accessible for verification).
2. Publish, then complete a real new-user Google signup and onboarding in a fresh browser tab.
3. Complete an existing-user Google login; check saved items, listings, room/group requests and messages before/after, refresh, then log out and test Back navigation.
4. Test an existing email/password account with the same verified email and supported identity linking/conflicts through Supabase, without manually merging accounts.
5. Verify actual token refresh, email/password signup/login and recovery, and administrator/customer separation using real accounts.
6. Separate-feature-branch work and Vercel-specific deployment remain outside this workspace's available capabilities.

The Google sign-in button followed the **Google sign-in button** skill's official multicolor mark and light-theme branding.
