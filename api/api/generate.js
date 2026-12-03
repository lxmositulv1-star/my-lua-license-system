const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

function makeRandomKey() {
  const part = crypto.randomBytes(4).toString("hex").toUpperCase();
  const yr = new Date().getUTCFullYear();
  return `RAJ-${part.slice(0, 4)}-${part.slice(4, 8)}-${yr}`;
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
    const days = Math.max(1, Math.min(3650, Number(body.days || 7)));
    const deviceLimit = body.unlimited_devices ? 999999 : Math.max(1, Number(body.device_limit || 1));

    let rawCustom = String(body.key_code || "").trim().toUpperCase().replace(/\s+/g, "-");
    if (rawCustom && rawCustom.length < 4) {
      rawCustom = `${rawCustom}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    }
    const keyCode = rawCustom || makeRandomKey();
    const expiresAt = new Date(Date.now() + days * 86400 * 1000).toISOString();

    const { data, error } = await supabase
      .from("license_keys")
      .insert([{
        key_code: keyCode,
        expires_at: expiresAt,
        device_limit: deviceLimit,
        bound_devices: [],
        is_active: true
      }])
      .select("*")
      .single();

    if (error) {
      return res.status(400).json({ ok: false, message: error.message });
    }

    return res.status(200).json({ ok: true, key: data });
  } catch (err) {
    return res.status(500).json({ ok: false, message: err.message || "Server error" });
  }
};
