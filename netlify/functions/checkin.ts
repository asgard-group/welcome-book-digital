// Check-in en ligne, public (le lien est envoyé au voyageur avant son arrivée, sans session).
//
//   GET  /api/checkin            → { buildings: [{ id, name }] }   liste des logements (noms publics seulement)
//   GET  /api/checkin?slug=xxx  → { name }   nom public d'un logement (rien d'autre : ni adresse, ni codes)
//   POST /api/checkin           → enregistre le formulaire et envoie le récap à l'équipe
import { getBuilding, listBuildingSlugs } from "./_lib/building-store";
import { json } from "./_lib/grants";
import { IS_MEETING } from "./_lib/brand";
import { saveCheckin, sendRecapEmail, sendSlackNotification, underRateLimit } from "./_lib/checkins";
import { saveGuestEmail } from "./_lib/guest-emails";
import { staticBuildings } from "./_lib/static-buildings";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

async function buildingName(slug: string): Promise<string | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  const stored = await getBuilding(slug);
  if (stored) return stored.name || slug;
  const stat = (staticBuildings as Record<string, { name?: string }>)[slug];
  return stat ? stat.name || slug : null;
}

/** Tous les logements (id + nom public), triés par nom. */
async function listBuildings(): Promise<{ id: string; name: string }[]> {
  const slugs = [...new Set([...(await listBuildingSlugs()), ...Object.keys(staticBuildings)])];
  const rows = await Promise.all(slugs.map(async (id) => ({ id, name: await buildingName(id) })));
  return rows
    .filter((r): r is { id: string; name: string } => !!r.name)
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/** Texte nettoyé et borné ; undefined s'il est vide. */
const text = (v: unknown, max: number): string | undefined => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s || undefined;
};

export default async (req: Request) => {
  if (IS_MEETING) return json(404, { error: "not_found" }); // pas de check-in de séjour sur le site Meeting
  if (req.method === "GET") {
    const slug = new URL(req.url).searchParams.get("slug");
    if (!slug) return json(200, { buildings: await listBuildings() });
    const name = await buildingName(slug);
    return name ? json(200, { name }) : json(404, { error: "building_not_found" });
  }
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "invalid_json" });
  }

  // Champ piège caché : seuls les robots le remplissent. On répond « ok » sans rien enregistrer.
  if (typeof body.website === "string" && body.website.trim()) return json(200, { ok: true });

  const slug = typeof body.slug === "string" ? body.slug : "";
  const name = await buildingName(slug);
  if (!name) return json(404, { error: "building_not_found" });

  const lastName = text(body.lastName, 80);
  const firstName = text(body.firstName, 80);
  const email = text(body.email, 254);
  const arrivalDate = typeof body.arrivalDate === "string" ? body.arrivalDate : "";
  const arrivalTime = typeof body.arrivalTime === "string" ? body.arrivalTime : "";
  if (!lastName || !firstName) return json(400, { error: "missing_name" });
  if (!email || !EMAIL_RE.test(email)) return json(400, { error: "invalid_email" });
  if (!DATE_RE.test(arrivalDate) || Number.isNaN(Date.parse(arrivalDate))) return json(400, { error: "invalid_date" });
  if (!TIME_RE.test(arrivalTime)) return json(400, { error: "invalid_time" });

  if (!(await underRateLimit(slug))) return json(429, { error: "too_many_requests" });

  const entry = {
    buildingId: slug,
    lastName,
    firstName,
    nationality: text(body.nationality, 60),
    email,
    phone: text(body.phone, 30),
    arrivalDate,
    arrivalTime,
    requests: text(body.requests, 1000),
    lang: body.lang === "en" ? ("en" as const) : ("fr" as const),
    marketing: body.marketing === true,
  };
  await saveCheckin(entry);
  // L'email rejoint aussi la liste « Emails voyageurs » (avec l'accord pour les offres s'il a été donné).
  await saveGuestEmail({ email, buildingId: slug, lang: entry.lang, marketing: entry.marketing });

  const saved = { ...entry, createdAt: Date.now() };
  const [emailed] = await Promise.all([sendRecapEmail(saved, name), sendSlackNotification(saved, name)]);
  return json(200, { ok: true, emailed });
};
