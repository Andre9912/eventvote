# Launch readiness: external configuration still required

## Vercel environment variables

Set these only in Vercel Project Settings → Environment Variables, never in the browser or chat:
- `SUPABASE_URL`: existing project URL.
- `SUPABASE_SERVICE_ROLE_KEY`: service-role secret, Preview and Production only after review. The delete-account API uses it server-side.

The public browser key remains in `js/supabase-client.js` and is protected by RLS. Never put the service-role key there.

## Supabase

Apply migrations in order to a staging project first, then production after testing:
1. `0001_initial_schema.sql`
2. `0002_launch_hardening.sql`
3. `0003_notifications_poll_results.sql`
4. `0004_invite_redemption_idempotency.sql`

Auth → Email: turn off auto-confirm and turn on email confirmation. Configure a verified SMTP sender. Configure Site URL and exact redirect allow-list for the owned production domain and the preview domain being tested. Test signup, confirmation, resend, password reset and email change.

## Important limits before public launch

- Terms and privacy pages are drafts. They intentionally contain operator/contact placeholders. An adult responsible operator must provide accurate legal identity, contact, jurisdiction, processors and retention details and have the documents reviewed before public use.
- Account deletion API requires the Vercel server-side environment variables above and the migrations to be applied.
- Push notifications still require VAPID keys, browser subscription UI and a verified server-side delivery path. The service worker's push event alone does not create subscriptions or send pushes.
- Offline behavior currently caches the app shell only. Event/chat data are not available offline and changes are not queued.
- CDN version is pinned, but Subresource Integrity is not yet configured because the hash must be calculated from the exact immutable asset bytes. Do not invent an integrity hash.
- A custom production domain and DNS ownership are still required. Do not promote the preview URL to production.

## Manual verification

Use two separate test accounts:
- Confirm email: before confirmation, login must fail; after confirmation, it must work.
- Invitations: fresh, expired, revoked, exhausted, invalid token, simultaneous last use, existing member opening link, former member rejoining.
- Authorization: member attempts direct event status and event plan updates; both must be rejected.
- Polls: public and anonymous results, hidden results, close manually, close at deadline, no votes after deadline.
- Account deletion: verify owned events and personal content are removed and no remaining foreign-key restriction blocks deletion.
- Event deep links: refresh, browser back/forward, share from logged-in and logged-out browsers.
