import type { MenuKey } from "@/property/types";

/**
 * Marque du site, fixée au build par la variable d'environnement VITE_BRAND (« living » par défaut).
 * Un dépôt, deux sites Netlify : Living (logements) et Meeting (espaces événementiels, ex. Tournelles).
 */
export type Brand = "living" | "meeting";

export const BRAND: Brand = import.meta.env.VITE_BRAND === "meeting" ? "meeting" : "living";
export const IS_MEETING = BRAND === "meeting";
export const BRAND_NAME = IS_MEETING ? "Jöro Meeting" : "Jöro Living";

/** Rubriques du livret selon la marque (Meeting : pas de Check-in/out ni d'Explorer, mais un état des lieux). */
export function menuKeysFor(brand: Brand): MenuKey[] {
  return brand === "meeting"
    ? ["checkin", "inventory", "facilities", "services", "info"]
    : ["checkin", "checkout", "facilities", "services", "explore", "info"];
}

/** Sous-titre par défaut de la page d'accueil quand l'admin n'en a pas saisi. */
export function defaultWelcomeSubtitle(brand: Brand, address?: string): string {
  return brand === "meeting" ? (address ?? "") : "43 boulevard Haussmann, Paris 9";
}
