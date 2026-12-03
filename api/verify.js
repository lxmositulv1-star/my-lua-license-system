const { createClient } = require("@supabase/supabase-js");

function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, message: "Method not allowed" });
  }

  try {
    const supabase = getSupabase();
    if (!supabase) {
      return res.status(500).json({ ok: false, message: "Supabase env missing" });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const keyCode = String(body.key || "").trim().toUpperCase();
    const deviceId = String(body.device_id || "unknown_device").trim();

    if (!keyCode) {
      return res.status(400).json({ ok: false, message: "Key required" });
    }

    const { data: row, error } = await supabase
      .from("license_keys")
      .select("*")
      .eq("key_code", keyCode)
      .maybeSingle();

    if (error) {
      return res.status(400).json({ ok: false, message: error.message });
    }

    if (!row) {
      return res.status(404).json({ ok: false, message: "Invalid Key" });
    }

    if (!row.is_active) {
      return res.status(403).json({ ok: false, message: "Key is Deactivated" });
    }

    const expMs = new Date(row.expires_at).getTime();
    const nowMs = Date.now();
    if (!expMs || expMs <= nowMs) {
      return res.status(403).json({ ok: false, message: "Key Expired" });
    }

    const limit = Number(row.device_limit || 1);
    const devices = Array.isArray(row.bound_devices) ? row.bound_devices.slice() : [];

    if (limit < 999999 && !devices.includes(deviceId)) {
      if (devices.length >= limit) {
        return res.status(403).json({ ok: false, message: "Device limit reached" });
      }
      devices.push(deviceId);
      await supabase
        .from("license_keys")
        .update({ bound_devices: devices, device_id: deviceId })
        .eq("id", row.id);
    }

    const remainingSeconds = Math.max(0, Math.floor((expMs - nowMs) / 1000));

    return res.status(200).json({
      ok: true,
      message: "Success: Login Complete",
      remaining_seconds: remainingSeconds
    });
  } catch (err) {
    return res.status(500).json({ ok: false, message: err.message || "Server error" });
  }
};
