/* EventVote Supabase client bootstrap.
   Public URL and publishable key are safe for browser use; RLS protects database rows.
   Loaded before app.js. The UI remains on local demo storage until store migration is implemented. */
'use strict';
window.EV_SUPABASE_CONFIG = {
  url: 'https://nexbdfecmsdsdxzctqbn.supabase.co',
  publishableKey: 'sb_publishable_12K8ZA6c-lAHtv3qYdcyKA_-8kSoFTn'
};
window.EV_SUPABASE = null;
window.EV_SUPABASE_READY = (async () => {
  if (!window.supabase?.createClient) return false;
  window.EV_SUPABASE = window.supabase.createClient(
    window.EV_SUPABASE_CONFIG.url,
    window.EV_SUPABASE_CONFIG.publishableKey,
    { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
  );
  return true;
})();
