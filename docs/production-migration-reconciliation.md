# Production migration reconciliation

## Current verified production state (read-only audit, 2026-12-27)

The production Supabase project has four timestamped migration records:

- `20261226163543 secure_event_invite_acceptance`
- `20261226184848 member_self_leave_and_push_subscriptions`
- `20261226184927 event_activity_notifications`
- `20261226201508 enable_message_reactions_realtime`

The repository instead contains sequential migrations `0001` through `0007`. These histories are **not interchangeable**. Do not run `supabase db push` or replay `0001_initial_schema.sql` through `0007` against production as a batch: the baseline creates objects that already exist, and some later repository migrations overlap with timestamped production changes.

## Verified missing production contracts

A read-only catalog check on 2026-12-27 found:

- Missing RPCs: `public.get_poll_results(uuid)`, `public.close_event_poll(uuid)`, and `public.set_event_status(uuid, public.event_status)`.
- `supabase_realtime` currently contains only `public.messages` and `public.message_reactions`.
- The client subscribes to app-wide changes for events, memberships, plans, polls, poll options, votes, and notifications; those seven tables are absent from the publication.
- Production `public.accept_event_invitation(text)` increments `uses_count` after an upsert even when an already-joined membership was not changed, and it does not clear `archived_at` on a repeat visit.
- The production schema already has the columns and enum values used by repository migration `0007`: invitation hash/expiry/revocation/use fields, membership `status` values `invited/joined/left`, and `archived_at`.

## Release sequence (must be executed deliberately)

1. Freeze the exact target commit and take/verify a restorable database backup.
2. Export the complete production schema, policies, function definitions, grants, publication membership, and migration history.
3. Reconcile each repository migration against production objects. Mark already-applied equivalents in a reviewed baseline/adoption plan; do not infer equivalence from migration names.
4. Test the missing poll RPCs, status RPC, realtime publication additions, and invitation fix against an isolated staging database with at least two test users. Verify anonymous poll aggregation, hidden-results behavior, organizer-only poll closure/status changes, repeat invite acceptance, exhausted invite limits, revoked/expired links, and archived-member restoration.
5. Apply only the reviewed delta migration(s) to staging. Re-run SQL catalog assertions, app regression tests, RLS checks, and browser/mobile end-to-end flows.
6. Obtain explicit release approval before applying any DDL to production or deploying the client. After approval, apply the exact tested migration set, verify catalog state and realtime events, then deploy the matching client commit.
7. Keep rollback steps and a post-release smoke test ready. Do not roll back by deleting user data or blindly reversing schema changes.

## Safety boundary

This document records findings and a release plan only. No production DDL, migration, Auth setting, user-data change, or deployment was performed during this audit. Production release remains blocked until staging validation, migration-history reconciliation, backup verification, and explicit approval are complete.
