// Check-ins en ligne, pour l'admin.
//
//   GET    /api/checkins          → { checkins, notifyEmail, emailReady }  du plus récent au plus ancien
//   PUT    /api/checkins          → { notifyEmail }  adresse qui reçoit le récap
//   DELETE /api/checkins?key=xxx  → supprime un check-in
import { isAdminRequest } from "./_lib/admin";
import { getBuilding } from "./_lib/building-store";
import { json } from "./_lib/grants";
import { deleteCheckin, getSettings, listCheckins, putSettings } from "./_lib/checkins";
import { staticBuildings } from "./_lib/static-buildings";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async (req: Request) => {
  if (!(await isAdminRequest(req))) return json(401, { error: "unauthorized" });

  if (req.method === "DELETE") {
    const key = new URL(req.url).searchParams.get("key");
    if (!key) return json(400, { error: "missing_key" });
    await deleteCheckin(key);
    return json(200, { ok: true });
  }

  if (req.method === "PUT") {
    let body: { notifyEmail?: unknown } = {};
    try {
      body = await req.json();
    } catch {
      return json(400, { error: "invalid_json" });
    }
    const notifyEmail = typeof body.notifyEmail === "string" ? body.notifyEmail.trim() : "";
    if (notifyEmail && (notifyEmail.length > 254 || !EMAIL_RE.test(notifyEmail))) return json(400, { error: "invalid_email" });
    await putSettings({ notifyEmail: notifyEmail || undefined });
    return json(200, { ok: true });
  }

  if (req.method === "GET") {
    const rows = await listCheckins();
    const names: Record<string, string> = {};
    await Promise.all(
      [...new Set(rows.map((r) => r.buildingId))].map(async (id) => {
        const stat = (staticBuildings as Record<string, { name?: string }>)[id];
        names[id] = (await getBuilding(id))?.name ?? stat?.name ?? id;
      }),
    );
    const settings = await getSettings();
    return json(200, {
      checkins: rows
        .map((r) => ({ ...r, buildingName: names[r.buildingId] ?? r.buildingId }))
        .sort((a, b) => b.createdAt - a.createdAt),
      notifyEmail: settings.notifyEmail || process.env.CHECKIN_NOTIFY_EMAIL || "",
      // L'envoi du récap exige la clé Resend (réglages Netlify) en plus de l'adresse.
      emailReady: !!process.env.RESEND_API_KEY,
    });
  }

  return json(405, { error: "method_not_allowed" });
};
