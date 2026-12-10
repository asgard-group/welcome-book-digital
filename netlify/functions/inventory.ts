// État des lieux, public (le lien du livret est partagé par QR code imprimé, sans session). Site Meeting uniquement.
//
//   POST /api/inventory   multipart : slug, kind ("entree" | "sortie"), name, eventDate, checked (JSON : positions cochées),
//                         comment, website (champ piège), photos (fichiers)
//
// La liste des points vient du logement lui-même (admin), pas du client : on n'enregistre que ce qu'elle contient.
import { getBuilding } from "./_lib/building-store";
import { json } from "./_lib/grants";
import { IS_MEETING } from "./_lib/brand";
import { MAX_PHOTOS, MAX_PHOTO_BYTES, saveInventory, sniffImageType, underRateLimit } from "./_lib/inventories";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const text = (v: FormDataEntryValue | null, max: number): string | undefined => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  return s || undefined;
};

export default async (req: Request) => {
  if (!IS_MEETING) return json(404, { error: "not_found" });
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json(400, { error: "invalid_form" });
  }

  // Champ piège caché : seuls les robots le remplissent. On répond « ok » sans rien enregistrer.
  if (text(form.get("website"), 100)) return json(200, { ok: true });

  const slug = text(form.get("slug"), 80) ?? "";
  if (!/^[a-z0-9-]+$/.test(slug)) return json(404, { error: "building_not_found" });
  const building = await getBuilding(slug);
  if (!building) return json(404, { error: "building_not_found" });

  const kind = form.get("kind") === "sortie" ? "sortie" : form.get("kind") === "entree" ? "entree" : null;
  const name = text(form.get("name"), 80);
  const eventDate = typeof form.get("eventDate") === "string" ? (form.get("eventDate") as string) : "";
  if (!kind) return json(400, { error: "invalid_kind" });
  if (!name) return json(400, { error: "missing_name" });
  if (!DATE_RE.test(eventDate) || Number.isNaN(Date.parse(eventDate))) return json(400, { error: "invalid_date" });

  // Points cochés : des positions dans la liste du lieu (valeurs invalides ignorées).
  let checkedIdx: number[] = [];
  try {
    const parsed = JSON.parse(String(form.get("checked") ?? "[]"));
    if (Array.isArray(parsed)) checkedIdx = parsed.filter((n): n is number => Number.isInteger(n));
  } catch {
    return json(400, { error: "invalid_checked" });
  }
  const items = (building.inventory?.items ?? []).filter((s) => typeof s === "string" && s.trim());
  const checks = items.map((label, i) => ({ label, ok: checkedIdx.includes(i) }));

  const files = form.getAll("photos").filter((f): f is File => typeof f !== "string" && f.size > 0);
  if (files.length > MAX_PHOTOS) return json(400, { error: "too_many_photos" });
  const photos: { data: ArrayBuffer; type: string }[] = [];
  for (const f of files) {
    if (f.size > MAX_PHOTO_BYTES) return json(400, { error: "photo_too_large" });
    const data = await f.arrayBuffer();
    const type = sniffImageType(data);
    if (!type) return json(400, { error: "invalid_photo" });
    photos.push({ data, type });
  }

  if (!(await underRateLimit(slug))) return json(429, { error: "too_many_requests" });

  await saveInventory({ buildingId: slug, kind, name, eventDate, checks, comment: text(form.get("comment"), 2000) }, photos);
  return json(200, { ok: true });
};
