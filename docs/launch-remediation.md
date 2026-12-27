# EventVote public-launch remediation

This branch is a code and database-hardening proposal, not proof that the live Supabase/Vercel project is configured safely. Test in a separate staging project first.

## Required external Supabase dashboard settings

1. Authentication → Providers → Email: enable **Confirm email**. Disable any mailer auto-confirm option. Check that sign-up returns no authenticated session before verification.
2. Authentication → URL Configuration: set the production Site URL and allow only the production domain plus explicitly needed preview/callback URLs.
3. Authentication → SMTP: configure a reliable sender, verify sender domain and test signup, resend confirmation, password reset and email change end-to-end.
4. Authentication → Security: set password policy, rate limits and CAPTCHA/anti-bot protection if available.
5. Apply migration `0002_launch_hardening.sql` only after staging tests. It adds atomic invite redemption and organizer-only status/plan changes. Update frontend invitation redemption to call `redeem_event_invitation` with the raw token; store only SHA-256 hashes when creating links.
6. Never expose service-role keys in browser code. Account deletion, push delivery and admin operations require a server-side Edge Function with secrets, authenticated ownership checks and rate limits.

## Vercel / domain / SEO

- Connect a domain you own, configure DNS and wait for HTTPS certificate issuance. Do not treat a preview URL as production.
- Verify the production deployment is successful before assigning the production alias. Check Vercel project root/build/output settings and deployment logs for the current 500.
- Remove blanket `X-Robots-Tag: noindex` and page-level noindex from the public landing page only; keep private app/event routes noindex.
- Set canonical URL to the owned production domain, add Open Graph/Twitter metadata, favicon and apple-touch-icon assets.
- Add security headers through `vercel.json`: HSTS after HTTPS is confirmed, X-Content-Type-Options, Referrer-Policy, frame restrictions and a tested CSP. CSP must account for Supabase, inline styles/scripts and any realtime endpoints before enforcement.
- Pin the Supabase JS CDN dependency to a tested version. Add SRI only with a verified hash for the exact immutable asset; do not guess one.

## Product work still requiring frontend wiring and tests

- SPA routing must read/write URL hash or path and preserve event ID for refresh/back/share. Add deep-link fallback in hosting config.
- Invite UI must create fresh random tokens, display/copy/share links, call the redemption RPC, and show invalid/expired/revoked/used-up states. Test two users and concurrency at max-use boundary.
- Poll UI must expose closing time, anonymous mode, results visibility, close/reopen policy and closed-state results. Anonymous results must be aggregate-only, never expose vote rows or user IDs.
- Event status controls must call `set_event_status` and appear only for organizers.
- Notification bell must create/read in-app notification rows. Push requires a subscription table, browser permission flow and server-side push sender; the service worker alone does not send notifications.
- Offline must be honest: cache shell/assets, show a connection state, and clearly mark data as stale/read-only. Do not claim offline event/chat data works until persistence and conflict handling exist.
- Profile email change must call Supabase Auth `updateUser({ email })` and require confirmation. Password reset uses `resetPasswordForEmail` plus a recovery route and `updateUser({ password })`.
- Account deletion must call a protected server-side function to delete auth user and cascade application data. Never use a service-role key in the client.
- Publish Terms of Use and Privacy Policy with operator contact, data categories, purpose, retention, user rights, deletion, processors, age/consent handling and jurisdiction. Replace legal placeholders with real operator details and have a responsible adult review before public launch.

## Launch verification checklist

- [ ] Production URL returns 200, no Vercel 500, HTTPS works and owned domain resolves.
- [ ] Public landing page indexable; authenticated app/private event routes noindex.
- [ ] New signup cannot log in before mailbox verification; invalid/expired confirmation rejected.
- [ ] Login, logout, reset password, resend verification and email change tested.
- [ ] Organizer vs member permissions verified with separate accounts and direct API attempts.
- [ ] Invite tests: fresh, expired, revoked, exhausted, duplicate redemption, left-member rejoin, invalid token, simultaneous last-use requests.
- [ ] Event URL refresh/back/forward/share opens the correct event after login.
- [ ] Poll tests: single/multiple choice, deadline, close, anonymous vote privacy, aggregate results after close.
- [ ] Notification inbox creates rows; push only shown as available after real subscription and server delivery are configured.
- [ ] Offline indicator and cached shell tested; no false claim of offline data access.
- [ ] Account deletion verified to remove auth and associated personal data.
- [ ] Legal pages and operator contact published.
- [ ] Security headers, CSP, CDN pin/SRI and mobile icons verified in production browser.
- [ ] UI text, theme, modal Escape, delete confirmation and accessibility reviewed.
