const { createClient } = require("@supabase/supabase-js");

function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-admin-secret");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, message: "Method not allowed" });
  }

  try {
    const supabase = getSupabase();
    if (!supabase) {
      return res.status(500).json({ ok: false, message: "Supabase env variables missing" });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const action = String(body.action || "list");

    if (action === "list") {
      const { data, error } = await supabase
        .from("license_keys")
        .select("*")
        .order("id", { ascending: false })
        .limit(100);
      if (error) return res.status(400).json({ ok: false, message: error.message });
      return res.status(200).json({ ok: true, keys: data || [] });
    }

    const id = Number(body.id);
    if (!id) return res.status(400).json({ ok: false, message: "Key ID required" });

    if (action === "toggle") {
      const isActive = Boolean(body.is_active);
      const { data, error } = await supabase
        .from("license_keys")
        .update({ is_active: isActive })
        .eq("id", id)
        .select("*")
        .single();
      if (error) return res.status(400).json({ ok: false, message: error.message });
      return res.status(200).json({ ok: true, key: data });
    }

    if (action === "reset_devices") {
      const { data, error } = await supabase
        .from("license_keys")
        .update({ bound_devices: [], device_id: null })
        .eq("id", id)
        .select("*")
        .single();
      if (error) return res.status(400).json({ ok: false, message: error.message });
      return res.status(200).json({ ok: true, key: data });
    }

    if (action === "set_limit") {
      const deviceLimit = body.unlimited ? 999999 : Math.max(1, Number(body.device_limit || 1));
      const { data, error } = await supabase
        .from("license_keys")
        .update({ device_limit: deviceLimit })
        .eq("id", id)
        .select("*")
        .single();
      if (error) return res.status(400).json({ ok: false, message: error.message });
      return res.status(200).json({ ok: true, key: data });
    }

    if (action === "delete") {
      const { error } = await supabase
        .from("license_keys")
        .delete()
        .eq("id", id);
      if (error) return res.status(400).json({ ok: false, message: error.message });
      return res.status(200).json({ ok: true, deleted_id: id });
    }

    return res.status(400).json({ ok: false, message: "Unknown action" });
  } catch (err) {
    return res.status(500).json({ ok: false, message: err.message || "Server error" });
  }
};
