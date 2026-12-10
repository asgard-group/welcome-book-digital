// Marque du site : « living » (par défaut) ou « meeting ». Réglée par la variable d'environnement VITE_BRAND
// (même variable que pour le build du site ; à ajouter aussi à la portée « Functions » dans Netlify).
// Un dépôt, deux sites Netlify : chaque site a sa propre valeur, son propre admin et ses propres données.
export const IS_MEETING = process.env.VITE_BRAND === "meeting";
export const BRAND_NAME = IS_MEETING ? "Jöro Meeting" : "Jöro Living";
