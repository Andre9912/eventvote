# Email OTP confirmation

EventVote's signup UI expects a six-digit email OTP and verifies it with
`supabase.auth.verifyOtp({ email, token, type: "signup" })`.

Before enabling signup on a release environment:

1. In Supabase Dashboard, open **Authentication → Email Templates → Confirm signup**.
2. Change the email body to include the one-time token variable `{{ .Token }}`.
   Do not use only `{{ .ConfirmationURL }}`; that produces a link-based flow.
3. Set the OTP expiry and length in **Authentication → Providers → Email** (use 6 digits).
4. Configure a production SMTP provider under **Project Settings → Authentication / SMTP Settings**.
5. Set the Site URL and allowed redirect URLs for the exact EventVote preview and production origins.
6. Send a test signup and verify that the email contains a six-digit code, that a wrong/expired code is rejected, and that the correct code signs the user in.
7. Test resend throttling and duplicate-account behavior.

The application includes the six-digit entry screen and a resend-code action. The
email template, SMTP credentials, and provider settings are project-level
configuration and must be set in the Supabase Dashboard; they are not changed
by this repository migration.
