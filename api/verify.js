const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const TOKEN_SECRET = process.env.TOKEN_SECRET || "change-this-secret";

function signToken(payloadObj) {
  const data = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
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
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const rawKey = (body.key || "").trim().toUpperCase();
    const deviceId = (body.device_id || "").trim();

    if (!rawKey) return res.status(400).json({ ok: false, message: "Key required" });
    if (!deviceId) return res.status(400).json({ ok: false, message: "Device ID required" });

    const { data: cfgRow } = await supabase
      .from("app_config")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    const { data: row, error } = await supabase
      .from("license_keys")
      .select("*")
      .eq("key_code", rawKey)
      .maybeSingle();

    if (error || !row) {
      return res.status(401).json({ ok: false, message: "Invalid online license key" });
    }
    if (!row.is_active) {
      return res.status(403).json({ ok: false, message: "Key is disabled by admin" });
    }

    const nowMs = Date.now();
    const expMs = new Date(row.expires_at).getTime();
    if (!expMs || expMs <= nowMs) {
      return res.status(403).json({ ok: false, message: "License key expired" });
    }

    const devices = Array.isArray(row.bound_devices) ? row.bound_devices.map(String) : [];
    const limit = Number(row.device_limit || 1);
    const isUnlimited = limit >= 999999;

    if (!devices.includes(deviceId)) {
      if (!isUnlimited && devices.length >= limit) {
        return res.status(403).json({
          ok: false,
          message: `Device limit (${limit}) reached for this key`
        });
      }
      devices.push(deviceId);
      await supabase
        .from("license_keys")
        .update({
          bound_devices: devices,
          device_id: row.device_id || deviceId
        })
        .eq("id", row.id);
    }

    const remainingSeconds = Math.max(0, Math.floor((expMs - nowMs) / 1000));
    const sessionToken = signToken({
      key_code: row.key_code,
      device_id: deviceId,
      exp: expMs,
      iat: nowMs,
    });

    return res.status(200).json({
      ok: true,
      message: "Success: Verified",
      key_code: row.key_code,
      expires_at: row.expires_at,
      remaining_seconds: remainingSeconds,
      device_limit: limit,
      bound_devices: devices,
      session_token: sessionToken,
      config: cfgRow || {}
    });
  } catch (err) {
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};
