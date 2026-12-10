import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Camera, CheckCircle2, X } from "lucide-react";
import { toast } from "sonner";
import { useProperty } from "@/property/useProperty";
import { PageShell } from "@/components/PageShell";
import { useLanguage } from "@/i18n/LanguageContext";
import { pageText } from "@/property/texts";

const MAX_PHOTOS = 6;
const MAX_SIDE = 1600;

type Kind = "entree" | "sortie";
type Photo = { id: number; blob: Blob; url: string };

/** Réduit une photo (max 1600 px, JPEG) : l'envoi reste léger même depuis un téléphone récent. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob"))), "image/jpeg", 0.8),
  );
}

const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-xl p-4 backdrop-blur-md bg-brand-surface/80 dark:bg-brand-ink/80 text-brand-ink dark:text-white">{children}</div>
);
const inputCls =
  "w-full rounded-xl border border-brand-ink/20 bg-white/90 px-3.5 py-2.5 text-[15px] text-brand-ink placeholder:text-brand-ink/40 focus:outline-none focus:ring-2 focus:ring-brand-ink/30";
const labelCls = "block text-sm font-medium mb-1";

/**
 * État des lieux (site Meeting) : le client coche les points de la liste de l'espace, ajoute des photos et un
 * commentaire, à son arrivée (entrée) et à son départ (sortie). L'équipe le consulte dans l'admin.
 */
export default function Inventory() {
  const { buildingSlug } = useParams<{ buildingSlug: string }>();
  const { data: property } = useProperty();
  const { t, lang } = useLanguage();
  const c = t.inventory;

  const items = useMemo(() => (property?.inventory?.items ?? []).filter((s) => s.trim()), [property]);
  const [kind, setKind] = useState<Kind>("entree");
  const [name, setName] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [checked, setChecked] = useState<number[]>([]);
  const [comment, setComment] = useState("");
  const [website, setWebsite] = useState(""); // champ piège : invisible, rempli seulement par les robots
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  // Libère les aperçus de photos quand la page se ferme.
  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (i: number) => setChecked((cur) => (cur.includes(i) ? cur.filter((n) => n !== i) : [...cur, i]));

  const addPhotos = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files).slice(0, MAX_PHOTOS - photos.length)) {
      try {
        const blob = await shrink(file);
        setPhotos((cur) => (cur.length >= MAX_PHOTOS ? cur : [...cur, { id: Date.now() + Math.random(), blob, url: URL.createObjectURL(blob) }]));
      } catch {
        toast.error(c.photoError);
      }
    }
  };
  const removePhoto = (id: number) => {
    const photo = photos.find((p) => p.id === id);
    if (photo) URL.revokeObjectURL(photo.url);
    setPhotos((cur) => cur.filter((p) => p.id !== id));
  };

  const reset = () => {
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    setPhotos([]);
    setChecked([]);
    setComment("");
    setDone(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !date) return toast.error(c.invalid);
    const body = new FormData();
    body.set("slug", buildingSlug ?? "");
    body.set("kind", kind);
    body.set("name", name.trim());
    body.set("eventDate", date);
    body.set("checked", JSON.stringify(checked));
    body.set("comment", comment);
    body.set("website", website);
    photos.forEach((p, i) => body.append("photos", p.blob, `photo-${i + 1}.jpg`));
    setSending(true);
    try {
      const res = await fetch("/api/inventory", { method: "POST", body });
      if (res.status === 429) return toast.error(c.tooMany);
      if (!res.ok) return toast.error(res.status === 400 ? c.invalid : c.error);
      setDone(true);
    } catch {
      toast.error(c.error);
    } finally {
      setSending(false);
    }
  };

  return (
    <PageShell
      title={pageText(property, "inventory", "title", lang, c.title)}
      subtitle={pageText(property, "inventory", "subtitle", lang, c.subtitle)}
    >
      <div className="px-[30px] pb-6 space-y-4 lg:px-10">
        {done ? (
          <Card>
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <CheckCircle2 className="h-10 w-10" strokeWidth={1.5} />
              <p className="text-lg font-semibold">{c.doneTitle}</p>
              <p className="text-sm opacity-70">{c.doneText}</p>
              <button type="button" onClick={reset} className="mt-3 rounded-full border border-brand-ink/25 px-5 py-2 text-sm font-medium dark:border-white/30">
                {c.again}
              </button>
            </div>
          </Card>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            {/* Entrée / sortie */}
            <div className="grid grid-cols-2 gap-1 rounded-full bg-brand-surface/70 p-1 backdrop-blur-md dark:bg-brand-ink/70">
              {(["entree", "sortie"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={`rounded-full px-3 py-2 text-sm font-semibold transition ${kind === k ? "bg-brand-ink text-white dark:bg-white dark:text-brand-ink" : "text-brand-ink/70 dark:text-white/70"}`}
                >
                  {k === "entree" ? c.entry : c.exit}
                </button>
              ))}
            </div>

            <Card>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls} htmlFor="inv-name">{c.name}</label>
                  <input id="inv-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required />
                </div>
                <div>
                  <label className={labelCls} htmlFor="inv-date">{c.date}</label>
                  <input id="inv-date" type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} required />
                </div>
              </div>
            </Card>

            <Card>
              <p className="mb-2 text-sm font-semibold uppercase tracking-wide">{c.checklist}</p>
              {items.length === 0 ? (
                <p className="text-sm opacity-70">{c.noChecklist}</p>
              ) : (
                <ul className="divide-y divide-brand-ink/10 dark:divide-white/10">
                  {items.map((label, i) => (
                    <li key={i}>
                      <label className="flex cursor-pointer items-center gap-3 py-2.5 text-[15px]">
                        <input type="checkbox" className="h-5 w-5 shrink-0" checked={checked.includes(i)} onChange={() => toggle(i)} />
                        <span>{label}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold uppercase tracking-wide">{c.photos}</p>
                <p className="text-xs opacity-60">{c.photoCount.replace("{n}", String(photos.length)).replace("{max}", String(MAX_PHOTOS))}</p>
              </div>
              {photos.length > 0 && (
                <div className="mb-3 grid grid-cols-3 gap-2">
                  {photos.map((p) => (
                    <div key={p.id} className="relative aspect-square overflow-hidden rounded-lg">
                      <img src={p.url} alt="" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removePhoto(p.id)}
                        aria-label={c.removePhoto}
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {photos.length < MAX_PHOTOS && (
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-brand-ink/30 py-3 text-sm font-medium dark:border-white/30">
                  <Camera className="h-4 w-4" /> {c.addPhotos}
                  <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
                </label>
              )}
            </Card>

            <Card>
              <label className={labelCls} htmlFor="inv-comment">{c.comment}</label>
              <textarea id="inv-comment" className={`${inputCls} min-h-[96px] resize-y`} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} placeholder={c.commentHint} />
            </Card>

            <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} className="absolute left-[-9999px] h-0 w-0 opacity-0" />

            <button
              type="submit"
              disabled={sending}
              className="w-full rounded-full bg-brand-ink px-5 py-3 text-[17px] font-semibold text-white transition disabled:opacity-60 dark:bg-white dark:text-brand-ink"
            >
              {sending ? c.sending : c.submit}
            </button>
          </form>
        )}
      </div>
    </PageShell>
  );
}
