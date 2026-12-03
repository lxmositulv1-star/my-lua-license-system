const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const ADMIN_SECRET = process.env.ADMIN_SECRET || "";

function makeRandomKey() {
  const part = crypto.randomBytes(4).toString("hex").toUpperCase();
  const yr = new Date().getUTCFullYear();
  return `RAJ-${part.slice(0, 4)}-${part.slice(4, 8)}-${yr}`;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, message: "Method not allowed" });
  }

  try {
    const authHeader = req.headers["x-admin-secret"] || "";
    if (!ADMIN_SECRET || authHeader !== ADMIN_SECRET) {
      return res.status(401).json({ ok: false, message: "Unauthorized" });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const days = Number(body.days || 7);
    if (!Number.isFinite(days) || days <= 0 || days > 3650) {
      return res.status(400).json({ ok: false, message: "Invalid days" });
    }

    const keyCode = (body.key_code || makeRandomKey()).trim().toUpperCase();
    const expiresAt = new Date(Date.now() + days * 86400 * 1000).toISOString();

    const { data, error } = await supabase
      .from("license_keys")
      .insert([{ key_code: keyCode, expires_at: expiresAt, is_active: true }])
      .select("id, key_code, expires_at, is_active")
      .single();

    if (error) {
      return res.status(400).json({ ok: false, message: error.message });
    }

    return res.status(200).json({
      ok: true,
      key: data,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};
