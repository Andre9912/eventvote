# EventVote 2.0 — backend foundation

## Current baseline
The existing `main` branch is a static HTML/CSS/JavaScript prototype backed by localStorage. This branch adds the first backend schema without replacing that prototype.

## Proposed stack
- Next.js + TypeScript for the application.
- Supabase Auth for email/password and OAuth identity providers.
- PostgreSQL for persistent application data.
- Supabase Realtime for event chat and live planning updates.
- Vercel for hosting the web application.

## Authentication
Email/password registration accepts any valid email address, including Mail.ru, Yandex, Gmail, Outlook and other providers. The mailbox provider is not an authentication provider.

OAuth candidates for the Russian-first product:
- Yandex ID
- VK ID
- Google as an additional option

OAuth providers require separate application registration, callback URL configuration, and verification in the Supabase dashboard. Do not display a provider button until its credentials and callback flow have been tested.

## Data model
- `profiles`: public profile fields linked 1:1 to `auth.users`.
- `events`: central planning object.
- `event_members`: membership and organizer/member role.
- `invitations`: hashed invitation tokens, expiry, usage limits and revocation.
- `messages`, `message_reactions`: event chat.
- `polls`, `poll_options`, `poll_votes`: decision-making.
- `event_plans`: confirmed shared plan.
- `notifications`: in-app notifications.

## Security notes
RLS is enabled on all application tables. Membership checks use narrowly scoped SECURITY DEFINER helpers to avoid recursive membership policies. Never expose a Supabase service-role key in browser code. Invitation acceptance should be implemented as a server-side or database RPC flow that hashes/verifies the token and atomically checks expiry and use limits.

## Migration
Apply `supabase/migrations/0001_initial_schema.sql` using the Supabase CLI after linking the intended Supabase project. Review and test RLS policies in a non-production project before using real user data.

## Not yet provisioned
This commit does not create a Supabase project, configure secrets, enable OAuth providers, or deploy a production backend. Those require access to the user's Supabase account and project settings.
