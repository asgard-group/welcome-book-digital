// Check-ins en ligne : formulaire rempli par le voyageur avant son arrivée.
//
// Un enregistrement par envoi dans le store Blobs "checkins" (clé `<slug>/<date>-<aléa>`).
// Les réglages (adresse qui reçoit le récap) sont dans le store "checkin_settings".
import { getStore } from "@netlify/blobs";
import { BRAND_NAME } from "./brand";
import crypto from "node:crypto";

export type Checkin = {
  buildingId: string;
  lastName: string;
  firstName: string;
  nationality?: string;
  email: string;
  phone?: string;
  /** AAAA-MM-JJ, saisi par le voyageur (le lien est commun à tout le logement). */
  arrivalDate: string;
  /** HH:MM */
  arrivalTime: string;
  requests?: string;
  lang: "fr" | "en";
  /** Le voyageur a coché « recevoir les offres » (jamais coché d'avance). */
  marketing: boolean;
  createdAt: number;
};

export type CheckinSettings = { notifyEmail?: string };

const store = () => getStore("checkins");
const settingsStore = () => getStore("checkin_settings");
const rateStore = () => getStore("checkin_rate");

export async function saveCheckin(entry: Omit<Checkin, "createdAt">): Promise<string> {
  const key = `${entry.buildingId}/${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  await store().setJSON(key, { ...entry, createdAt: Date.now() });
  return key;
}

export async function listCheckins(): Promise<Array<{ key: string } & Checkin>> {
  const { blobs } = await store().list();
  const rows = await Promise.all(
    blobs.map(async (b) => {
      const entry = (await store().get(b.key, { type: "json" })) as Checkin | null;
      return entry ? { key: b.key, ...entry } : null;
    }),
  );
  return rows.filter(Boolean) as Array<{ key: string } & Checkin>;
}

export async function deleteCheckin(key: string): Promise<void> {
  await store().delete(key);
}

export async function getSettings(): Promise<CheckinSettings> {
  return ((await settingsStore().get("settings", { type: "json" })) as CheckinSettings | null) ?? {};
}

export async function putSettings(settings: CheckinSettings): Promise<void> {
  await settingsStore().setJSON("settings", settings);
}

/** Adresse qui reçoit le récap : réglage de l'admin, sinon variable CHECKIN_NOTIFY_EMAIL. */
export async function notifyAddress(): Promise<string> {
  return ((await getSettings()).notifyEmail || process.env.CHECKIN_NOTIFY_EMAIL || "").trim();
}

/** Limite d'envois par logement et par heure : protège la boîte de réservation d'un envoi en masse. */
export const MAX_PER_HOUR = 30;
export async function underRateLimit(slug: string): Promise<boolean> {
  const key = `${slug}/${Math.floor(Date.now() / 3_600_000)}`;
  const count = Number(((await rateStore().get(key, { type: "text" })) as string | null) ?? 0);
  if (count >= MAX_PER_HOUR) return false;
  await rateStore().set(key, String(count + 1));
  return true;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Récap envoyé à l'équipe dès que le voyageur finalise son check-in. Renvoie false si l'envoi n'a pas pu partir. */
export async function sendRecapEmail(entry: Checkin, buildingName: string): Promise<boolean> {
  const to = await notifyAddress();
  if (!to || !process.env.RESEND_API_KEY) return false;
  const row = (label: string, value?: string) =>
    value ? `<tr><td style="padding:4px 12px 4px 0;color:#666">${label}</td><td style="padding:4px 0"><b>${esc(value)}</b></td></tr>` : "";
  const date = new Date(`${entry.arrivalDate}T12:00:00`).toLocaleDateString("fr-FR", { dateStyle: "full" });
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "Jöro <onboarding@resend.dev>",
        to,
        reply_to: entry.email,
        subject: `Check-in en ligne — ${entry.firstName} ${entry.lastName} — ${buildingName}`,
        html: `<p>Un voyageur a finalisé son check-in en ligne.</p>
<table style="border-collapse:collapse;font-family:sans-serif;font-size:14px">
${row("Logement", buildingName)}
${row("Nom", entry.lastName)}
${row("Prénom", entry.firstName)}
${row("Arrivée", `${date} à ${entry.arrivalTime}`)}
${row("Email", entry.email)}
${row("Téléphone", entry.phone)}
${row("Nationalité", entry.nationality)}
${row("Autres demandes", entry.requests)}
${row("Offres par email", entry.marketing ? "acceptées" : "non")}
</table>
<p style="color:#666;font-size:12px">Retrouvez tous les check-ins dans l'admin ${BRAND_NAME}, page « Check-ins ».</p>`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Échappement Slack : « & < > » seulement, ce qui neutralise aussi @channel et les liens écrits par un voyageur. */
const slackEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Prévient l'équipe dans Slack (webhook entrant, variable SLACK_WEBHOOK_URL). Message volontairement réduit :
 * nom, logement, arrivée et demandes particulières. Email, téléphone et nationalité restent dans l'admin.
 * Ne bloque jamais le check-in : renvoie false si rien n'est configuré ou si Slack ne répond pas.
 */
export async function sendSlackNotification(entry: Checkin, buildingName: string): Promise<boolean> {
  const url = process.env.SLACK_WEBHOOK_URL;
  if (!url) return false;
  const date = new Date(`${entry.arrivalDate}T12:00:00`).toLocaleDateString("fr-FR", { dateStyle: "full" });
  const lines = [
    `*Nouveau check-in en ligne* — ${slackEsc(buildingName)}`,
    `Voyageur : ${slackEsc(entry.firstName)} ${slackEsc(entry.lastName)}`,
    `Arrivée : ${date}`,
    `Heure d'arrivée : ${entry.arrivalTime}`,
    ...(entry.requests ? [`Demandes particulières : ${slackEsc(entry.requests)}`] : []),
  ];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000); // Slack lent : on n'attend pas plus de 5 s
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: lines.join("\n") }),
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
