const { createClient } = require("@supabase/supabase-js");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!token || !url || !serviceKey) return res.status(401).json({ error: "Unauthorized" });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  const user = userData?.user;
  if (userError || !user) return res.status(401).json({ error: "Invalid session" });

  try {
    const uid = user.id;
    const steps = [
      ["events", "creator_id"],
      ["polls", "created_by"],
      ["messages", "sender_id"],
      ["invitations", "created_by"],
      ["message_reactions", "user_id"],
      ["poll_votes", "user_id"],
      ["notifications", "user_id"],
      ["event_members", "user_id"],
      ["push_subscriptions", "user_id"]
    ];
    for (const [table, column] of steps) {
      const { error } = await admin.from(table).delete().eq(column, uid);
      if (error && !(table === "push_subscriptions" && error.code === "42P01")) throw error;
    }
    const { error: deleteError } = await admin.auth.admin.deleteUser(uid);
    if (deleteError) throw deleteError;
    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: "Account deletion failed", detail: error.message });
  }
};
