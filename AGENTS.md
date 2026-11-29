<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Dealationship (product name; repository is still `buytogether`) screens live in `src/bt/` (imported from github.com/Udaykirank2611/buytogether); thin TanStack route files in `src/routes/` render them with `ssr: false` because the store reads browser storage. Navigation goes through `src/bt/router.tsx`, an adapter over TanStack Router — never add react-router-dom.
- `supabase-original/` holds the source repo's database migrations and functions for reference; they are not applied.
- Dealationship runs live against the connected Supabase project: `src/bt/data/store.ts` reuses `@/integrations/supabase/client`, and all writes go through the `market_action`/`moderate` database functions — why: one auth session and server-side validation of every change.
- Offer quantity reservations and discussion membership are maintained together by the offer membership trigger; private offer chats are keyed by offer and buyer — why: prevent overselling and cross-offer conversation mixing.
- OAuth uses the existing generated Supabase singleton and its automatic URL initialization, never a second code exchange; profile creation remains the auth.users trigger, contact/locality live in owner-only user_preferences, and customers have no admin role row — why: avoid duplicate sessions/profiles and privilege escalation.
- External Vercel deployments use the existing single Nitro adapter with `build:vercel` and verified Build Output API artifacts, while Lovable retains its managed preset — why: static-only deployment drops media and other server endpoints.
- Media delivery uses a testable response helper and reads required secrets inside its route handler; failures are non-cacheable and tagged without secret values — why: distinguish hosting, configuration, and missing-image errors without changing storage privacy.
- Split-offer image uploads use a private review registry and database-enforced offer visibility; only owners/admins receive short-lived preview URLs and only approved images use public media delivery — why: manual review must not expose unreviewed images or allow alternate join/publish paths.
- Image-review timestamps use a dedicated trigger for `updated_at`, not the legacy `updatedAt` helper; database test fixtures must match that legacy helper — why: approval and rejection must not fail on mismatched column names.
