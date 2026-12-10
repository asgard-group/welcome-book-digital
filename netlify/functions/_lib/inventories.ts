// États des lieux (site Jöro Meeting) : formulaire rempli par le client de l'espace, consulté en lecture seule dans l'admin.
//
// Un enregistrement par envoi dans le store Blobs "inventories" (clé `<slug>/<date>-<aléa>`).
// Les photos sont dans le store "inventory_photos" (clé `<clé de l'enregistrement>/p<n>`) : elles ne sont servies qu'à l'admin.
import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

export type InventoryEntry = {
  buildingId: string;
  kind: "entree" | "sortie";
  /** Nom de la personne qui remplit l'état des lieux. */
  name: string;
  /** AAAA-MM-JJ, saisi par le client. */
  eventDate: string;
  /** Les points de la liste du lieu au moment de l'envoi, cochés ou non. */
  checks: { label: string; ok: boolean }[];
  comment?: string;
  /** Nombre de photos enregistrées (p0 … p<n-1>). */
  photoCount: number;
  createdAt: number;
};

/** Limites d'envoi : l'envoi est public (QR code imprimé), on borne donc ce qu'il peut stocker. */
export const MAX_PHOTOS = 6;
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024;
export const MAX_PER_HOUR = 20;

const store = () => getStore("inventories");
const photoStore = () => getStore("inventory_photos");
const rateStore = () => getStore("checkin_rate");

export async function saveInventory(
  entry: Omit<InventoryEntry, "createdAt" | "photoCount">,
  photos: { data: ArrayBuffer; type: string }[],
): Promise<string> {
  const key = `${entry.buildingId}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  await Promise.all(
    photos.map((p, i) => photoStore().set(`${key}/p${i}`, p.data, { metadata: { contentType: p.type } })),
  );
  await store().setJSON(key, { ...entry, photoCount: photos.length, createdAt: Date.now() });
  return key;
}

export async function listInventories(): Promise<Array<{ key: string } & InventoryEntry>> {
  const { blobs } = await store().list();
  const rows = await Promise.all(
    blobs.map(async (b) => {
      const entry = (await store().get(b.key, { type: "json" })) as InventoryEntry | null;
      return entry ? { key: b.key, ...entry } : null;
    }),
  );
  return rows.filter(Boolean) as Array<{ key: string } & InventoryEntry>;
}

export async function getInventoryPhoto(key: string, index: number): Promise<{ data: ArrayBuffer; type: string } | null> {
  const res = await photoStore().getWithMetadata(`${key}/p${index}`, { type: "arrayBuffer" });
  if (!res) return null;
  return { data: res.data as ArrayBuffer, type: String((res.metadata as { contentType?: string })?.contentType ?? "image/jpeg") };
}

export async function deleteInventory(key: string): Promise<void> {
  const entry = (await store().get(key, { type: "json" })) as InventoryEntry | null;
  for (let i = 0; i < (entry?.photoCount ?? 0); i++) await photoStore().delete(`${key}/p${i}`);
  await store().delete(key);
}

/** Limite d'envois par espace et par heure. */
export async function underRateLimit(slug: string): Promise<boolean> {
  const key = `inv/${slug}/${Math.floor(Date.now() / 3_600_000)}`;
  const count = Number(((await rateStore().get(key, { type: "text" })) as string | null) ?? 0);
  if (count >= MAX_PER_HOUR) return false;
  await rateStore().set(key, String(count + 1));
  return true;
}

/** Vérifie que le contenu est bien une image JPEG, PNG ou WebP (le type annoncé par le navigateur ne suffit pas). */
export function sniffImageType(buf: ArrayBuffer): "image/jpeg" | "image/png" | "image/webp" | null {
  const b = new Uint8Array(buf.slice(0, 12));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}
