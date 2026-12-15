// Shared helpers for reading and writing building data from Netlify Blobs.
// The store is "building_data", key = apartment slug.
// Falls back to the static buildings.json for slugs not yet in Blobs.
import { getStore } from "@netlify/blobs";

export type Bilingual = { fr: string; en: string };

export type PlaceItem = {
  name: string;
  address?: string;
  distance?: string;
  description?: Bilingual;
  type?: string;
  /** Traduction anglaise de `type`, calculée à l'enregistrement. */
  typeEn?: string;
};

export type ServiceItem = {
  name: Bilingual;
  icon?: string;
  email?: string;
  /** Sous-texte affiché sous le nom du service (optionnel). */
  description?: Bilingual;
};

export type AccessStep = {
  name: Bilingual;
  detail?: Bilingual;
  code?: string;
  /** Affiche le code avant le texte (« A4326 puis OK… »). */
  codeFirst?: boolean;
};

export type StayBlock = {
  kind: "arrivee" | "depart" | "information";
  name: Bilingual;
  detail?: Bilingual;
};

export type Photo = { url: string; caption?: Bilingual };

export type FaqItem = {
  name: Bilingual;
  detail?: Bilingual;
  photo?: Photo;
};

export type FacilityItem = {
  name: Bilingual;
  detail?: Bilingual;
  videoUrl?: string;
  photo?: Photo;
  photos?: Photo[];
};

export type FacilitySection = {
  id: string;
  title: Bilingual;
  /** "rules" : règlement intérieur ; "steps" : étapes numérotées (Meeting : sortie / fermeture de l'espace). */
  kind: "video" | "rules" | "steps";
  icon?: string;
  items: FacilityItem[];
};

export type BuildingData = {
  id: string;
  name: string;
  address: string;
  wifi: { network: string; password: string };
  guestWifi?: { network: string; password: string };
  colors?: { primary: string; secondary: string };
  backgroundUrl?: string;
  logoUrl?: string;
  access: AccessStep[];
  extraInfo: FaqItem[];
  stay: StayBlock[];
  services: {
    included: ServiceItem[];
    quote: ServiceItem[];
  };
  addresses: {
    restaurants: PlaceItem[];
    shopping: PlaceItem[];
    culture: PlaceItem[];
    enfants: PlaceItem[];
    wellness: PlaceItem[];
    pratique: PlaceItem[];
  };
  facilities?: { sections: FacilitySection[] };
  /** Titres, sous-titres et libellés de boutons personnalisés. */
  texts?: {
    menu?: Record<string, Bilingual>;
    menuOrder?: string[];
    pages?: Record<string, { title?: Bilingual; subtitle?: Bilingual; hideSubtitle?: boolean }>;
  };
  /** Contact WhatsApp des services « En plus », choisi parmi ceux des Urgences (repéré par son numéro). Absent = le premier. */
  servicesContact?: { name: string; phone: string };
  /** Bandeau de la page Check-in/out : libellés et heures (admin). Absent = valeurs par défaut. */
  schedule?: { arrivalLabel?: Bilingual; arrivalTime?: string; departureLabel?: Bilingual; departureTime?: string };
  /** Encarts libres de la page Infos pratiques (icône, titre, texte), saisis dans l'admin. */
  notes?: { icon?: string; title: Bilingual; detail?: Bilingual }[];
  /** Site Meeting : titre du bloc d'accès de « Informations pratiques » (absent = « Accès / ouverture de l'espace »). */
  accessTitle?: Bilingual;
  /** Site Meeting : points de la liste de l'état des lieux (identique à l'entrée et à la sortie), saisis dans l'admin. */
  inventory?: { items: string[]; itemsEn?: string[] };
  /** Page Urgences : texte d'information, contacts et email. Absent = contenu par défaut. */
  emergency?: {
    info?: Bilingual;
    contacts?: { name: string; role?: string; roleEn?: string; phone: string }[];
    email?: string;
    providers?: { title?: Bilingual; detail?: Bilingual };
  };
};

function store() {
  return getStore("building_data");
}

export async function getBuilding(slug: string): Promise<BuildingData | null> {
  const data = await store().get(slug, { type: "json" });
  return (data as BuildingData) ?? null;
}

export async function putBuilding(data: BuildingData): Promise<void> {
  await store().setJSON(data.id, data);
}

export async function deleteBuilding(slug: string): Promise<void> {
  await store().delete(slug);
}

export async function listBuildingSlugs(): Promise<string[]> {
  const { blobs } = await store().list();
  return blobs.map((b) => b.key);
}
