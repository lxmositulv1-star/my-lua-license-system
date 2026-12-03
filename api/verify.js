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
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, message: "Method not allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const rawKey = (body.key || "").trim().toUpperCase();
    const deviceId = (body.device_id || "").trim();

    if (!rawKey) {
      return res.status(400).json({ ok: false, message: "Key required" });
    }
    if (!deviceId) {
      return res.status(400).json({ ok: false, message: "Device ID required" });
    }

    const { data: row, error } = await supabase
      .from("license_keys")
      .select("id, key_code, expires_at, device_id, is_active")
      .eq("key_code", rawKey)
      .maybeSingle();

    if (error || !row) {
      return res.status(401).json({ ok: false, message: "Invalid license key" });
    }

    if (!row.is_active) {
      return res.status(403).json({ ok: false, message: "Key is disabled" });
    }

    const nowMs = Date.now();
    const expMs = new Date(row.expires_at).getTime();
    if (!expMs || expMs <= nowMs) {
      return res.status(403).json({ ok: false, message: "Key expired" });
    }

    if (row.device_id && row.device_id !== deviceId) {
      return res.status(403).json({ ok: false, message: "Key bound to another device" });
    }

    if (!row.device_id) {
      await supabase
        .from("license_keys")
        .update({ device_id: deviceId })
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
      session_token: sessionToken,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};
