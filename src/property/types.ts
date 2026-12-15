/**
 * A piece of Notion-sourced text, auto-translated to English at sync time
 * (see `scripts/sync-notion.mjs`'s `translateToEnglish`). `en` falls back to
 * the French text when translation wasn't available at sync time.
 */
export type Bilingual = { fr: string; en: string };

/** One titled entry of a Notion list (access steps, extra info, check-in/out blocks). */
/** Photo envoyée depuis l'admin (réponse d'une question de la FAQ, élément du guide), avec légende facultative. */
export type Photo = { url: string; caption?: Bilingual };

export type TextEntry = { name: Bilingual; detail?: Bilingual; photo?: Photo };

/** Pages du livret dont le titre / sous-titre est personnalisable. */
export type PageKey = "onboarding" | "welcome" | "checkin" | "inventory" | "facilities" | "checkout" | "services" | "explore" | "info";
/** Boutons de la page d'accueil. */
export type MenuKey = Exclude<PageKey, "onboarding" | "welcome">;
/** Textes personnalisés (vides = texte par défaut). */
export type BuildingTexts = {
  menu?: Partial<Record<MenuKey, Bilingual>>;
  /** Ordre des boutons de la page d'accueil (et des onglets desktop). Absent = ordre par défaut. */
  menuOrder?: MenuKey[];
  /** `notice` (écran de première connexion) : mention sur l'usage de l'email, sous le champ. */
  /** `hideSubtitle` : la page n'affiche aucun sous-titre (ni personnalisé, ni par défaut). */
  pages?: Partial<Record<PageKey, { title?: Bilingual; subtitle?: Bilingual; hideSubtitle?: boolean; notice?: Bilingual }>>;
};


/**
 * Shape of a single apartment's guest-facing data.
 *
 * Served by `GET /api/building?slug=` (see `netlify/functions/building.ts`) only
 * to a guest holding a valid magic link for that apartment, backed by
 * `netlify/functions/_data/buildings.json`. Keep this in sync with that file.
 */
export type PropertyData = {
  /** Stable building identifier; matches its key in `buildings.json`. */
  id: string;
  /** Public-facing building / property name (shown on the welcome screen). */
  name: string;
  /** Optional until every building sets it. */
  address?: string;
  wifi: {
    network: string;
    password: string;
  };
  /** Titres, sous-titres et libellés de boutons personnalisés (admin). */
  texts?: BuildingTexts;
  /** Contact WhatsApp des services « En plus », choisi parmi ceux des Urgences (repéré par son numéro). Absent = le premier. */
  servicesContact?: { name: string; phone: string };
  /** Bandeau de la page Check-in/out : libellés et heures (admin). Absent = valeurs par défaut. */
  schedule?: { arrivalLabel?: Bilingual; arrivalTime?: string; departureLabel?: Bilingual; departureTime?: string };
  /** Site Meeting : points de la liste de l'état des lieux (admin). */
  inventory?: { items: string[]; itemsEn?: string[] };
  /** Encarts libres de la page Infos pratiques (icône, titre, texte), saisis dans l'admin. */
  notes?: { icon?: string; title: Bilingual; detail?: Bilingual }[];
  /** Page Urgences : texte d'information, contacts et email (admin). Absent = contenu par défaut. */
  emergency?: {
    info?: Bilingual;
    contacts?: { name: string; role?: string; roleEn?: string; phone: string }[];
    email?: string;
    /** Site Meeting : bloc libre (titre + texte, sans icône) sous les contacts, pour les prestataires. */
    providers?: { title?: Bilingual; detail?: Bilingual };
  };
  /** Guest wifi network, separate from the main one above. Optional until every building sets it. */
  guestWifi?: {
    network: string;
    password: string;
  };
  /** epoch ms when the guest's access ends; sent by the API with the grant. */
  validUntil?: number;
  /** "Accès" sub-database: ordered steps to get in (door codes, floor, keys...). */
  access?: (TextEntry & { code?: string; codeFirst?: boolean })[];
  /** Site Meeting : titre personnalisé du bloc d'accès. */
  accessTitle?: Bilingual;
  /** "Infos complémentaires" sub-database: lights, A/C, other tips. */
  extraInfo?: TextEntry[];
  /** "Check-in / Check-out" sub-database: arrival, departure and info blocks. */
  stay?: (TextEntry & { kind: "arrivee" | "depart" | "information" })[];
  /** Brand colors as hex strings. Optional until every building sets them. */
  colors?: {
    primary: string;
    secondary: string;
  };
  /** Hero background photo, served from /buildings/<id>/. Optional until every building sets it. */
  backgroundUrl?: string;
  /** Client logo, served from /buildings/<id>/. Optional until every building sets it. */
  logoUrl?: string;
  /** From the building's Notion "Services" sub-database. Optional until synced. */
  services?: {
    included: { name: Bilingual; icon: string; description?: Bilingual }[];
    quote: { name: Bilingual; icon: string; email?: string; description?: Bilingual; stayLink?: boolean }[];
  };
  /**
   * From the building's Notion "Adresses utiles" sub-database, grouped by category id.
   * Optional until synced. `name`/`address` aren't translated (real place names/addresses).
   */
  addresses?: Record<
    string,
    { name: string; address?: string; distance?: string; price?: string; description?: Bilingual; type?: string; typeEn?: string }[]
  >;
  /**
   * From the building's Notion "Guide de l'espace" sub-databases (equipment + floors),
   * merged into one ordered list of sections. Optional until synced.
   */
  facilities?: {
    sections: {
      id: string;
      title: Bilingual;
      kind: "video" | "info" | "rules" | "steps";
      icon?: string;
      /** Shared image for "info" (floor) sections. */
      imageUrl?: string;
      items: {
        name: Bilingual;
        detail?: Bilingual;
        videoUrl?: string;
        /** Vidéo envoyée depuis l'admin (servie par /api/media), lue dans la fenêtre de notice. */
        videoFile?: string;
        /** Texte de la notice, affiché dans la fenêtre au-dessus de la vidéo. */
        notice?: Bilingual;
        /** Photo affichée dans la fenêtre de notice, sous le texte. */
        photo?: Photo;
        /** Photos supplémentaires de la notice (affichées après `photo`). */
        photos?: Photo[];
        /** Per-item image for "video" (equipment) sections. */
        imageUrl?: string;
      }[];
    }[];
  };
};
