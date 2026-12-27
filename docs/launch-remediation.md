# EventVote launch readiness

## Audited production state

The connected Supabase project is already populated. Its migration history uses timestamp versions, not the repository's original sequential bootstrap files. Do not replay `0001_initial_schema.sql` through `0007` on production.

Read-only schema inspection on 2026-12-27 confirmed:
- The audited tables and columns required by the app exist, including `event_members.archived_at`.
- Enums match the app contracts: `event_status` = planning/confirmed/completed/cancelled; `member_status` = invited/joined/left; `poll_status` = open/closed/cancelled.
- Production currently has only `accept_event_invitation(text)`, `is_event_member(uuid)`, and `is_event_organizer(uuid)` among the audited RPCs. The poll-results, poll-close and event-status RPCs are missing.
- Realtime publication currently includes only `messages` and `message_reactions`; seven app-sync tables are absent.
- Existing invite RPC increments `uses_count` on every accepted request, even repeat acceptance, and does not restore `archived_at`.

## Release migration

`supabase/migrations/20261227130000_eventvote_production_delta.sql` is the reconciled, timestamped delta for the existing database. It:
- Fails closed if any audited table or `event_status` type is missing.
- Adds the two poll RPCs and the `SECURITY INVOKER` status RPC with authorization checks.
- Replaces invite acceptance with row locking, idempotent membership restoration and use-count updates only after a real membership change.
- Adds the seven app tables to the existing Realtime publication without removing existing entries.
- Reloads the PostgREST schema cache.

This file is intentionally separate from the bootstrap migrations. It has not been applied to production. It must first be tested on a disposable isolated database.

## App and deployment configuration

- Browser Supabase config contains only the project URL and publishable key. Never place service-role credentials in client files.
- Account deletion endpoint exists at `api/delete-account.js`; it verifies the bearer token and uses server-only `SUPABASE_SERVICE_ROLE_KEY`. Configure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the intended Vercel project's server environment, then test deletion with a disposable account.
- `@supabase/supabase-js` is pinned to an exact version for the serverless function.
- Email signup expects six-digit OTP. Configure a verified SMTP sender, confirmation template with `{{ .Token }}`, email confirmation (auto-confirm off), Site URL and exact redirect URLs in Supabase Auth.
- Vercel preview `eventvote-preview` now has a READY deployment for commit `f4f075fab154f0db911fc719e134047e9d55f669`: `https://eventvote-preview-bsbcq63o3-andre9912s-projects.vercel.app`. This is a preview only, not a production release.
- Vercel environment audit: production project `eventvote` has only the public Supabase URL and publishable key; `eventvote-preview` has no environment variables. The server-only `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` required by account deletion are not configured in either project.
- The production project currently has Vercel-managed domains `eventvote-seven.vercel.app` and `eventvote-andre9912s-projects.vercel.app`; no custom owned domain was connected in this audit.

## Required verification before public launch

- [ ] Create an isolated staging database/branch only after reviewing its price and explicitly approving the cost.
- [ ] Apply only the timestamped delta to staging and verify the SQL transaction completes.
- [ ] Run database tests with two disposable accounts: invitation fresh/expired/revoked/exhausted/concurrent/repeat/archived; poll hidden/visible/anonymous/deadline/close; organizer vs member status changes; RLS direct API access.
- [ ] Verify Realtime events for events, memberships, plans, polls, options, votes and notifications across two sessions.
- [ ] Configure Auth SMTP, OTP, auto-confirm off, Site URL and redirect allowlist; test signup, wrong/expired OTP, resend, password reset and email change.
- [ ] Configure Vercel server environment variables and test account deletion using a disposable account.
- [ ] Complete legal operator identity, contact, jurisdiction, processor and retention details. Terms and privacy pages still contain placeholders and must not be published as final legal documents.
- [ ] Decide whether push delivery is in launch scope. Current push subscription storage/notification triggers do not prove push delivery works.
- [ ] Verify production domain, HTTPS, CSP/SRI, backups, monitoring and restore procedure.
- [ ] Run browser and iPhone end-to-end checks on the exact candidate deployment.
- [ ] Obtain explicit production release approval before applying the migration or deploying.

## Current status

The code-level production delta and static regression guards are prepared in this branch. GitHub Actions passed on the current head; the Vercel preview build is READY. The preview has not yet passed interactive browser/iPhone or two-account backend testing. No production SQL, Auth settings, live user data or production deployment has been changed. Public launch remains blocked by staging verification, project dashboard configuration, legal operator details, domain/deployment verification and explicit release approval.
