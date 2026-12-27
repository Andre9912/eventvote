// Supabase Edge Function: delete-account
// Deploy with verify_jwt=true. Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// configured as server-side function secrets. Never expose the service-role key to the browser.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return new Response("Unauthorized", { status: 401 });
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return new Response("Server is not configured", { status: 500 });

  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY") ?? "", {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return new Response("Unauthorized", { status: 401 });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  // Reassign or delete events owned by this user before deleting the profile/auth identity.
  const { data: organizerRows, error: memberError } = await admin.from("event_members")
    .select("event_id,role").eq("user_id", user.id).eq("role", "organizer").eq("status", "joined");
  if (memberError) return new Response("Could not inspect owned events", { status: 500 });
  for (const row of organizerRows ?? []) {
    const { data: successor } = await admin.from("event_members").select("user_id")
      .eq("event_id", row.event_id).eq("status", "joined").neq("user_id", user.id).limit(1).maybeSingle();
    if (successor) {
      const { error: transferError } = await admin.rpc("transfer_event_organizer", {
        p_event_id: row.event_id, p_new_organizer_id: successor.user_id
      });
      if (transferError) return new Response("Could not transfer an event; account was not deleted", { status: 409 });
    } else {
      const { error: deleteEventError } = await admin.from("events").delete().eq("id", row.event_id);
      if (deleteEventError) return new Response("Could not remove an empty owned event", { status: 409 });
    }
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return new Response("Account deletion failed", { status: 500 });
  return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "Content-Type": "application/json" } });
});
