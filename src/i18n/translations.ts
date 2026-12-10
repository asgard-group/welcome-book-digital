import { parse } from "yaml";
import enYaml from "./locales/en.yaml?raw";
import frYaml from "./locales/fr.yaml?raw";
import { IS_MEETING } from "@/lib/brand";

export type Lang = "en" | "fr";

export const translations = {
  en: parse(enYaml),
  fr: parse(frYaml),
};

/**
 * Noms des rubriques du site Meeting (espaces événementiels) : ils remplacent ceux de Living
 * (« Guide du logement », « Urgences », « Explorer »). Le titre d'une rubrique sert aussi de bouton d'accueil.
 */
const MEETING_TITLES: Record<"fr" | "en", { checkin: string; facilities: string; info: string; explore: string }> = {
  fr: { checkin: "Informations pratiques", facilities: "Guide de l'espace", info: "Contacts", explore: "Découvrir les environs" },
  en: { checkin: "Practical information", facilities: "Space guide", info: "Contacts", explore: "Discover the area" },
};

if (IS_MEETING) {
  for (const lang of ["fr", "en"] as const) {
    const t = translations[lang];
    const m = MEETING_TITLES[lang];
    t.checkin.title = t.welcome.menu.checkin = m.checkin;
    t.facilities.title = t.welcome.menu.facilities = m.facilities;
    t.info.securityTitle = t.welcome.menu.info = m.info;
    t.explore.title = t.welcome.menu.explore = m.explore;
  }
  translations.fr.checkin.subtitle = "Wifi, accès à l'espace";
}

export type Translation = typeof translations.en;
