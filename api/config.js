const { createClient } = require("@supabase/supabase-js");

function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

const DEFAULT_CONFIG = {
  telegram_url: "https://t.me/your_telegram_link",
  apk_url: "",
  apk_version: "1.0",
  update_message: "New APK update available!",
  force_update: false,
  button_labels: {
    white_hologram: "WHITE HOLOGRAM",
    body_headshot: "BODY HEADSHOT 100%",
    aim_assist: "AIM ASSIST PRO",
    fast_switch: "FAST WEAPON SWITCH"
  }
};

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-admin-secret");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const supabase = getSupabase();
    if (!supabase) {
      return res.status(200).json({ ok: true, config: DEFAULT_CONFIG });
    }

    if (req.method === "GET") {
      const { data, error } = await supabase
        .from("app_config")
        .select("*")
        .eq("id", 1)
        .maybeSingle();
      if (error) {
        return res.status(200).json({ ok: true, config: DEFAULT_CONFIG });
      }
      return res.status(200).json({ ok: true, config: data || DEFAULT_CONFIG });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
      const updatePayload = {
        telegram_url: String(body.telegram_url || DEFAULT_CONFIG.telegram_url).trim(),
        apk_url: String(body.apk_url || "").trim(),
        apk_version: String(body.apk_version || "1.0").trim(),
        update_message: String(body.update_message || DEFAULT_CONFIG.update_message).trim(),
        force_update: Boolean(body.force_update),
        button_labels: body.button_labels || DEFAULT_CONFIG.button_labels,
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
    return res.status(500).json({ ok: false, message: err.message || "Server error" });
  }
};
