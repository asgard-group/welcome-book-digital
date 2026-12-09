import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import logo from "@/assets/joro-living-logo.png";
import { useLanguage } from "@/i18n/LanguageContext";
import { DEFAULT_BACKGROUND_URL } from "@/property/useProperty";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const field =
  "w-full rounded-xl border border-white/25 bg-white/90 px-3.5 py-2.5 text-[15px] text-brand-ink placeholder:text-brand-ink/40 focus:outline-none focus:ring-2 focus:ring-white/60";
const label = "block text-sm font-medium text-white mb-1";

/**
 * Check-in en ligne : page publique (lien envoyé au voyageur avant son arrivée, sans magic link).
 * Un seul lien pour tous les logements : le voyageur choisit le sien dans une liste
 * (ou il est présélectionné par un ancien lien /check-in/<logement>).
 * Seuls les noms publics des logements sont exposés ; l'adresse et les codes restent derrière le lien magique.
 */
export default function OnlineCheckin() {
  const { buildingSlug } = useParams<{ buildingSlug: string }>();
  const { t, lang, setLang } = useLanguage();
  const c = t.onlineCheckin;

  const [buildings, setBuildings] = useState<{ id: string; name: string }[] | undefined>(undefined); // undefined = chargement
  const [slug, setSlug] = useState(buildingSlug ?? "");
  const [form, setForm] = useState({
    lastName: "", firstName: "", nationality: "", email: "", phone: "",
    arrivalDate: "", arrivalTime: "", requests: "", website: "",
  });
  // Accord pour les offres : jamais coché d'avance.
  const [marketing, setMarketing] = useState(false);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetch("/api/checkin")
      .then(async (r) => setBuildings(r.ok ? (await r.json()).buildings : []))
      .catch(() => setBuildings([]));
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const today = new Date().toISOString().slice(0, 10);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = slug && form.lastName.trim() && form.firstName.trim() && EMAIL_RE.test(form.email.trim()) && form.arrivalDate && form.arrivalTime;
    if (!ok) return toast.error(c.invalid);
    setSending(true);
    try {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, slug, lang, marketing }),
      });
      if (res.status === 429) return toast.error(c.tooMany);
      if (!res.ok) return toast.error(res.status === 400 ? c.invalid : c.error);
      setDone(true);
    } catch {
      toast.error(c.error);
    } finally {
      setSending(false);
    }
  };

  const date = form.arrivalDate
    ? new Date(`${form.arrivalDate}T12:00:00`).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { dateStyle: "long" })
    : "";

  return (
    <div className="min-h-screen w-full relative bg-brand-ink">
      <img src={DEFAULT_BACKGROUND_URL} alt="" className="fixed inset-0 h-full w-full object-cover" />
      <div className="fixed inset-0 bg-brand-ink/70" />

      <div className="relative z-10 mx-auto w-full max-w-[520px] px-5 py-8">
        <div className="flex items-center justify-between">
          <img src={logo} alt="Jöro Living" className="h-8 w-auto object-contain brightness-0 invert" />
          <div className="flex gap-1 text-sm">
            {(["fr", "en"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                className={`rounded-full px-3 py-1 font-medium transition ${lang === l ? "bg-white text-brand-ink" : "text-white/70 hover:text-white"}`}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {buildings === undefined ? null : buildings.length === 0 ? (
          <div className="mt-16 text-center text-white space-y-2">
            <h1 className="text-2xl font-semibold">{c.unknownTitle}</h1>
            <p className="text-white/80">{c.unknownText}</p>
          </div>
        ) : done ? (
          <div className="mt-16 text-center text-white space-y-2">
            <h1 className="text-2xl font-semibold">{c.doneTitle}</h1>
            <p className="text-white/80">{c.doneText.replace("{time}", form.arrivalTime).replace("{date}", date)}</p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-4 rounded-2xl bg-brand-ink/55 p-5 backdrop-blur-md" noValidate>
            <div className="text-white">
              <h1 className="text-2xl font-semibold font-serif uppercase">{c.title}</h1>
              <p className="text-white/80 text-sm">{c.subtitle}</p>
            </div>

            <div>
              <label className={label} htmlFor="ci-apt">{c.apartment}</label>
              <select id="ci-apt" className={field} value={slug} onChange={(e) => setSlug(e.target.value)} required>
                <option value="">{c.apartmentPlaceholder}</option>
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label} htmlFor="ci-last">{c.lastName}</label>
                <input id="ci-last" className={field} value={form.lastName} onChange={set("lastName")} autoComplete="family-name" maxLength={80} required />
              </div>
              <div>
                <label className={label} htmlFor="ci-first">{c.firstName}</label>
                <input id="ci-first" className={field} value={form.firstName} onChange={set("firstName")} autoComplete="given-name" maxLength={80} required />
              </div>
            </div>
            <div>
              <label className={label} htmlFor="ci-email">{c.email}</label>
              <input id="ci-email" type="email" className={field} value={form.email} onChange={set("email")} autoComplete="email" maxLength={254} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label} htmlFor="ci-nat">{c.nationality}</label>
                <input id="ci-nat" className={field} value={form.nationality} onChange={set("nationality")} autoComplete="country-name" maxLength={60} />
              </div>
              <div>
                <label className={label} htmlFor="ci-phone">{c.phone}</label>
                <input id="ci-phone" type="tel" className={field} value={form.phone} onChange={set("phone")} autoComplete="tel" maxLength={30} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label} htmlFor="ci-date">{c.arrivalDate}</label>
                <input id="ci-date" type="date" className={field} value={form.arrivalDate} onChange={set("arrivalDate")} min={today} required />
              </div>
              <div>
                <label className={label} htmlFor="ci-time">{c.arrivalTime}</label>
                <input id="ci-time" type="time" className={field} value={form.arrivalTime} onChange={set("arrivalTime")} required />
              </div>
            </div>
            <div>
              <label className={label} htmlFor="ci-req">{c.requests}</label>
              <textarea id="ci-req" className={`${field} min-h-[96px] resize-y`} value={form.requests} onChange={set("requests")} maxLength={1000} />
            </div>

            {/* Champ piège : invisible pour les voyageurs, rempli seulement par les robots. */}
            <input
              type="text" tabIndex={-1} autoComplete="off" aria-hidden="true"
              value={form.website} onChange={set("website")}
              className="absolute left-[-9999px] h-0 w-0 opacity-0"
            />

            <label className="flex items-start gap-2.5 text-sm text-white cursor-pointer">
              <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
              <span>{c.marketingOptIn}</span>
            </label>
            <p className="text-xs text-white/60">{c.notice}</p>

            <button
              type="submit"
              disabled={sending}
              className="w-full rounded-full bg-white px-5 py-3 text-[17px] font-semibold text-brand-ink transition disabled:opacity-60"
            >
              {sending ? c.sending : c.submit}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
