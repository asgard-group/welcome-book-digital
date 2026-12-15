import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Camera, CheckCircle2, ClipboardCheck, X } from "lucide-react";
import { toast } from "sonner";
import { useIsPreview, useProperty } from "@/property/useProperty";
import { PageShell } from "@/components/PageShell";
import { useLanguage } from "@/i18n/LanguageContext";
import { pageText } from "@/property/texts";
import type { Translation } from "@/i18n/translations";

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
 * Un état des lieux (entrée ou sortie) : points à cocher, date, photos et commentaire, avec son propre envoi.
 * Le nom est saisi une fois en haut de la page et partagé entre les deux blocs.
 */
function InventoryBlock({ kind, slug, name, website, items, c, onNeedName }: {
  kind: Kind; slug: string; name: string; website: string; items: string[]; c: Translation["inventory"]; onNeedName: () => void;
}) {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [checked, setChecked] = useState<number[]>([]);
  const [comment, setComment] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [sending, setSending] = useState(false);
  // Un état des lieux envoyé ne se remplit pas une seconde fois : on le retient sur l'appareil (pas en prévisualisation admin).
  const isPreview = useIsPreview();
  const doneKey = `joro_inventory_${slug}_${kind}`;
  const [done, setDone] = useState(() => {
    try { return !isPreview && localStorage.getItem(doneKey) === "1"; } catch { return false; }
  });
  const id = `inv-${kind}`;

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
  const removePhoto = (photoId: number) => {
    const photo = photos.find((p) => p.id === photoId);
    if (photo) URL.revokeObjectURL(photo.url);
    setPhotos((cur) => cur.filter((p) => p.id !== photoId));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { onNeedName(); return toast.error(c.invalid); }
    if (!date) return toast.error(c.invalid);
    const body = new FormData();
    body.set("slug", slug);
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
      if (!isPreview) { try { localStorage.setItem(doneKey, "1"); } catch { /* stockage indisponible : sans conséquence */ } }
    } catch {
      toast.error(c.error);
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="flex flex-col items-center gap-2 py-4 text-center">
        <CheckCircle2 className="h-10 w-10" strokeWidth={1.5} />
        <p className="text-lg font-semibold">{c.doneTitle}</p>
        <p className="text-sm opacity-70">{c.doneText}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div>
        <label className={labelCls} htmlFor={`${id}-date`}>{c.date}</label>
        <input id={`${id}-date`} type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} required />
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold uppercase tracking-wide">{c.checklist}</p>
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
      </div>

      <div>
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
      </div>

      <div>
        <label className={labelCls} htmlFor={`${id}-comment`}>{c.comment}</label>
        <textarea id={`${id}-comment`} className={`${inputCls} min-h-[96px] resize-y`} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} placeholder={c.commentHint} />
      </div>

      <button
        type="submit"
        disabled={sending}
        className="w-full rounded-full bg-brand-ink px-5 py-3 text-[17px] font-semibold text-white transition disabled:opacity-60 dark:bg-white dark:text-brand-ink"
      >
        {sending ? c.sending : kind === "entree" ? c.submitEntry : c.submitExit}
      </button>
    </form>
  );
}

/**
 * État des lieux (site Meeting) : deux états des lieux indépendants, entrée (à l'arrivée) et sortie (au départ), entre
 * lesquels on bascule avec le sélecteur ; ils partagent le nom saisi en haut de la page. L'équipe les consulte dans l'admin.
 */
export default function Inventory() {
  const { buildingSlug } = useParams<{ buildingSlug: string }>();
  const { data: property } = useProperty();
  const { t, lang } = useLanguage();
  const c = t.inventory;

  // Même filtre que côté serveur (les positions cochées en dépendent) ; l'anglais suit la même position.
  const items = useMemo(() => {
    const fr = property?.inventory?.items ?? [];
    const en = property?.inventory?.itemsEn ?? [];
    return fr
      .map((label, i) => (lang === "en" && en[i]?.trim() ? en[i] : label))
      .filter((_, i) => fr[i]?.trim());
  }, [property, lang]);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Kind>("entree");
  const [website, setWebsite] = useState(""); // champ piège : invisible, rempli seulement par les robots
  const needName = () => document.getElementById("inv-name")?.focus();

  return (
    <PageShell
      title={pageText(property, "inventory", "title", lang, c.title)}
      subtitle={pageText(property, "inventory", "subtitle", lang, c.subtitle)}
    >
      <div className="px-[30px] pb-6 space-y-4 lg:px-10">
        <Card>
          <label className={labelCls} htmlFor="inv-name">{c.name}</label>
          <input id="inv-name" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required />
        </Card>

        <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} className="absolute left-[-9999px] h-0 w-0 opacity-0" />

        {/* Entrée / sortie : on bascule d'un état des lieux à l'autre, chacun garde son contenu. */}
        <div className="grid grid-cols-2 gap-1 rounded-full bg-brand-surface/70 p-1 backdrop-blur-md dark:bg-brand-ink/70">
          {(["entree", "sortie"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              aria-pressed={kind === k}
              className={`rounded-full px-3 py-2 text-sm font-semibold transition ${kind === k ? "bg-brand-ink text-white dark:bg-white dark:text-brand-ink" : "text-brand-ink/70 dark:text-white/70"}`}
            >
              {k === "entree" ? c.entry : c.exit}
            </button>
          ))}
        </div>

        {(["entree", "sortie"] as const).map((k) => (
          <div key={k} hidden={kind !== k}>
            <Card>
              <h2 className="mb-4 flex items-center gap-3 font-semibold">
                <ClipboardCheck className="h-5 w-5" strokeWidth={2} />
                {k === "entree" ? c.entryTitle : c.exitTitle}
              </h2>
              <InventoryBlock kind={k} slug={buildingSlug ?? ""} name={name} website={website} items={items} c={c} onNeedName={needName} />
            </Card>
          </div>
        ))}
      </div>
    </PageShell>
  );
}
