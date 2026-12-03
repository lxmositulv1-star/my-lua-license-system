const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const ADMIN_SECRET = process.env.ADMIN_SECRET || "";

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-admin-secret");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    if (req.method === "GET") {
      const { data, error } = await supabase
        .from("app_config")
        .select("*")
        .eq("id", 1)
        .maybeSingle();
      if (error) return res.status(400).json({ ok: false, message: error.message });
      return res.status(200).json({ ok: true, config: data || {} });
    }

    if (req.method === "POST") {
      const authHeader = req.headers["x-admin-secret"] || "";
      if (!ADMIN_SECRET || authHeader !== ADMIN_SECRET) {
        return res.status(401).json({ ok: false, message: "Unauthorized" });
      }

      const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
      const updatePayload = {
        telegram_url: String(body.telegram_url || "https://t.me/your_telegram_link").trim(),
        apk_url: String(body.apk_url || "").trim(),
        apk_version: String(body.apk_version || "1.0").trim(),
        update_message: String(body.update_message || "New APK update available!").trim(),
        force_update: Boolean(body.force_update),
        button_labels: body.button_labels || {
          white_hologram: "WHITE HOLOGRAM",
          body_headshot: "BODY HEADSHOT 100%",
          aim_assist: "AIM ASSIST PRO",
          fast_switch: "FAST WEAPON SWITCH"
        },
        updated_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from("app_config")
        .upsert([{ id: 1, ...updatePayload }])
        .select("*")
        .single();

      if (error) return res.status(400).json({ ok: false, message: error.message });
      return res.status(200).json({ ok: true, config: data });
    }

    return res.status(405).json({ ok: false, message: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ ok: false, message: "Server error" });
  }
};
