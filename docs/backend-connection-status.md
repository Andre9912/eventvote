# EventVote backend connection checkpoint

- Supabase project URL and public publishable key are configured in `js/supabase-client.js`.
- The file creates a Supabase JS client when the SDK is present on the page.
- This is a connection bootstrap only; it does not migrate the existing localStorage data or switch application operations to PostgreSQL.
- The current static prototype does not yet include the Supabase JS SDK script. The next step is to load a pinned SDK version, implement auth UI and replace the store layer incrementally.
- Never put a Supabase service-role or database password in browser code.
- Database tables and RLS exist in the connected project, but invitation acceptance still needs an atomic server/database RPC and full auth-to-event flow testing.
