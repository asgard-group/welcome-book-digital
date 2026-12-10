// États des lieux, pour l'admin (lecture seule, suppression possible). Site Meeting uniquement.
//
//   GET    /api/inventories                 → { inventories }   du plus récent au plus ancien
//   GET    /api/inventories?key=xxx&photo=n → l'image n d'un état des lieux (réservée à l'admin)
//   DELETE /api/inventories?key=xxx         → supprime un état des lieux et ses photos
import { isAdminRequest } from "./_lib/admin";
import { getBuilding } from "./_lib/building-store";
import { json } from "./_lib/grants";
import { IS_MEETING } from "./_lib/brand";
import { deleteInventory, getInventoryPhoto, listInventories } from "./_lib/inventories";

export default async (req: Request) => {
  if (!IS_MEETING) return json(404, { error: "not_found" });
  if (!(await isAdminRequest(req))) return json(401, { error: "unauthorized" });
  const url = new URL(req.url);

  if (req.method === "DELETE") {
    const key = url.searchParams.get("key");
    if (!key) return json(400, { error: "missing_key" });
    await deleteInventory(key);
    return json(200, { ok: true });
  }

  if (req.method === "GET") {
    const photo = url.searchParams.get("photo");
    if (photo !== null) {
      const key = url.searchParams.get("key") ?? "";
      const index = Number(photo);
      if (!key || !Number.isInteger(index) || index < 0) return json(400, { error: "invalid_photo" });
      const img = await getInventoryPhoto(key, index);
      if (!img) return json(404, { error: "not_found" });
      return new Response(img.data, { headers: { "content-type": img.type, "cache-control": "private, max-age=3600" } });
    }

    const rows = await listInventories();
    const names: Record<string, string> = {};
    await Promise.all(
      [...new Set(rows.map((r) => r.buildingId))].map(async (id) => {
        names[id] = (await getBuilding(id))?.name ?? id;
      }),
    );
    return json(200, {
      inventories: rows
        .map((r) => ({ ...r, buildingName: names[r.buildingId] ?? r.buildingId }))
        .sort((a, b) => b.createdAt - a.createdAt),
    });
  }

  return json(405, { error: "method_not_allowed" });
};
