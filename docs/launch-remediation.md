# EventVote launch readiness

## What exists in the connected Supabase project

The connected project already has live data and a non-empty schema. Read-only inspection found four existing migrations, five profiles, two events, three invitation rows, ten messages, an existing `push_subscriptions` table, and existing notification triggers in the `private` schema. Do not replay the repository's initial schema over this database.

The production project currently has `accept_event_invitation(p_token_hash)`. The preview client now calls `redeem_event_invitation(p_token)`; apply and verify the incremental migrations in a separate staging database before changing production.

## Incremental migrations in this branch

- `0002_launch_hardening.sql`: organizer-only event and plan policies, atomic invite redemption, organizer status transition.
- `0003_notifications_poll_results.sql`: poll closure and privacy-preserving aggregate results only. It deliberately does not recreate push tables or notification triggers because those already exist in the connected project.
- `0004_invite_redemption_idempotency.sql`: opening an invite as an already joined member no longer consumes a use; former and invited members can rejoin.

The connected Supabase project has no development branches at the time of inspection. Do not apply these changes to its live database until a staging path is available and the two-account tests pass.

## Vercel preview

A separate Vercel project `eventvote-preview` hosts this branch. It is not the existing production project. Its deployment URL is temporary/share-protected and must not be used as the production canonical domain.

## Vercel environment variables

The account-deletion API requires these server-only variables in the Vercel project:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Never put the service-role key in browser code, GitHub, or chat. The endpoint must be tested with a dedicated staging account before the delete-account UI is enabled for public users.

## Supabase Auth dashboard settings

The connected project reported email auto-confirm enabled during the audit. The current Supabase MCP tools do not expose the hosted Auth provider and SMTP configuration for safe read/write. In the Supabase Dashboard:
1. Auth → Providers → Email: turn on email confirmation and turn off auto-confirm.
2. Configure a verified SMTP sender.
3. Auth → URL Configuration: set the production Site URL and allow only the production domain and the exact preview callback URL.
4. Test signup, confirmation, resend, password reset and email change with test accounts.

## Still blocked on real operator/project details

- Terms and privacy pages are drafts with explicit placeholders. An adult responsible operator must provide the correct legal identity, contact, jurisdiction, processors and retention information and review the documents before public use.
- Push requires VAPID keys, browser subscription UI and a verified server-side delivery path. Existing subscription storage and notification triggers do not by themselves deliver push notifications.
- Offline currently caches the app shell only. Event/chat data are not available offline and edits are not queued.
- CDN version is pinned, but SRI is not yet configured because its hash must be calculated from the exact immutable asset bytes.
- No production domain has been provided or connected. Keep preview separate.
- Invitation and permissions tests still need two real test accounts. Do not claim these have passed based on syntax checks.

## Recent UX fix

- Event cards open when tapping any non-control area, not only the title/button. Cards are keyboard-focusable and open with Enter/Space; the dedicated management button keeps its separate action.

## Verification checklist

- [x] Preview deployment returns HTTP 200.
- [x] JavaScript syntax checks and critical-flow marker checks pass in GitHub Actions.
- [x] Production Supabase schema and existing notification triggers inspected read-only.
- [ ] Apply incremental migrations to staging and run database tests.
- [ ] Confirm email required before login.
- [ ] Test invites: fresh, expired, revoked, exhausted, invalid, concurrent last use, existing member, former member rejoin.
- [ ] Test organizer/member authorization with separate accounts and direct API attempts.
- [ ] Test poll visibility, anonymous aggregates, close action and deadlines.
- [ ] Configure and test account deletion server-side.
- [ ] Configure and test push delivery.
- [ ] Complete legal operator details and privacy review.
- [ ] Connect owned production domain and verify production deployment.
- [ ] Verify CSP/SRI and full iPhone/desktop behavior.
