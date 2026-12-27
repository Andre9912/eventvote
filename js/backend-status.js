/* EventVote backend readiness helper; does not switch app data from localStorage. */
'use strict';
window.EV_BACKEND_STATUS = async function () {
  const sdkReady = await window.EV_SUPABASE_READY;
  if (!sdkReady || !window.EV_SUPABASE) return { connected: false, reason: 'Supabase SDK/client unavailable' };
  const { data, error } = await window.EV_SUPABASE.auth.getSession();
  return { connected: !error, authenticated: !!data?.session, reason: error?.message || null };
};
