// Contenu statique des logements (buildings.json, généré par la synchro Notion).
// Réservé au site Living : le site Meeting n'y lit JAMAIS (ce fichier contient les codes d'accès des appartements).
import data from "../_data/buildings.json";
import { IS_MEETING } from "./brand";

export const staticBuildings: Record<string, unknown> = IS_MEETING ? {} : (data as Record<string, unknown>);
