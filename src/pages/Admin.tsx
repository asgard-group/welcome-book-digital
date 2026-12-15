import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Eye, Key, LogOut, X, Copy, Check, Trash2, ChevronLeft, ChevronUp, ChevronDown, Mail, Download, RefreshCw, ClipboardCheck } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { BRAND, IS_MEETING, defaultWelcomeSubtitle } from "@/lib/brand";
import { SERVICE_ICON_OPTIONS } from "@/lib/serviceIcons";
import { DEFAULT_BACKGROUND_URL, setAdminPreview } from "@/property/useProperty";
import { translations } from "@/i18n/translations";
import { orderedMenuKeys } from "@/property/menu";
import { FACILITY_ICON_OPTIONS } from "@/lib/facilityIcons";
import { DEFAULT_ARRIVAL_TIME, DEFAULT_DEPARTURE_TIME, isStayServiceName } from "@/property/stay";
import {
  DEFAULT_EMERGENCY_CONTACTS,
  DEFAULT_EMERGENCY_EMAIL,
  DEFAULT_EMERGENCY_INFO,
  emergencyContacts,
  servicesContact,
  type EmergencyContact,
} from "@/property/emergency";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/* ─── Types ──────────────────────────────────────────────────────────────── */
type Bilingual = { fr: string; en: string };
type PlaceItem = { name: string; address?: string; distance?: string; description?: Bilingual; type?: string };
type ServiceItem = { name: Bilingual; icon?: string; email?: string; description?: Bilingual; stayLink?: boolean };
type AccessStep = { name: Bilingual; detail?: Bilingual; code?: string; codeFirst?: boolean };
type StayBlock = { kind: "arrivee" | "depart" | "information"; name: Bilingual; detail?: Bilingual };
type NoteBlock = { icon?: string; title: Bilingual; detail?: Bilingual };
type Photo = { url: string; caption?: Bilingual };
type FaqItem = { name: Bilingual; detail?: Bilingual; photo?: Photo };
type FacilityItem = { name: Bilingual; detail?: Bilingual; videoUrl?: string; videoFile?: string; notice?: Bilingual; photo?: Photo; photos?: Photo[] };
type FacilitySection = { id: string; title: Bilingual; kind: "video" | "rules" | "steps"; icon?: string; items: FacilityItem[] };

type BuildingData = {
  id: string;
  name: string;
  address: string;
  wifi: { network: string; password: string };
  guestWifi?: { network: string; password: string };
  colors?: { primary: string; secondary: string };
  backgroundUrl?: string;
  logoUrl?: string;
  access: AccessStep[];
  /** Site Meeting : titre du bloc d'accès. */
  accessTitle?: Bilingual;
  extraInfo: FaqItem[];
  stay: StayBlock[];
  services: { included: ServiceItem[]; quote: ServiceItem[] };
  addresses: {
    restaurants: PlaceItem[];
    shopping: PlaceItem[];
    culture: PlaceItem[];
    enfants: PlaceItem[];
    wellness: PlaceItem[];
    pratique: PlaceItem[];
  };
  facilities?: { sections: FacilitySection[] };
  texts?: {
    menu?: Record<string, Bilingual>;
    menuOrder?: string[];
    pages?: Record<string, { title?: Bilingual; subtitle?: Bilingual; hideSubtitle?: boolean; notice?: Bilingual }>;
  };
  notes?: NoteBlock[];
  servicesContact?: { name: string; phone: string };
  schedule?: { arrivalLabel?: Bilingual; arrivalTime?: string; departureLabel?: Bilingual; departureTime?: string };
  /** Site Meeting : points de la liste de l'état des lieux. */
  inventory?: { items: string[] };
  emergency?: { info?: Bilingual; contacts?: EmergencyContact[]; email?: string; providers?: { title?: Bilingual; detail?: Bilingual } };
};

type BuildingOption = { id: string; name: string; hasDefault?: boolean };

/* ─── Design tokens ──────────────────────────────────────────────────────── */
const cream = "bg-white";
const card = "bg-white border border-ds-line";

function emptyBuilding(): BuildingData {
  return {
    id: "",
    name: "",
    address: "",
    wifi: { network: "", password: "" },
    access: [],
    extraInfo: [],
    // Horaires d'arrivée/départ d'un séjour : propres à Living (la rubrique Check-in/out n'existe pas sur Meeting).
    stay: IS_MEETING ? [] : [
      { kind: "arrivee", name: { fr: "Arrivée", en: "Arrival" }, detail: { fr: "Arrivée à partir de 15h.", en: "Check-in from 3pm." } },
      { kind: "depart", name: { fr: "Départ", en: "Departure" }, detail: { fr: "Check-out avant 11h00.", en: "Check-out before 11am." } },
    ],
    services: { included: [], quote: [] },
    addresses: { restaurants: [], shopping: [], culture: [], enfants: [], wellness: [], pratique: [] },
  };
}

/** Ensures all array/object fields exist even when loading from incomplete legacy data. */
function normalizeBuilding(raw: Record<string, unknown>): BuildingData {
  const base = emptyBuilding();
  const svc = (raw.services as BuildingData["services"] | undefined) ?? { included: [], quote: [] };
  const addr = (raw.addresses as BuildingData["addresses"] | undefined) ?? base.addresses;
  return {
    ...base,
    ...(raw as Partial<BuildingData>),
    access: (raw.access as AccessStep[]) ?? [],
    extraInfo: (raw.extraInfo as FaqItem[]) ?? [],
    stay: (raw.stay as StayBlock[]) ?? base.stay,
    services: {
      included: svc.included ?? [],
      // Logements enregistrés avant la case « raccourci Check-in/out » : on la coche d'après le nom d'origine.
      quote: (svc.quote ?? []).some((q) => q.stayLink !== undefined)
        ? svc.quote
        : (svc.quote ?? []).map((q) => ({ ...q, stayLink: isStayServiceName(q.name?.fr ?? "") })),
    },
    addresses: {
      restaurants: addr.restaurants ?? [],
      shopping: addr.shopping ?? [],
      culture: addr.culture ?? [],
      enfants: addr.enfants ?? [],
      wellness: addr.wellness ?? [],
      pratique: addr.pratique ?? [],
    },
  };
}

/* ─── Reusable form primitives ───────────────────────────────────────────── */
const inputCls = "w-full rounded-none border border-ds-line bg-ds-seg px-3.5 py-2.5 text-sm text-ds-ink placeholder:text-ds-ink/30 focus:outline-none focus:border-ds-accent focus:ring-2 focus:ring-ds-sky";
const textareaCls = `${inputCls} resize-y min-h-[80px] text-[13px] leading-relaxed`;
const labelCls = "block text-xs font-medium text-ds-ink/60 mb-1 uppercase tracking-wide";
const sectionTitle = "text-sm font-semibold text-ds-ink mb-3";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><label className={labelCls}>{label}</label>{children}</div>;
}

function BilingualInput({
  label, value, onChange, multiline = false, placeholder
}: {
  label: string; value: Bilingual; onChange: (v: Bilingual) => void; multiline?: boolean; placeholder?: string;
}) {
  const cls = multiline ? textareaCls : inputCls;
  const Tag = multiline ? "textarea" : "input";
  return (
    <div className="space-y-1.5">
      <label className={labelCls}>{label}</label>
      <Tag className={cls} placeholder={placeholder} value={value.fr} onChange={(e) => onChange({ ...value, fr: (e.target as HTMLInputElement | HTMLTextAreaElement).value })} />
    </div>
  );
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1.5 text-sm text-ds-ink/60 hover:text-ds-ink border border-dashed border-ds-line rounded-none px-4 py-2.5 w-full justify-center hover:border-ds-muted/50 transition"
    >
      <Plus className="h-3.5 w-3.5" /> {label}
    </button>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-none text-ds-ink/30 hover:text-red-500 hover:bg-red-50 transition"
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );
}

/** Déplace l'élément `i` d'une position vers le haut (-1) ou le bas (+1). */
function moveIn<T>(arr: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (j < 0 || j >= arr.length) return arr;
  const next = [...arr];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Props ↑ ↓ d'une carte : undefined aux extrémités (bouton désactivé). */
function moveProps(i: number, len: number, move: (i: number, dir: -1 | 1) => void) {
  return {
    onMoveUp: i > 0 ? () => move(i, -1) : undefined,
    onMoveDown: i < len - 1 ? () => move(i, 1) : undefined,
  };
}

function MoveButtons({ onMoveUp, onMoveDown }: { onMoveUp?: () => void; onMoveDown?: () => void }) {
  const cls = "flex h-7 w-7 shrink-0 items-center justify-center rounded-none text-ds-ink/40 hover:text-ds-ink hover:bg-black/5 transition disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-ds-ink/40";
  return (
    <>
      <button type="button" onClick={onMoveUp} disabled={!onMoveUp} title="Monter" aria-label="Monter" className={cls}><ChevronUp className="h-4 w-4" /></button>
      <button type="button" onClick={onMoveDown} disabled={!onMoveDown} title="Descendre" aria-label="Descendre" className={cls}><ChevronDown className="h-4 w-4" /></button>
    </>
  );
}

function ItemCard({ children, onRemove, onMoveUp, onMoveDown }: { children: React.ReactNode; onRemove: () => void; onMoveUp?: () => void; onMoveDown?: () => void }) {
  return (
    <div className="rounded-none border border-ds-line bg-white p-4 space-y-3 relative">
      <div className="absolute top-3 right-3 flex items-center gap-0.5">
        {(onMoveUp || onMoveDown) && <MoveButtons onMoveUp={onMoveUp} onMoveDown={onMoveDown} />}
        <RemoveButton onClick={onRemove} />
      </div>
      {children}
    </div>
  );
}

function SectionSep() {
  return <div className="border-t border-ds-line my-6" />;
}

/* ─── ImageUpload ────────────────────────────────────────────────────────── */
const BIG_IMAGE_BYTES = 3 * 1024 * 1024;
function ImageUpload({ label, slug, field, value, fallbackSrc, onChange }: {
  label: string; slug: string; field: string; value?: string; fallbackSrc?: string; onChange: (url: string) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const inputRef = useState<HTMLInputElement | null>(null);

  const handleFile = async (file: File) => {
    if (!slug) return;
    setUploading(true);
    try {
      // Les grosses photos (téléphone, appareil photo) dépassent la limite d'envoi du serveur (environ 6 Mo) :
      // on les réduit d'abord. Les petits fichiers (logos PNG transparents) partent tels quels.
      let upload: File = file;
      if (file.size > BIG_IMAGE_BYTES) {
        try {
          upload = new File([await shrinkPhoto(file)], "photo.jpg", { type: "image/jpeg" });
        } catch {
          toast.error("Cette image n'a pas pu être lue (format non pris en charge ?). Essayez un JPEG ou un PNG.");
          return;
        }
      }
      const fd = new FormData();
      fd.append("file", upload);
      fd.append("slug", slug);
      fd.append("field", field);
      const res = await fetch("/api/upload-image", { method: "POST", credentials: "include", body: fd });
      if (!res.ok) {
        const code = (await res.json().catch(() => ({}))).error;
        toast.error(
          res.status === 401 ? "Session expirée : reconnectez-vous."
          : code === "invalid_file_type" ? "Format non pris en charge : choisissez un JPEG, PNG, WebP ou GIF."
          : res.status === 413 || code === "file_too_large" ? "Image trop lourde."
          : "Erreur lors de l'upload.",
        );
        return;
      }
      const body = await res.json();
      onChange(body.url);
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  return (
    <div className="space-y-1.5">
      <label className={labelCls}>{label}</label>
      <div
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        className="relative rounded-none border-2 border-dashed border-ds-line hover:border-ds-muted/50 transition overflow-hidden"
        style={{ minHeight: 100 }}
      >
        {value ? (
          <div>
            <img src={value} alt="" className="w-full h-32 object-cover rounded-t-xl" />
            <div className="flex items-center gap-2 px-3 py-2 border-t border-ds-line">
              <label className="cursor-pointer text-xs text-ds-ink/60 hover:text-ds-ink transition">
                Changer
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
              </label>
              <span className="text-ds-ink/20">·</span>
              <button type="button" onClick={() => onChange("")} className="text-xs text-red-400 hover:text-red-600 transition">Supprimer</button>
            </div>
          </div>
        ) : fallbackSrc ? (
          <div>
            <img src={fallbackSrc} alt="" className="w-full h-32 object-cover rounded-t-xl" />
            <div className="flex items-center gap-2 px-3 py-2 border-t border-ds-line">
              <span className="text-xs text-ds-ink/50">Photo par défaut (affichée actuellement)</span>
              <span className="text-ds-ink/20">·</span>
              <label className="cursor-pointer text-xs text-ds-ink/60 hover:text-ds-ink transition">
                {uploading ? "Upload en cours…" : "Remplacer"}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
              </label>
            </div>
          </div>
        ) : (
          <label className="flex flex-col items-center justify-center gap-2 py-7 cursor-pointer">
            {uploading
              ? <span className="inline-block h-5 w-5 rounded-full border-2 border-ds-ink/20 border-t-ds-ink animate-spin" />
              : <span className="text-2xl">↑</span>}
            <span className="text-sm text-ds-ink/50">{uploading ? "Upload en cours…" : "Glisser-déposer ou cliquer"}</span>
            <span className="text-xs text-ds-ink/30">JPG, PNG, WebP — 10 Mo max</span>
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
          </label>
        )}
      </div>
    </div>
  );
}

/* ─── Tab: Infos de base ─────────────────────────────────────────────────── */
function TabInfos({ data, onChange, originalId }: { data: BuildingData; onChange: (d: BuildingData) => void; originalId?: string }) {
  const set = (key: keyof BuildingData, val: unknown) => onChange({ ...data, [key]: val });
  const notes = data.notes ?? [];
  const setNote = (i: number, n: NoteBlock) => { const next = [...notes]; next[i] = n; set("notes", next); };
  return (
    <div className="space-y-4">
      {/* Identité */}
      <div className="bg-white rounded-none border border-ds-line p-5 space-y-4">
        <p className={sectionTitle}>Identité</p>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Nom public">
            <input className={inputCls} value={data.name} onChange={(e) => set("name", e.target.value)} placeholder="Haussmann Mogador" />
          </Field>
          <Field label="Slug (identifiant URL)">
            <input
              className={inputCls}
              value={data.id}
              onChange={(e) => set("id", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
              placeholder="haussmann-halevy-1"
            />
            {originalId && data.id && data.id !== originalId && (
              <p className="mt-1.5 text-xs text-amber-700">
                Le lien <span className="font-mono">/{originalId}</span> cessera de fonctionner (QR codes et liens magiques déjà envoyés compris). Nouveau lien : <span className="font-mono">/{data.id}</span>
              </p>
            )}
          </Field>
        </div>
        <Field label="Adresse complète">
          <input className={inputCls} value={data.address} onChange={(e) => set("address", e.target.value)} placeholder="43 boulevard Haussmann, 75009 Paris, France" />
        </Field>
      </div>

      {/* WiFi principal */}
      <div className="bg-white rounded-none border border-ds-line p-5 space-y-4">
        <p className={sectionTitle}>WiFi principal</p>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Réseau">
            <input className={inputCls} value={data.wifi.network} onChange={(e) => set("wifi", { ...data.wifi, network: e.target.value })} placeholder="JORO-LIVING" />
          </Field>
          <Field label="Mot de passe">
            <input className={inputCls} value={data.wifi.password} onChange={(e) => set("wifi", { ...data.wifi, password: e.target.value })} placeholder="bienvenue2024" />
          </Field>
        </div>
      </div>

      {/* Encarts libres */}
      <div className="bg-white rounded-none border border-ds-line p-5 space-y-3">
        <p className={sectionTitle}>Encarts d'information <span className="font-normal text-ds-ink/40">(optionnel)</span></p>
        <p className="text-sm text-ds-ink/50">Blocs de texte libres (icône, titre, texte) affichés sur la page Infos pratiques, avant la FAQ.</p>
        {notes.map((note, i) => (
          <ItemCard key={i} onRemove={() => set("notes", notes.filter((_, j) => j !== i))} {...moveProps(i, notes.length, (j, dir) => set("notes", moveIn(notes, j, dir)))}>
            <Field label="Icône"><IconSelect value={note.icon} onChange={(icon) => setNote(i, { ...note, icon })} /></Field>
            <BilingualInput label="Titre" value={note.title} onChange={(v) => setNote(i, { ...note, title: v })} />
            <BilingualInput label="Texte" value={note.detail ?? { fr: "", en: "" }} onChange={(v) => setNote(i, { ...note, detail: v })} multiline />
          </ItemCard>
        ))}
        <AddButton label="Ajouter un encart" onClick={() => set("notes", [...notes, { title: { fr: "", en: "" }, detail: { fr: "", en: "" } }])} />
      </div>

      {/* Apparence */}
      <div className="bg-white rounded-none border border-ds-line p-5 space-y-4">
        <p className={sectionTitle}>Apparence <span className="font-normal text-ds-ink/40">(optionnel)</span></p>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Couleur principale">
            <div className="flex gap-2">
              <input type="color" value={data.colors?.primary ?? "#1c2626"} onChange={(e) => set("colors", { ...data.colors, primary: e.target.value })} className="h-10 w-10 rounded-none border border-ds-line cursor-pointer" />
              <input className={inputCls} value={data.colors?.primary ?? ""} onChange={(e) => set("colors", { ...data.colors, primary: e.target.value })} placeholder="#1c2626" />
            </div>
          </Field>
          <Field label="Couleur secondaire">
            <div className="flex gap-2">
              <input type="color" value={data.colors?.secondary ?? "#ffffff"} onChange={(e) => set("colors", { ...data.colors, secondary: e.target.value })} className="h-10 w-10 rounded-none border border-ds-line cursor-pointer" />
              <input className={inputCls} value={data.colors?.secondary ?? ""} onChange={(e) => set("colors", { ...data.colors, secondary: e.target.value })} placeholder="#ffffff" />
            </div>
          </Field>
        </div>
        <div className="max-w-md">
          <ImageUpload
            label="Photo de fond"
            slug={data.id}
            field="background"
            value={data.backgroundUrl}
            fallbackSrc={DEFAULT_BACKGROUND_URL}
            onChange={(url) => set("backgroundUrl", url || undefined)}
          />
        </div>
      </div>
    </div>
  );
}

/* ─── Tab: Accès ─────────────────────────────────────────────────────────── */
/** Site Meeting : blocs affichés sous l'accès dans « Informations pratiques ».
 *  Ce sont des sections du guide (même stockage qu'avant) : « steps » = sortie / fermeture, « rules » = règlement intérieur. */
function InfoSectionEditor({ data, onChange, kind, heading, defaultTitle, itemLabel, emptyLabel }: {
  data: BuildingData; onChange: (d: BuildingData) => void; kind: "rules" | "steps";
  heading: string; defaultTitle: string; itemLabel: string; emptyLabel: string;
}) {
  const sections = data.facilities?.sections ?? [];
  const idx = sections.flatMap((sec, i) => (sec.kind === kind ? [i] : []));
  const updateSections = (next: FacilitySection[]) => onChange({ ...data, facilities: { sections: next } });
  const updateSection = (i: number, sec: FacilitySection) => { const next = [...sections]; next[i] = sec; updateSections(next); };
  const addSection = () =>
    updateSections([...sections, { id: `${kind}-${Date.now()}`, title: { fr: defaultTitle, en: "" }, kind, icon: kind === "rules" ? "bouclier" : "porte", items: [] }]);

  return (
    <div className="space-y-3 pt-4">
      {idx.length === 0 && (
        <>
          <p className="text-sm text-ds-ink/50">{emptyLabel}</p>
          <AddButton label={`Ajouter ${heading}`} onClick={addSection} />
        </>
      )}
      {idx.map((si) => {
        const section = sections[si];
        const updateItem = (ii: number, item: FacilityItem) => { const items = [...section.items]; items[ii] = item; updateSection(si, { ...section, items }); };
        return (
          <div key={section.id} className={`${card} p-4 space-y-3`}>
            <BilingualInput label={`Titre : ${heading}`} value={section.title} onChange={(v) => updateSection(si, { ...section, title: v })} />
            <p className="text-xs font-medium text-ds-ink/50 uppercase tracking-wide pt-2">{kind === "steps" ? "Étapes" : "Règles"}</p>
            {section.items.map((item, ii) => (
              <ItemCard
                key={ii}
                onRemove={() => updateSection(si, { ...section, items: section.items.filter((_, j) => j !== ii) })}
                {...moveProps(ii, section.items.length, (i, d) => updateSection(si, { ...section, items: moveIn(section.items, i, d) }))}
              >
                {kind === "steps" && <div className="text-xs font-semibold text-ds-ink/40 uppercase tracking-widest mb-2">Étape {ii + 1}</div>}
                <BilingualInput label={itemLabel} value={item.name} onChange={(v) => updateItem(ii, { ...item, name: v })} />
                <BilingualInput label="Précision (optionnel)" value={item.detail ?? { fr: "", en: "" }} onChange={(v) => updateItem(ii, { ...item, detail: v.fr || v.en ? v : undefined })} multiline />
              </ItemCard>
            ))}
            <AddButton label={kind === "steps" ? "Ajouter une étape" : "Ajouter une règle"} onClick={() => updateSection(si, { ...section, items: [...section.items, { name: { fr: "", en: "" } }] })} />
          </div>
        );
      })}
    </div>
  );
}

function TabAcces({ data, onChange }: { data: BuildingData; onChange: (d: BuildingData) => void }) {
  const steps = data.access;
  const update = (i: number, step: AccessStep) => {
    const next = [...steps]; next[i] = step; onChange({ ...data, access: next });
  };
  const add = () => onChange({ ...data, access: [...steps, { name: { fr: "", en: "" } }] });
  const remove = (i: number) => onChange({ ...data, access: steps.filter((_, j) => j !== i) });
  const move = (i: number, dir: -1 | 1) => onChange({ ...data, access: moveIn(steps, i, dir) });

  return (
    <div className={IS_MEETING ? `${card} p-4 space-y-3` : "space-y-3"}>
      {IS_MEETING ? (
        <>
          <BilingualInput
            label="Titre : l'accès / ouverture de l'espace"
            value={data.accessTitle ?? { fr: "Accès / ouverture de l'espace", en: "" }}
            onChange={(v) => onChange({ ...data, accessTitle: v })}
          />
          <p className="text-xs font-medium text-ds-ink/50 uppercase tracking-wide pt-2">Étapes</p>
        </>
      ) : (
        <p className="text-sm text-ds-ink/50 mb-4">Étapes pour accéder à l'appartement (codes, ascenseur, porte…)</p>
      )}
      {steps.map((step, i) => (
        <ItemCard key={i} onRemove={() => remove(i)} {...moveProps(i, steps.length, move)}>
          <div className="text-xs font-semibold text-ds-ink/40 uppercase tracking-widest mb-2">Étape {i + 1}</div>
          <BilingualInput label="Titre de l'étape" value={step.name} onChange={(v) => update(i, { ...step, name: v })} />
          <BilingualInput label="Description" value={step.detail ?? { fr: "", en: "" }} onChange={(v) => update(i, { ...step, detail: v.fr || v.en ? v : undefined })} />
          <Field label="Code (optionnel)">
            <input className={inputCls} value={step.code ?? ""} onChange={(e) => update(i, { ...step, code: e.target.value || undefined })} placeholder="A3187" />
          </Field>
          {step.code && step.detail?.fr && (
            <label className="flex items-center gap-2 text-sm text-ds-ink/70 cursor-pointer">
              <input type="checkbox" checked={!!step.codeFirst} onChange={(e) => update(i, { ...step, codeFirst: e.target.checked || undefined })} />
              Afficher le code avant la description (ex. « A4326 puis OK sur l'interphone »)
            </label>
          )}
        </ItemCard>
      ))}
      <AddButton label="Ajouter une étape" onClick={add} />
    </div>
  );
}

/* ─── Tab: Check-in / Check-out ─────────────────────────────────────────── */
/** Site Meeting : liste de l'état des lieux, un point par ligne (la même à l'entrée et à la sortie). */
function TabInventaire({ data, onChange }: { data: BuildingData; onChange: (d: BuildingData) => void }) {
  const [text, setText] = useState((data.inventory?.items ?? []).join("\n"));
  const set = (value: string) => {
    setText(value);
    onChange({ ...data, inventory: { items: value.split("\n").map((l) => l.trim()).filter(Boolean) } });
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-ds-ink/50">
        Écrivez un point à vérifier par ligne : la même liste sert à l'état des lieux d'entrée (à l'arrivée) et à celui de sortie (au départ). Le client peut aussi ajouter des photos et un commentaire.
        Les états des lieux envoyés se consultent depuis l'accueil de l'admin, bouton « États des lieux ».
      </p>
      <Field label="Points à vérifier (un par ligne)">
        <textarea
          className={`${inputCls} min-h-[260px] resize-y font-mono`}
          value={text}
          onChange={(e) => set(e.target.value)}
          placeholder={"Clé et badges d'entrée\n9 badges\n2 micros\nMénage de l'espace fait"}
        />
      </Field>
      <p className="text-xs text-ds-ink/40">Modifier la liste ne change pas les états des lieux déjà envoyés : chacun garde la liste qui était en place.</p>
    </div>
  );
}

function TabCheckin({ data, onChange }: { data: BuildingData; onChange: (d: BuildingData) => void }) {
  const stays = data.stay;
  const update = (i: number, block: StayBlock) => {
    const next = [...stays]; next[i] = block; onChange({ ...data, stay: next });
  };
  const add = () => onChange({ ...data, stay: [...stays, { kind: "information", name: { fr: "", en: "" }, detail: { fr: "", en: "" } }] });
  const remove = (i: number) => onChange({ ...data, stay: stays.filter((_, j) => j !== i) });
  const move = (i: number, dir: -1 | 1) => onChange({ ...data, stay: moveIn(stays, i, dir) });

  // Bandeau des horaires : champs préremplis avec les valeurs par défaut, enregistrés seulement s'ils en diffèrent.
  const sch = data.schedule ?? {};
  const setSch = (patch: NonNullable<BuildingData["schedule"]>) => onChange({ ...data, schedule: { ...sch, ...patch } });
  const arrivalLabel = sch.arrivalLabel ?? { fr: fr.checkout.arrivalLabel, en: "" };
  const departureLabel = sch.departureLabel ?? { fr: fr.checkout.departureLabel, en: "" };
  const arrivalTime = sch.arrivalTime ?? DEFAULT_ARRIVAL_TIME;
  const departureTime = sch.departureTime ?? DEFAULT_DEPARTURE_TIME;

  const KIND_LABELS: Record<StayBlock["kind"], string> = {
    arrivee: `${arrivalLabel.fr || fr.checkout.arrivalLabel} (${arrivalTime || DEFAULT_ARRIVAL_TIME})`,
    depart: `${departureLabel.fr || fr.checkout.departureLabel} (${departureTime || DEFAULT_DEPARTURE_TIME})`,
    information: "Information",
  };

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-none border border-ds-line p-5 space-y-4">
        <p className={sectionTitle}>Bandeau des horaires</p>
        <div className="grid grid-cols-2 gap-4">
          <BilingualInput label="Libellé d'arrivée" value={arrivalLabel} onChange={(v) => setSch({ arrivalLabel: v.fr === fr.checkout.arrivalLabel ? undefined : v })} />
          <Field label="Heure d'arrivée">
            <input className={inputCls} value={arrivalTime} onChange={(e) => setSch({ arrivalTime: e.target.value })} placeholder={DEFAULT_ARRIVAL_TIME} />
          </Field>
          <BilingualInput label="Libellé de départ" value={departureLabel} onChange={(v) => setSch({ departureLabel: v.fr === fr.checkout.departureLabel ? undefined : v })} />
          <Field label="Heure de départ">
            <input className={inputCls} value={departureTime} onChange={(e) => setSch({ departureTime: e.target.value })} placeholder={DEFAULT_DEPARTURE_TIME} />
          </Field>
        </div>
        <p className="text-sm text-ds-ink/50">Un champ laissé vide reprend la valeur par défaut. Le raccourci en bas de la page reprend le nom des services cochés dans l'onglet Services.</p>
      </div>
      <p className="text-sm text-ds-ink/50 mb-4">Les lignes commençant par « - » s'affichent en puces dans l'app ; les autres sauts de ligne sont conservés.</p>
      {stays.map((block, i) => (
        <ItemCard key={i} onRemove={() => remove(i)} {...moveProps(i, stays.length, move)}>
          <Field label="Type de bloc">
            <select
              className={inputCls}
              value={block.kind}
              onChange={(e) => update(i, { ...block, kind: e.target.value as StayBlock["kind"] })}
            >
              {(Object.entries(KIND_LABELS) as [StayBlock["kind"], string][]).map(([k, l]) => (
                <option key={k} value={k}>{l}</option>
              ))}
            </select>
          </Field>
          <BilingualInput label="Titre" value={block.name} onChange={(v) => update(i, { ...block, name: v })} />
          <BilingualInput label="Contenu" value={block.detail ?? { fr: "", en: "" }} onChange={(v) => update(i, { ...block, detail: v.fr || v.en ? v : undefined })} multiline />
        </ItemCard>
      ))}
      <AddButton label="Ajouter un bloc" onClick={add} />
    </div>
  );
}

/* ─── Tab: Infos complémentaires (FAQ) ───────────────────────────────────── */
function TabFaq({ data, onChange }: { data: BuildingData; onChange: (d: BuildingData) => void }) {
  const items = data.extraInfo;
  const update = (i: number, item: FaqItem) => {
    const next = [...items]; next[i] = item; onChange({ ...data, extraInfo: next });
  };
  const add = () => onChange({ ...data, extraInfo: [...items, { name: { fr: "", en: "" }, detail: { fr: "", en: "" } }] });
  const remove = (i: number) => onChange({ ...data, extraInfo: items.filter((_, j) => j !== i) });
  const move = (i: number, dir: -1 | 1) => onChange({ ...data, extraInfo: moveIn(items, i, dir) });

  return (
    <div className="space-y-3">
      <p className="text-sm text-ds-ink/50 mb-4">Questions / réponses affichées en accordéon sur la page d'accès.</p>
      {items.map((item, i) => (
        <ItemCard key={i} onRemove={() => remove(i)} {...moveProps(i, items.length, move)}>
          <BilingualInput label="Question" value={item.name} onChange={(v) => update(i, { ...item, name: v })} />
          <BilingualInput label="Réponse" value={item.detail ?? { fr: "", en: "" }} onChange={(v) => update(i, { ...item, detail: v.fr || v.en ? v : undefined })} multiline />
          <PhotoUpload slug={data.id} value={item.photo} onChange={(photo) => update(i, { ...item, photo })} />
        </ItemCard>
      ))}
      <AddButton label="Ajouter une question" onClick={add} />
    </div>
  );
}

/** Sélecteur d'icône (liste fermée : par défaut les icônes de la page Services). */
function IconSelect({ value, onChange, options = SERVICE_ICON_OPTIONS }: { value?: string; onChange: (v?: string) => void; options?: typeof SERVICE_ICON_OPTIONS }) {
  const known = options.some((o) => o.value === value);
  return (
    <Select value={value || "none"} onValueChange={(v) => onChange(v === "none" ? undefined : v)}>
      <SelectTrigger className="h-auto rounded-none border-ds-line bg-ds-seg px-3.5 py-2.5 text-sm text-ds-ink">
        <SelectValue placeholder="Aucune icône" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">Aucune icône (par défaut)</SelectItem>
        {options.map(({ value: v, label, Icon }) => (
          <SelectItem key={v} value={v}>
            <span className="flex items-center gap-2"><Icon className="h-4 w-4" /> {label}</span>
          </SelectItem>
        ))}
        {value && !known && <SelectItem value={value}>{value} (personnalisée)</SelectItem>}
      </SelectContent>
    </Select>
  );
}

/* ─── Tab: Services ──────────────────────────────────────────────────────── */
function ServiceList({
  label, items, onChange, withStayLink = false,
}: {
  label: string; items: ServiceItem[]; onChange: (items: ServiceItem[]) => void; withStayLink?: boolean;
}) {
  const update = (i: number, item: ServiceItem) => { const next = [...items]; next[i] = item; onChange(next); };
  const add = () => onChange([...items, { name: { fr: "", en: "" } }]);
  const remove = (i: number) => onChange(items.filter((_, j) => j !== i));
  const move = (i: number, dir: -1 | 1) => onChange(moveIn(items, i, dir));

  return (
    <div className="space-y-3">
      <p className={sectionTitle}>{label}</p>
      {items.map((svc, i) => (
        <ItemCard key={i} onRemove={() => remove(i)} {...moveProps(i, items.length, move)}>
          <BilingualInput label="Nom du service" value={svc.name} onChange={(v) => update(i, { ...svc, name: v })} />
          <BilingualInput
            label="Sous-texte (optionnel)"
            multiline
            value={svc.description ?? { fr: "", en: "" }}
            onChange={(v) => update(i, { ...svc, description: v.fr || v.en ? v : undefined })}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Icône">
              <IconSelect value={svc.icon} onChange={(icon) => update(i, { ...svc, icon })} />
            </Field>
            {/* L'email ne sert qu'aux services « En plus » : c'est le second bouton de leur fenêtre de contact. */}
            {withStayLink && (
              <Field label="Email de contact (optionnel)">
                <input className={inputCls} type="email" value={svc.email ?? ""} onChange={(e) => update(i, { ...svc, email: e.target.value || undefined })} placeholder="reservation@joro-space.fr" />
                <p className="mt-1.5 text-xs text-ds-ink/40">Quand le voyageur clique sur ce service, il voit un bouton WhatsApp. Si vous renseignez un email, un second bouton « email » s'ajoute en dessous.</p>
              </Field>
            )}
          </div>
          {withStayLink && (
            <label className="flex items-center gap-2 text-sm text-ds-ink/70 cursor-pointer">
              <input type="checkbox" checked={!!svc.stayLink} onChange={(e) => update(i, { ...svc, stayLink: e.target.checked })} />
              Rappeler ce service en bas de la page Check-in/out
            </label>
          )}
        </ItemCard>
      ))}
      <AddButton label={`Ajouter — ${label}`} onClick={add} />
    </div>
  );
}

function TabServices({ data, onChange }: { data: BuildingData; onChange: (d: BuildingData) => void }) {
  const contacts = emergencyContacts(data);
  const chosen = servicesContact(data);
  return (
    <div className="space-y-6">
      <ServiceList
        label="Services inclus"
        items={data.services.included}
        onChange={(included) => onChange({ ...data, services: { ...data.services, included } })}
      />
      <SectionSep />
      <div className="space-y-3">
        <p className={sectionTitle}>Contact WhatsApp des services « En plus »</p>
        <div className="rounded-none border border-ds-line bg-white p-4 flex flex-wrap items-center justify-between gap-3">
          <p className="min-w-0 flex-1 basis-64 text-sm text-ds-ink/50">
            Personne contactée par le bouton WhatsApp des services « En plus », à choisir parmi les contacts de l'onglet Urgences.
          </p>
            <Select value={chosen.phone} onValueChange={(phone) => {
              const c = contacts.find((x) => x.phone === phone);
              // Le premier contact est le choix par défaut : rien à enregistrer dans ce cas.
              onChange({ ...data, servicesContact: c && c !== contacts[0] ? { name: c.name, phone: c.phone } : undefined });
            }}>
              <SelectTrigger className="h-auto w-[320px] max-w-full rounded-none border-ds-line bg-ds-seg px-3.5 py-2.5 text-sm text-ds-ink">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {contacts.map((c, i) => (
                  <SelectItem key={c.phone} value={c.phone}>
                    {c.name}{c.role ? ` — ${c.role}` : ""}{i === 0 ? " (par défaut)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
        </div>
      </div>
      <SectionSep />
      <ServiceList
        label="Services sur devis (En plus)"
        withStayLink
        items={data.services.quote}
        onChange={(quote) => onChange({ ...data, services: { ...data.services, quote } })}
      />
    </div>
  );
}

/* ─── Tab: Explorer (Adresses) ───────────────────────────────────────────── */
const EXPLORER_CATEGORIES: { key: keyof BuildingData["addresses"]; label: string }[] = [
  { key: "restaurants", label: "Restaurants" },
  { key: "shopping", label: "Shopping" },
  { key: "culture", label: "Culture" },
  { key: "enfants", label: "Enfants" },
  { key: "wellness", label: "Bien-être" },
  { key: "pratique", label: "Pratique" },
];

function PlaceList({
  items, onChange, showType = false,
}: {
  items: PlaceItem[]; onChange: (items: PlaceItem[]) => void; showType?: boolean;
}) {
  const update = (i: number, item: PlaceItem) => { const next = [...items]; next[i] = item; onChange(next); };
  const add = () => onChange([...items, { name: "", description: { fr: "", en: "" } }]);
  const remove = (i: number) => onChange(items.filter((_, j) => j !== i));

  return (
    <div className="space-y-3">
      <p className="text-sm text-ds-ink/50">Dans l'app, les lieux sont triés automatiquement du plus proche au plus éloigné (d'après la distance saisie) ; « Jöro Kaffé » reste toujours en tête.</p>
      {items.map((place, i) => (
        <ItemCard key={i} onRemove={() => remove(i)}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nom">
              <input className={inputCls} value={place.name} onChange={(e) => update(i, { ...place, name: e.target.value })} />
            </Field>
            <Field label="Distance">
              <input className={inputCls} value={place.distance ?? ""} onChange={(e) => update(i, { ...place, distance: e.target.value || undefined })} placeholder="5 min" />
            </Field>
          </div>
          <Field label="Adresse">
            <input className={inputCls} value={place.address ?? ""} onChange={(e) => update(i, { ...place, address: e.target.value || undefined })} placeholder="31 Rue Saint-Lazare, 75009 Paris" />
          </Field>
          <BilingualInput label="Description / sous-titre" value={place.description ?? { fr: "", en: "" }} onChange={(v) => update(i, { ...place, description: v.fr || v.en ? v : undefined })} />
          {showType && (
            <Field label="Type (filtre cuisine)">
              <input className={inputCls} value={place.type ?? ""} onChange={(e) => update(i, { ...place, type: e.target.value || undefined })} placeholder="Française, Italienne, Café…" />
            </Field>
          )}
        </ItemCard>
      ))}
      <AddButton label="Ajouter un lieu" onClick={add} />
    </div>
  );
}

function TabExplorer({ data, onChange }: { data: BuildingData; onChange: (d: BuildingData) => void }) {
  const [cat, setCat] = useState<keyof BuildingData["addresses"]>("restaurants");

  return (
    <div className="space-y-4">
      {/* Category tabs */}
      <div className="flex gap-1 flex-wrap">
        {EXPLORER_CATEGORIES.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setCat(key)}
            className={`px-3.5 py-1.5 rounded-full text-sm transition ${cat === key ? "bg-ds-ink text-white" : "bg-black/8 text-ds-ink/70 hover:bg-black/12"}`}
          >
            {label}
            <span className="ml-1.5 text-xs opacity-60">{data.addresses[key].length}</span>
          </button>
        ))}
      </div>

      <PlaceList
        items={data.addresses[cat]}
        onChange={(items) => onChange({ ...data, addresses: { ...data.addresses, [cat]: items } })}
        showType={cat === "restaurants"}
      />
    </div>
  );
}

/* ─── Tab: Textes (titres et sous-titres) ────────────────────────────────── */
const fr = translations.fr;
const TEXT_PAGES: { key: string; label: string; title: string; subtitle: string }[] = [
  { key: "onboarding", label: "Première connexion (écran de bienvenue)", title: fr.onboarding.title, subtitle: fr.onboarding.subtitle },
  { key: "welcome", label: "Page d'accueil", title: fr.welcome.title, subtitle: defaultWelcomeSubtitle(BRAND) },
  { key: "checkin", label: fr.checkin.title, title: fr.checkin.title, subtitle: fr.checkin.subtitle },
  { key: "facilities", label: fr.facilities.title, title: fr.facilities.title, subtitle: fr.facilities.subtitle },
  { key: "checkout", label: "Check-in/out", title: fr.checkout.title, subtitle: fr.checkout.subtitle },
  { key: "inventory", label: fr.inventory.title, title: fr.inventory.title, subtitle: fr.inventory.subtitle },
  { key: "services", label: "Services", title: fr.services.title, subtitle: fr.services.subtitle },
  { key: "explore", label: fr.explore.title, title: fr.explore.title, subtitle: fr.explore.subtitle },
  { key: "info", label: fr.info.securityTitle, title: fr.info.securityTitle, subtitle: fr.info.subtitle },
];

function TabTextes({ data, onChange }: { data: BuildingData; onChange: (d: BuildingData) => void }) {
  const texts = data.texts ?? {};
  const setPage = (key: string, patch: { title?: Bilingual; subtitle?: Bilingual; hideSubtitle?: boolean; notice?: Bilingual }) => {
    // Le titre remplace l'ancien libellé de bouton séparé (texts.menu), qui n'est plus saisi.
    const menu = { ...texts.menu };
    if ("title" in patch) delete menu[key];
    onChange({
      ...data,
      texts: { ...texts, menu, pages: { ...texts.pages, [key]: { ...texts.pages?.[key], ...patch } } },
    });
  };
  // Les cartes suivent l'ordre des boutons de la page d'accueil ; l'écran de première connexion (Living seulement) et la page d'accueil restent en tête.
  const order = orderedMenuKeys(texts.menuOrder);
  const pages = [
    ...(IS_MEETING ? [] : [TEXT_PAGES.find((p) => p.key === "onboarding")!]),
    TEXT_PAGES.find((p) => p.key === "welcome")!,
    ...order.map((k) => TEXT_PAGES.find((p) => p.key === k)!),
  ];
  const moveMenu = (i: number, dir: -1 | 1) =>
    onChange({ ...data, texts: { ...texts, menuOrder: moveIn(order, i, dir) } });
  // Les champs sont préremplis avec le texte par défaut. Un texte identique au défaut n'est pas
  // enregistré comme personnalisation (la traduction anglaise d'origine est alors conservée).
  const shown = (custom: Bilingual | undefined, fallback: string): Bilingual => custom ?? { fr: fallback, en: "" };
  const stored = (v: Bilingual, fallback: string) => (v.fr === fallback ? undefined : v);
  /** Titre personnalisé : celui de la page, sinon l'ancien libellé de bouton. */
  const titleOf = (key: string) => texts.pages?.[key]?.title ?? (texts.menu?.[key]?.fr ? texts.menu[key] : undefined);

  return (
    <div className="space-y-3">
      <p className="text-sm text-ds-ink/50 mb-4">
        Le titre d'une page sert aussi de libellé à son bouton sur la page d'accueil. Les flèches ↑ ↓ changent l'ordre des boutons de la page d'accueil. Les champs sont préremplis avec le texte actuel : modifiez-le directement. Un champ laissé vide reprend le texte par défaut ; cochez « Pas de sous-titre » pour ne rien afficher. La corbeille rétablit les textes par défaut de la page. Saisissez en français : l'anglais est traduit à l'enregistrement.
      </p>
      {pages.map((p) => {
        const page = texts.pages?.[p.key];
        const hidden = !!page?.hideSubtitle;
        const pos = order.indexOf(p.key as (typeof order)[number]);
        return (
          <ItemCard key={p.key} onRemove={() => setPage(p.key, { title: undefined, subtitle: undefined, hideSubtitle: false, notice: undefined })} {...(pos >= 0 ? moveProps(pos, order.length, moveMenu) : {})}>
            <div className="text-xs font-semibold text-ds-ink/40 uppercase tracking-widest mb-2">{p.label}</div>
            <BilingualInput label="Titre" placeholder={p.title} value={shown(titleOf(p.key), p.title)} onChange={(v) => setPage(p.key, { title: stored(v, p.title) })} />
            {!hidden && (
              <BilingualInput label="Sous-titre" placeholder={p.subtitle} value={shown(page?.subtitle, p.subtitle)} onChange={(v) => setPage(p.key, { subtitle: stored(v, p.subtitle) })} multiline />
            )}
            <label className="flex items-center gap-2 text-sm text-ds-ink/70 cursor-pointer">
              <input type="checkbox" checked={hidden} onChange={(e) => setPage(p.key, { hideSubtitle: e.target.checked })} />
              Pas de sous-titre
            </label>
            {p.key === "onboarding" && (
              <BilingualInput
                label="Mention sur l'usage de l'email (affichée sous le champ)"
                value={shown(page?.notice, fr.onboarding.emailNotice)}
                onChange={(v) => setPage(p.key, { notice: stored(v, fr.onboarding.emailNotice) })}
                multiline
              />
            )}
          </ItemCard>
        );
      })}
    </div>
  );
}

/* ─── Tab: Urgences (information + contacts) ─────────────────────────────── */
function TabUrgences({ data, onChange }: { data: BuildingData; onChange: (d: BuildingData) => void }) {
  // Tant que rien n'est personnalisé, le formulaire montre le contenu par défaut de la page.
  const em = data.emergency ?? {};
  const info = em.info ?? { fr: IS_MEETING ? "" : DEFAULT_EMERGENCY_INFO.fr, en: "" };
  const contacts = em.contacts ?? DEFAULT_EMERGENCY_CONTACTS;
  const email = em.email ?? DEFAULT_EMERGENCY_EMAIL;
  const providers = em.providers ?? {};
  const set = (patch: Partial<NonNullable<BuildingData["emergency"]>>) =>
    onChange({ ...data, emergency: { info, contacts, email, providers: em.providers, ...patch } });
  const update = (i: number, c: EmergencyContact) => { const next = [...contacts]; next[i] = c; set({ contacts: next }); };

  return (
    <div className="space-y-6">
      <p className="text-sm text-ds-ink/50">
        Les numéros d'urgence (112, 17, 15, 18) sont fixes. Le bloc Information et les contacts ci-dessous sont propres à ce logement.
      </p>

      <div className="rounded-none border border-ds-line bg-white p-4">
        <BilingualInput label={IS_MEETING ? "Bloc Information (laisser vide pour ne pas l'afficher)" : "Bloc Information"} value={info} onChange={(v) => set({ info: v })} multiline />
      </div>

      <div className="space-y-3">
        <p className={sectionTitle}>Contacts</p>
        <p className="text-sm text-ds-ink/50">{IS_MEETING ? "Les deux premiers contacts sont affichés ; les suivants (prestataires) sont repliés sous « Prestataires »." : "Le premier contact est mis en avant ; les suivants sont repliés sous « Autre contact en cas d'urgence »."} Téléphone au format international (+33…), utilisé pour l'appel et WhatsApp.</p>
        {contacts.map((c, i) => (
          <ItemCard key={i} onRemove={() => set({ contacts: contacts.filter((_, j) => j !== i) })} {...moveProps(i, contacts.length, (j, dir) => set({ contacts: moveIn(contacts, j, dir) }))}>
            <Field label="Nom"><input className={inputCls} value={c.name} onChange={(e) => update(i, { ...c, name: e.target.value })} /></Field>
            <Field label="Rôle"><input className={inputCls} value={c.role ?? ""} onChange={(e) => update(i, { ...c, role: e.target.value })} /></Field>
            <Field label="Téléphone"><input className={inputCls} placeholder="+33612345678" value={c.phone} onChange={(e) => update(i, { ...c, phone: e.target.value })} /></Field>
          </ItemCard>
        ))}
        <AddButton label="Ajouter un contact" onClick={() => set({ contacts: [...contacts, { name: "", role: "", phone: "" }] })} />
      </div>

      {IS_MEETING && (
        <div className="rounded-none border border-ds-line bg-white p-4">
          <BilingualInput label="Bloc Prestataires (laisser vide pour ne pas l'afficher)" value={providers.detail ?? { fr: "", en: "" }} onChange={(v) => set({ providers: { detail: v } })} multiline />
        </div>
      )}

      {!IS_MEETING && <div className="rounded-none border border-ds-line bg-white p-4">
        <Field label="Email de contact (laisser vide pour ne pas l'afficher)">
          <input className={inputCls} type="email" value={email} onChange={(e) => set({ email: e.target.value })} />
        </Field>
      </div>}
    </div>
  );
}

/* ─── PhotoUpload ────────────────────────────────────────────────────────── */
const PHOTO_MAX_SIDE = 1600;

/** Réduit la photo (côté max 1600 px, JPEG) : un téléphone en fournit de 5 à 10 Mo, trop lourdes pour le livret. */
async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#fff"; // les PNG transparents deviennent blancs plutôt que noirs
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("canvas");
  return blob;
}

/** Une photo (facultative) en réponse d'une question ou d'un élément du guide, avec une légende bilingue. */
function PhotoUpload({ slug, value, onChange }: { slug: string; value?: Photo; onChange: (photo?: Photo) => void }) {
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File) => {
    if (!slug) return toast.error("Renseignez d'abord le slug du logement (onglet Infos de base).");
    if (!file.type.startsWith("image/")) return toast.error("Format non pris en charge : choisissez une image.");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", new File([await shrinkPhoto(file)], "photo.jpg", { type: "image/jpeg" }));
      form.append("slug", slug);
      // Identifiant unique par envoi : une photo remplacée change d'adresse, donc le cache des téléphones ne la garde pas.
      form.append("field", `photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
      const res = await fetch("/api/upload-image", { method: "POST", credentials: "include", body: form });
      if (!res.ok) throw new Error("upload_failed");
      onChange({ ...value, url: (await res.json()).url });
      toast.success("Photo envoyée. Pensez à enregistrer.");
    } catch {
      toast.error("L'envoi de la photo a échoué.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <label className={labelCls}>Photo (optionnel)</label>
      {value?.url && <img src={value.url} alt="" className="w-full max-w-xs rounded-none object-cover" />}
      <div className="flex items-center gap-3">
        <label className="cursor-pointer rounded-none border border-ds-line bg-ds-seg px-3.5 py-2 text-sm text-ds-ink hover:bg-black/5 transition">
          {uploading ? "Envoi…" : value?.url ? "Remplacer la photo" : "Choisir une photo"}
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploading}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) handleFile(f); }}
          />
        </label>
        {value?.url && !uploading && (
          <button type="button" onClick={() => onChange(undefined)} className="text-sm text-ds-ink/50 hover:text-red-500 transition">Retirer</button>
        )}
      </div>
      {value?.url && (
        <BilingualInput
          label="Légende sous la photo (optionnel)"
          value={value.caption ?? { fr: "", en: "" }}
          onChange={(v) => onChange({ ...value, caption: v.fr || v.en ? v : undefined })}
        />
      )}
      <p className="text-xs text-ds-ink/40">Une seule photo, réduite automatiquement avant l'envoi. Elle s'affiche sous le texte quand la réponse est ouverte.</p>
    </div>
  );
}

/** Plusieurs photos pour une notice : ajout multiple, légende, retrait. L'ancienne photo unique est reprise en tête de liste. */
function PhotoListUpload({ slug, photo, photos, onChange }: { slug: string; photo?: Photo; photos?: Photo[]; onChange: (photos: Photo[]) => void }) {
  const [uploading, setUploading] = useState(false);
  const list = [...(photo?.url ? [photo] : []), ...(photos ?? [])];

  const addFiles = async (files: File[]) => {
    if (!slug) return toast.error("Renseignez d'abord le slug du logement (onglet Infos de base).");
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length < files.length) toast.error("Certains fichiers ne sont pas des images et ont été ignorés.");
    setUploading(true);
    const added: Photo[] = [];
    try {
      for (const file of images) {
        const form = new FormData();
        form.append("file", new File([await shrinkPhoto(file)], "photo.jpg", { type: "image/jpeg" }));
        form.append("slug", slug);
        form.append("field", `photo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
        const res = await fetch("/api/upload-image", { method: "POST", credentials: "include", body: form });
        if (!res.ok) throw new Error("upload_failed");
        added.push({ url: (await res.json()).url });
      }
      if (added.length) toast.success(`${added.length} photo${added.length > 1 ? "s" : ""} envoyée${added.length > 1 ? "s" : ""}. Pensez à enregistrer.`);
    } catch {
      toast.error("L'envoi d'une photo a échoué.");
    } finally {
      setUploading(false);
      if (added.length) onChange([...list, ...added]);
    }
  };

  return (
    <div className="space-y-2">
      <label className={labelCls}>Photos de la notice (optionnel)</label>
      {list.map((p, i) => (
        <div key={`${p.url}-${i}`} className="space-y-2 rounded-none border border-ds-line p-2.5">
          <img src={p.url} alt="" className="w-full max-w-xs rounded-none object-cover" />
          <BilingualInput
            label="Légende (optionnel)"
            value={p.caption ?? { fr: "", en: "" }}
            onChange={(v) => onChange(list.map((x, j) => (j === i ? { ...x, caption: v.fr || v.en ? v : undefined } : x)))}
          />
          <div className="flex items-center gap-3 text-sm text-ds-ink/50">
            <button type="button" disabled={i === 0} onClick={() => onChange(moveIn(list, i, -1))} className="hover:text-ds-ink disabled:opacity-30">Monter</button>
            <button type="button" disabled={i === list.length - 1} onClick={() => onChange(moveIn(list, i, 1))} className="hover:text-ds-ink disabled:opacity-30">Descendre</button>
            <button type="button" onClick={() => onChange(list.filter((_, j) => j !== i))} className="hover:text-red-500">Retirer</button>
          </div>
        </div>
      ))}
      <label className="inline-block cursor-pointer rounded-none border border-ds-line bg-ds-seg px-3.5 py-2 text-sm text-ds-ink hover:bg-black/5 transition">
        {uploading ? "Envoi…" : list.length ? "Ajouter des photos" : "Choisir des photos"}
        <input
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          disabled={uploading}
          onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ""; if (f.length) addFiles(f); }}
        />
      </label>
      <p className="text-xs text-ds-ink/40">Vous pouvez en sélectionner plusieurs à la fois (ex. toutes les pages d'un document photographiées ou exportées en images).</p>
    </div>
  );
}

/* ─── VideoUpload ────────────────────────────────────────────────────────── */
const VIDEO_CHUNK_SIZE = 2 * 1024 * 1024; // doit rester égal à MEDIA_CHUNK_SIZE (netlify/functions/upload-media.ts)
const VIDEO_MAX_SIZE = 80 * 1024 * 1024;
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

/** Envoi d'une vidéo par morceaux (limite de taille des fonctions Netlify), lue ensuite dans le livret. */
function VideoUpload({ slug, value, onChange }: { slug: string; value?: string; onChange: (url?: string) => void }) {
  const [progress, setProgress] = useState<number | null>(null);

  const handleFile = async (file: File) => {
    if (!slug) return toast.error("Renseignez d'abord le slug du logement (onglet Infos de base).");
    if (!VIDEO_TYPES.includes(file.type)) return toast.error("Format non pris en charge : utilisez une vidéo MP4, MOV ou WebM.");
    if (file.size > VIDEO_MAX_SIZE) return toast.error("Vidéo trop lourde (80 Mo maximum).");
    const id = `video-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const total = Math.ceil(file.size / VIDEO_CHUNK_SIZE);
    setProgress(0);
    try {
      let url: string | undefined;
      for (let index = 0; index < total; index++) {
        const form = new FormData();
        form.append("chunk", file.slice(index * VIDEO_CHUNK_SIZE, (index + 1) * VIDEO_CHUNK_SIZE));
        form.append("slug", slug);
        form.append("id", id);
        form.append("index", String(index));
        form.append("total", String(total));
        form.append("size", String(file.size));
        form.append("type", file.type);
        const res = await fetch("/api/upload-media", { method: "POST", credentials: "include", body: form });
        if (!res.ok) throw new Error("upload_failed");
        url = (await res.json()).url ?? url;
        setProgress(Math.round(((index + 1) / total) * 100));
      }
      if (!url) throw new Error("upload_failed");
      onChange(url);
      toast.success("Vidéo envoyée. Pensez à enregistrer.");
    } catch {
      toast.error("L'envoi de la vidéo a échoué.");
    } finally {
      setProgress(null);
    }
  };

  return (
    <div className="space-y-1.5">
      <label className={labelCls}>Vidéo de la notice (optionnel)</label>
      {value && <video src={value} controls playsInline preload="metadata" className="w-full max-w-xs rounded-none bg-black" />}
      <div className="flex items-center gap-3">
        <label className="cursor-pointer rounded-none border border-ds-line bg-ds-seg px-3.5 py-2 text-sm text-ds-ink hover:bg-black/5 transition">
          {progress !== null ? `Envoi… ${progress} %` : value ? "Remplacer la vidéo" : "Choisir une vidéo"}
          <input
            type="file"
            accept={VIDEO_TYPES.join(",")}
            className="hidden"
            disabled={progress !== null}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) handleFile(f); }}
          />
        </label>
        {value && progress === null && (
          <button type="button" onClick={() => onChange(undefined)} className="text-sm text-ds-ink/50 hover:text-red-500 transition">Retirer</button>
        )}
      </div>
      <p className="text-xs text-ds-ink/40">MP4 conseillé (lisible sur tous les téléphones), 80 Mo maximum. La vidéo s'affiche sous le texte, dans la fenêtre de notice.</p>
    </div>
  );
}

/* ─── Tab: Guide du logement ─────────────────────────────────────────────── */
function TabGuide({ data, onChange }: { data: BuildingData; onChange: (d: BuildingData) => void }) {
  const sections = data.facilities?.sections ?? [];

  const updateSections = (s: FacilitySection[]) => onChange({ ...data, facilities: { sections: s } });
  const updateSection = (i: number, s: FacilitySection) => { const next = [...sections]; next[i] = s; updateSections(next); };
  const removeSection = (i: number) => updateSections(sections.filter((_, j) => j !== i));
  const addSection = () =>
    updateSections([...sections, { id: `section-${Date.now()}`, title: { fr: "", en: "" }, kind: "video", items: [] }]);

  const updateItem = (si: number, ii: number, item: FacilityItem) => {
    const items = [...sections[si].items]; items[ii] = item;
    updateSection(si, { ...sections[si], items });
  };
  const removeItem = (si: number, ii: number) =>
    updateSection(si, { ...sections[si], items: sections[si].items.filter((_, j) => j !== ii) });
  const moveItem = (si: number, ii: number, dir: -1 | 1) =>
    updateSection(si, { ...sections[si], items: moveIn(sections[si].items, ii, dir) });
  const moveSection = (si: number, dir: -1 | 1) => updateSections(moveIn(sections, si, dir));
  const addItem = (si: number) =>
    updateSection(si, { ...sections[si], items: [...sections[si].items, { name: { fr: "", en: "" } }] });

  return (
    <div className="space-y-4">
      {IS_MEETING && (
        <p className="text-sm text-ds-ink/50">La sortie de l'espace et le règlement intérieur se modifient dans l'onglet « Informations pratiques ».</p>
      )}
      {sections.map((section, si) => IS_MEETING && (section.kind === "rules" || section.kind === "steps") ? null : (
        <div key={section.id} className={`${card} p-4 space-y-4`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ds-ink/40 uppercase tracking-widest">
              Section {sections.slice(0, si + 1).filter((x) => !(IS_MEETING && (x.kind === "rules" || x.kind === "steps"))).length}
            </span>
            <div className="flex items-center gap-0.5">
              <MoveButtons {...moveProps(si, sections.length, moveSection)} />
              <button type="button" onClick={() => removeSection(si)} className="flex h-7 w-7 items-center justify-center rounded-none text-ds-ink/30 hover:text-red-500 hover:bg-red-50 transition">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <BilingualInput label="Titre de la section" value={section.title} onChange={(v) => updateSection(si, { ...section, title: v })} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              <select className={inputCls} value={section.kind} onChange={(e) => updateSection(si, { ...section, kind: e.target.value as "video" | "rules" | "steps" })}>
                <option value="video">Standard (vidéos)</option>
                {!IS_MEETING && <option value="rules">Règlement intérieur</option>}
              </select>
            </Field>
            <Field label="Icône">
              <IconSelect options={FACILITY_ICON_OPTIONS} value={section.icon} onChange={(icon) => updateSection(si, { ...section, icon })} />
            </Field>
          </div>

          <div className="border-t border-ds-line pt-4 space-y-3">
            <p className="text-xs font-medium text-ds-ink/50 uppercase tracking-wide">Éléments</p>
            {section.items.map((item, ii) => (
              <ItemCard key={ii} onRemove={() => removeItem(si, ii)} {...moveProps(ii, section.items.length, (i, d) => moveItem(si, i, d))}>
                <BilingualInput label="Nom" value={item.name} onChange={(v) => updateItem(si, ii, { ...item, name: v })} />
                <BilingualInput label="Description" value={item.detail ?? { fr: "", en: "" }} onChange={(v) => updateItem(si, ii, { ...item, detail: v.fr || v.en ? v : undefined })} multiline />
                <BilingualInput label="Notice (fenêtre « Voir la notice » ; lignes « - » en puces)" value={item.notice ?? { fr: "", en: "" }} onChange={(v) => updateItem(si, ii, { ...item, notice: v.fr || v.en ? v : undefined })} multiline />
                <PhotoListUpload slug={data.id} photo={item.photo} photos={item.photos} onChange={(photos) => updateItem(si, ii, { ...item, photo: undefined, photos: photos.length ? photos : undefined })} />
                <VideoUpload slug={data.id} value={item.videoFile} onChange={(videoFile) => updateItem(si, ii, { ...item, videoFile })} />
                {!item.videoFile && (
                  <Field label="Ou lien externe vers une vidéo (optionnel)">
                    <input className={inputCls} value={item.videoUrl ?? ""} onChange={(e) => updateItem(si, ii, { ...item, videoUrl: e.target.value || undefined })} placeholder="https://..." />
                  </Field>
                )}
              </ItemCard>
            ))}
            <AddButton label="Ajouter un élément" onClick={() => addItem(si)} />
          </div>
        </div>
      ))}
      <AddButton label="Ajouter une section" onClick={addSection} />
    </div>
  );
}

/* ─── Building Form ──────────────────────────────────────────────────────── */
const TABS = [
  { id: "infos", label: "Infos de base" },
  { id: "acces", label: IS_MEETING ? "Informations pratiques" : "Accès" },
  { id: "checkin", label: "Check-in/out" },
  { id: "inventaire", label: "État des lieux" },
  { id: "faq", label: "FAQ" },
  { id: "services", label: "Services" },
  { id: "explorer", label: "Explorer" },
  { id: "guide", label: "Guide" },
  { id: "urgences", label: IS_MEETING ? "Contacts" : "Urgences" },
  { id: "textes", label: "Textes" },
] as const;

type TabId = typeof TABS[number]["id"];

/** Onglets affichés : le site Meeting a un état des lieux au lieu du Check-in/out, et pas d'Explorer. */
const VISIBLE_TABS = TABS.filter((t) => (IS_MEETING ? t.id !== "checkin" && t.id !== "explorer" : t.id !== "inventaire"));

function BuildingForm({
  initial,
  isNew,
  onSave,
  onCancel,
}: {
  initial: BuildingData;
  isNew: boolean;
  onSave: (data: BuildingData, originalSlug?: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [data, setData] = useState<BuildingData>(initial);
  const originalId = isNew ? undefined : initial.id;
  const [tab, setTab] = useState<TabId>("infos");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!data.id) { toast.error("Le slug (identifiant) est obligatoire."); setTab("infos"); return; }
    if (!data.name) { toast.error("Le nom public est obligatoire."); setTab("infos"); return; }
    setSaving(true);
    try {
      await onSave(data, originalId);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`min-h-screen w-full ${cream}`}>
      {/* Header */}
      <header className="border-b border-ds-line bg-white px-6 pt-5 pb-0 sticky top-0 z-30">
        <div className="mx-auto max-w-5xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button onClick={onCancel} className="flex h-10 w-10 items-center justify-center rounded-full bg-ds-seg hover:bg-ds-hover transition">
              <ChevronLeft className="h-4 w-4 text-ds-ink" />
            </button>
            <div>
              <p className="text-xs font-semibold text-ds-muted uppercase tracking-[0.12em]">{isNew ? "Nouveau logement" : "Modifier"}</p>
              <p className="text-2xl font-bold leading-tight tracking-tight text-ds-ink">{data.name || "Sans nom"}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isNew && data.id && (
              <a
                href={`/${data.id}/home?preview=1`}
                target="_blank"
                rel="noreferrer"
                onClick={() => setAdminPreview(data.id, data)}
                className="flex items-center gap-1.5 rounded-full bg-ds-seg px-4 py-2 text-sm font-semibold text-ds-ink hover:bg-ds-hover transition"
              >
                <Eye className="h-3.5 w-3.5" /> Prévisualiser
              </a>
            )}
            <button onClick={handleSave} disabled={saving} className="flex items-center gap-2 rounded-full bg-ds-accent px-5 py-2 text-sm font-semibold text-white hover:bg-ds-soft disabled:opacity-40 transition">
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </div>

        {/* Tab nav */}
        <div className="mx-auto max-w-5xl mt-3 flex gap-6 overflow-x-auto">
          {VISIBLE_TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`shrink-0 border-b-[2.5px] px-0.5 pb-2 pt-1 text-[15px] font-semibold transition ${tab === id ? "border-ds-ink text-ds-ink" : "border-transparent text-ds-muted hover:text-ds-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Content */}
      <main className="mx-auto max-w-5xl px-6 py-8">
        {tab === "infos" && <TabInfos data={data} onChange={setData} originalId={originalId} />}
        {tab === "acces" && (
          <>
            <TabAcces data={data} onChange={setData} />
            {IS_MEETING && (
              <>
                <InfoSectionEditor
                  data={data} onChange={setData} kind="steps"
                  heading="la sortie / fermeture de l'espace" defaultTitle="Sortie / Fermeture de l'espace" itemLabel="Étape"
                  emptyLabel="Sortie / fermeture de l'espace : aucune étape pour le moment."
                />
                <InfoSectionEditor
                  data={data} onChange={setData} kind="rules"
                  heading="le règlement intérieur" defaultTitle="Règlement intérieur" itemLabel="Règle"
                  emptyLabel="Règlement intérieur : aucune règle pour le moment."
                />
              </>
            )}
          </>
        )}
        {tab === "checkin" && <TabCheckin data={data} onChange={setData} />}
        {tab === "inventaire" && <TabInventaire data={data} onChange={setData} />}
        {tab === "faq" && <TabFaq data={data} onChange={setData} />}
        {tab === "services" && <TabServices data={data} onChange={setData} />}
        {tab === "explorer" && <TabExplorer data={data} onChange={setData} />}
        {tab === "guide" && <TabGuide data={data} onChange={setData} />}
        {tab === "urgences" && <TabUrgences data={data} onChange={setData} />}
        {tab === "textes" && <TabTextes data={data} onChange={setData} />}
      </main>
    </div>
  );
}

/* ─── Grants section ─────────────────────────────────────────────────────── */
type GrantEntry = {
  key: string;
  buildingId: string;
  buildingName: string;
  guestEmail?: string;
  validFrom: number;
  validUntil: number;
  createdAt: number;
  revoked: boolean;
  status: "active" | "expired" | "revoked";
};

function fmt(ts: number) {
  return new Date(ts).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function StatusBadge({ status }: { status: GrantEntry["status"] }) {
  const styles: Record<GrantEntry["status"], string> = {
    active: "bg-emerald-50 text-emerald-700",
    expired: "bg-black/8 text-ds-ink/50",
    revoked: "bg-red-50 text-red-600",
  };
  const labels: Record<GrantEntry["status"], string> = { active: "Actif", expired: "Expiré", revoked: "Révoqué" };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

function GrantsSection({ onLogout, refreshKey }: { onLogout: () => void; refreshKey: number }) {
  const [grants, setGrants] = useState<GrantEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/grant-list", { credentials: "include" });
      if (res.status === 401) { onLogout(); return; }
      const body = await res.json().catch(() => ({}));
      setGrants(body.grants ?? []);
    } catch {
      toast.error("Impossible de charger les accès.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [refreshKey]);

  const handleRevoke = async (grant: GrantEntry) => {
    if (!confirm(`Révoquer l'accès de ${grant.guestEmail ?? grant.buildingName} ?`)) return;
    setRevoking(grant.key);
    try {
      await fetch(`/api/grant-list?key=${encodeURIComponent(grant.key)}`, { method: "DELETE", credentials: "include" });
      toast.success("Accès révoqué.");
      await load();
    } catch {
      toast.error("Erreur lors de la révocation.");
    } finally {
      setRevoking(null);
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-ds-ink">Accès voyageurs</h2>
        <button onClick={load} className="text-xs text-ds-ink/50 hover:text-ds-ink transition">
          Actualiser
        </button>
      </div>
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <div key={i} className={`${card} h-14 animate-pulse`} />)}
        </div>
      ) : grants.length === 0 ? (
        <div className={`${card} px-6 py-8 text-center`}>
          <p className="text-sm text-ds-ink/50">Aucun accès créé pour le moment.</p>
        </div>
      ) : (
        <div className={`${card} divide-y divide-black/8 overflow-hidden`}>
          {grants.map((g) => (
            <div key={g.key} className="flex items-center gap-4 px-5 py-3.5">
              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-ds-ink truncate">{g.buildingName}</span>
                  <StatusBadge status={g.status} />
                </div>
                <p className="text-xs text-ds-ink/40 truncate">
                  {g.guestEmail ? `${g.guestEmail} · ` : ""}
                  {fmt(g.validFrom)} → {fmt(g.validUntil)}
                </p>
              </div>
              {g.status === "active" && (
                <button
                  onClick={() => handleRevoke(g)}
                  disabled={revoking === g.key}
                  className="shrink-0 rounded-full border border-red-200 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 disabled:opacity-40 transition"
                >
                  {revoking === g.key ? "…" : "Révoquer"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ─── Guide d'utilisation (admins) ───────────────────────────────────────── */
function GuideSection({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section id={`guide-${n}`} className="mb-12 scroll-mt-6">
      <h2 className="mb-4 flex items-baseline gap-2.5 text-2xl font-bold leading-tight tracking-tight text-ds-ink">
        <span>{n}.</span>
        <span>{title}</span>
      </h2>
      <div className="space-y-2 text-base leading-relaxed text-ds-ink [&_ol]:space-y-2 [&_ul]:space-y-2 [&_li]:leading-relaxed">{children}</div>
    </section>
  );
}

const GUIDE_TITLES = ["Créer un welcome book", "Remplir le contenu", "Vérifier avant d'envoyer", "Partager avec les voyageurs", "Publication et déploiement", "Modifier, dupliquer, supprimer"];

function AdminGuide() {
  return (
    <div>
      <div className="border-b border-ds-line pb-10 pt-4">
        <h1 className="text-5xl font-bold leading-none tracking-tight text-ds-ink md:text-6xl">Mode d'emploi</h1>
        <p className="mt-6 max-w-[64ch] text-lg leading-relaxed text-ds-muted">Créer, remplir, vérifier et partager un welcome book.</p>
      </div>
      <div className="grid gap-10 pt-10 md:grid-cols-[260px_minmax(0,1fr)]">
        <nav aria-label="Sommaire" className="md:sticky md:top-6 md:self-start">
          <p className="mb-3 text-[17px] font-bold text-ds-accent">Sommaire</p>
          <ul className="space-y-1 text-[15px] font-medium">
            {GUIDE_TITLES.map((t, i) => (
              <li key={t}>
                <a href={`#guide-${i + 1}`} onClick={(e) => { e.preventDefault(); document.getElementById(`guide-${i + 1}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="flex gap-2 py-1.5 text-ds-ink hover:text-ds-accent">
                  <span className="font-bold text-ds-accent">{i + 1}.</span>
                  <span>{t}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div>
        <GuideSection n={1} title="Créer un welcome book">
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>Cliquez sur <b>Nouveau logement</b> (ou sur <b>Dupliquer</b> depuis un logement existant : tout son contenu est copié).</li>
            <li>Onglet <b>Infos de base</b> : nom public, <b>slug</b> (identifiant de l'URL, en minuscules, chiffres et tirets, par ex. <i>haussmann-mogador</i>), adresse, WiFi, couleurs et photo de fond. Choisissez le slug avant d'envoyer le lien aux voyageurs : s'il change, l'ancien lien ne marche plus.</li>
            <li>Renseignez les onglets <b>Accès</b>, <b>Check-in/out</b>, <b>FAQ</b>, <b>Services</b>, <b>Explorer</b> et <b>Guide</b>.</li>
            <li>Cliquez sur <b>Enregistrer</b> en haut à droite.</li>
          </ol>
        </GuideSection>
        <GuideSection n={2} title="Remplir le contenu">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Saisissez uniquement le <b>français</b> : l'anglais est traduit automatiquement à l'enregistrement.</li>
            <li>Les flèches <b>↑ ↓</b> de chaque bloc changent leur ordre d'affichage.</li>
            <li>Dans <b>Accès</b>, un code peut s'afficher avant ou après le texte (case « Afficher le code avant la description »).</li>
            <li>Dans les textes de Check-in/out, une ligne qui commence par « - » devient une puce.</li>
            <li>Pour les <b>Services</b>, choisissez l'icône dans la liste déroulante.</li>
          </ul>
        </GuideSection>
        <GuideSection n={3} title="Vérifier avant d'envoyer">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Cliquez sur <b>Voir</b> (liste des logements) ou <b>Prévisualiser</b> (dans l'éditeur) pour ouvrir le welcome book comme le voit un voyageur.</li>
            <li>Relisez les codes d'accès, le WiFi et les horaires d'arrivée et de départ.</li>
          </ul>
        </GuideSection>
        <GuideSection n={4} title="Partager avec les voyageurs">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Copiez l'URL du logement (sous son nom) ou téléchargez son <b>QR code</b> à imprimer.</li>
            <li>Ne diffusez ce lien qu'aux voyageurs du logement.</li>
          </ul>
        </GuideSection>
        <GuideSection n={5} title="Publication et déploiement">
          <ul className="list-disc pl-5 space-y-1.5">
            <li><b>Vos modifications de contenu</b> (textes, codes, photos…) : cliquez sur <b>Enregistrer</b>. Elles sont en ligne tout de suite, il n'y a rien d'autre à faire.</li>
            {/* <li>Le bouton <b>Déployer</b> (en bas de cette page) ne sert que lorsque l'équipe technique vous indique qu'une mise à jour de l'application est prête.</li> */}
          </ul>
        </GuideSection>
        <GuideSection n={6} title="Modifier, dupliquer, supprimer">
          <ul className="list-disc pl-5 space-y-1.5">
            <li><b>Modifier</b> : ouvre l'éditeur. Le slug peut être changé : l'ancien lien cesse alors de fonctionner.</li>
            <li><b>Dupliquer</b> : crée une copie sous un nouveau nom et un nouveau slug. Vérifiez les codes d'accès de la copie.</li>
            <li><b>Supprimer</b> : définitif, après confirmation.</li>
          </ul>
        </GuideSection>
        </div>
      </div>
    </div>
  );
}

/* ─── Create access modal ─────────────────────────────────────────────────── */
function AccessModal({
  building,
  onClose,
  onLogout,
  onSuccess,
}: {
  building: BuildingOption;
  onClose: () => void;
  onLogout: () => void;
  onSuccess?: () => void;
}) {
  const [days, setDays] = useState("7");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setLink("");
    try {
      const res = await fetch("/api/grants", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ buildingId: building.id, days: Number(days), email: email || undefined }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (body?.error === "unauthorized") { onLogout(); return; }
        toast.error("Échec de la création du lien.");
        return;
      }
      setLink(body.link);
      toast.success(body.emailed ? "Lien créé et envoyé par email." : "Lien créé.");
      onSuccess?.();
      setTimeout(() => onClose(), 3000);
    } catch {
      toast.error("Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success("Copié !");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4 backdrop-blur-sm">
      <div className={`w-full max-w-md ${card} p-6 space-y-5`}>
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-ds-ink">Créer un accès</h2>
            <p className="text-sm text-ds-ink/50">{building.name}</p>
          </div>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full bg-black/8 hover:bg-black/12 transition">
            <X className="h-4 w-4 text-ds-ink" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-ds-ink">Durée (jours)</label>
            <input type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} required className="w-full rounded-none border border-ds-line bg-ds-seg px-4 py-2.5 text-sm text-ds-ink focus:outline-none focus:ring-2 focus:ring-ds-ink/20" />
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-ds-ink">Email du voyageur <span className="text-ds-ink/40">(optionnel)</span></label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voyageur@exemple.com" className="w-full rounded-none border border-ds-line bg-ds-seg px-4 py-2.5 text-sm text-ds-ink placeholder:text-ds-ink/30 focus:outline-none focus:ring-2 focus:ring-ds-ink/20" />
          </div>
          <button type="submit" disabled={loading} className="w-full rounded-full bg-ds-accent py-2.5 text-sm font-medium text-white transition hover:bg-ds-soft disabled:opacity-40">
            {loading ? "Création…" : "Générer le lien"}
          </button>
        </form>

        {link && (
          <div className="rounded-none border border-ds-line bg-ds-seg p-4 space-y-2">
            <p className="text-xs font-medium text-ds-ink/50 uppercase tracking-wide">Lien d'accès</p>
            <div className="flex gap-2 items-center">
              <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="flex-1 min-w-0 rounded-full bg-white border border-ds-line px-3 py-2 text-xs text-ds-ink focus:outline-none" />
              <button onClick={handleCopy} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ds-accent text-white hover:bg-ds-soft transition">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── CopyUrl ────────────────────────────────────────────────────────────── */
function CopyUrl({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={handleCopy} className="group flex items-center gap-1.5 mt-0.5 text-left">
      <span className="text-xs text-ds-ink/40 truncate group-hover:text-ds-ink/70 transition">{url}</span>
      <span className="text-[10px] text-ds-ink/30 group-hover:text-ds-ink/60 transition shrink-0">
        {copied ? "✓ Copié" : "Copier"}
      </span>
    </button>
  );
}

/* ─── Emails voyageurs (écran de première connexion) ─────────────────────── */
type GuestEmailRow = { key: string; email: string; buildingId: string; buildingName: string; lang?: "fr" | "en"; marketing?: boolean; marketingAt?: number; createdAt: number };

function GuestEmailsScreen({ header, onBack, onLogout }: { header: React.ReactNode; onBack: () => void; onLogout: () => void }) {
  const [rows, setRows] = useState<GuestEmailRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState("all");
  // Seuls les voyageurs ayant coché la case peuvent recevoir des offres.
  const [offersOnly, setOffersOnly] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/guest-emails", { credentials: "include" });
      if (res.status === 401) { onLogout(); return; }
      if (!res.ok) throw new Error("load_failed");
      setRows((await res.json()).emails ?? []);
    } catch {
      toast.error("Impossible de charger les emails.");
    } finally {
      setLoading(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  const buildings = [...new Map(rows.map((r) => [r.buildingId, r.buildingName])).entries()];
  const shown = rows.filter((r) => (building === "all" || r.buildingId === building) && (!offersOnly || r.marketing));

  const copyOne = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      toast.success("Email copié.");
    } catch {
      toast.error("Impossible de copier.");
    }
  };

  const exportCsv = () => {
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [
      ["Email", "Logement", "Langue", "Date", "Offres acceptées", "Date de l'accord"].map(cell).join(";"),
      ...shown.map((r) => [
        r.email, r.buildingName, r.lang ?? "", new Date(r.createdAt).toLocaleString("fr-FR"),
        r.marketing ? "oui" : "non", r.marketingAt ? new Date(r.marketingAt).toLocaleString("fr-FR") : "",
      ].map(cell).join(";")),
    ];
    // BOM : Excel ouvre le fichier en UTF-8 (accents corrects).
    const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `emails-voyageurs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const remove = async (row: GuestEmailRow) => {
    if (!confirm(`Supprimer définitivement ${row.email} ?`)) return;
    const res = await fetch(`/api/guest-emails?key=${encodeURIComponent(row.key)}`, { method: "DELETE", credentials: "include" });
    if (res.status === 401) { onLogout(); return; }
    if (!res.ok) { toast.error("Erreur lors de la suppression."); return; }
    setRows((prev) => prev.filter((r) => r.key !== row.key));
    toast.success("Email supprimé.");
  };

  const btn = "flex items-center gap-2 rounded-full bg-ds-seg px-4 py-2 text-sm font-semibold text-ds-ink hover:bg-ds-hover transition disabled:opacity-40";
  return (
    <div className={`min-h-screen w-full ${cream}`}>
      {header}
      <main className="mx-auto max-w-5xl px-6 py-10 space-y-6">
        <button onClick={onBack} aria-label="Retour" title="Retour" className="flex h-10 w-10 items-center justify-center rounded-full bg-ds-seg text-ds-ink transition hover:bg-ds-hover">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-ds-ink md:text-5xl">Emails voyageurs</h1>
          <p className="text-sm text-ds-ink/50 mt-0.5">Emails laissés sur l'écran de première connexion, du plus récent au plus ancien. N'envoyez des offres qu'aux voyageurs marqués « Offres acceptées » ; les autres ont donné leur email pour leur séjour uniquement.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Menu maison plutôt que le <select> natif : largeur maîtrisée, flèche à distance du bord. */}
          <Select value={building} onValueChange={setBuilding}>
            <SelectTrigger className="h-auto w-[280px] max-w-full rounded-none border-ds-line bg-white px-3.5 py-2 text-sm text-ds-ink">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les logements ({rows.length})</SelectItem>
              {buildings.map(([id, name]) => (
                <SelectItem key={id} value={id}>{name} ({rows.filter((r) => r.buildingId === id).length})</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <label className="flex items-center gap-2 text-sm text-ds-ink/70 cursor-pointer">
            <input type="checkbox" checked={offersOnly} onChange={(e) => setOffersOnly(e.target.checked)} />
            Offres acceptées uniquement ({rows.filter((r) => r.marketing).length})
          </label>
          <div className="ml-auto flex items-center gap-2">
            <button className={btn} onClick={exportCsv} disabled={shown.length === 0}><Download className="h-4 w-4" /> Exporter en CSV</button>
            <button className={btn} onClick={load} disabled={loading}><RefreshCw className="h-4 w-4" /> Actualiser</button>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className={`${card} h-14 animate-pulse`} />)}</div>
        ) : shown.length === 0 ? (
          <div className={`${card} px-6 py-10 text-center`}>
            <p className="text-sm text-ds-ink/50">Aucun email enregistré pour le moment.</p>
          </div>
        ) : (
          <div className={`${card} divide-y divide-black/8 overflow-hidden`}>
            {shown.map((r) => (
              <div key={r.key} className="flex items-center gap-4 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium text-ds-ink">
                    <span className="truncate">{r.email}</span>
                    {r.marketing && <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Offres acceptées</span>}
                  </p>
                  <p className="text-xs text-ds-ink/40 truncate">
                    {r.buildingName} · {new Date(r.createdAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                    {r.lang ? ` · ${r.lang === "en" ? "Anglais" : "Français"}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => copyOne(r.email)}
                    title="Copier l'email"
                    aria-label={`Copier ${r.email}`}
                    className="flex h-7 w-7 items-center justify-center rounded-none text-ds-ink/30 hover:text-ds-ink hover:bg-black/5 transition"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <RemoveButton onClick={() => remove(r)} />
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

/* ─── Check-ins en ligne ─────────────────────────────────────────────────── */
type CheckinRow = {
  key: string; buildingId: string; buildingName: string; lastName: string; firstName: string; nationality?: string;
  email: string; phone?: string; arrivalDate: string; arrivalTime: string; requests?: string; lang?: "fr" | "en";
  marketing?: boolean; createdAt: number;
};

function CheckinsScreen({ header, buildings, onBack, onLogout }: { header: React.ReactNode; buildings: BuildingOption[]; onBack: () => void; onLogout: () => void }) {
  const [rows, setRows] = useState<CheckinRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [building, setBuilding] = useState("all");
  const [notifyEmail, setNotifyEmail] = useState("");
  const [emailReady, setEmailReady] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/checkins", { credentials: "include" });
      if (res.status === 401) { onLogout(); return; }
      if (!res.ok) throw new Error("load_failed");
      const body = await res.json();
      setRows(body.checkins ?? []);
      setNotifyEmail(body.notifyEmail ?? "");
      setEmailReady(!!body.emailReady);
    } catch {
      toast.error("Impossible de charger les check-ins.");
    } finally {
      setLoading(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  const saveNotify = async () => {
    const value = notifyEmail.trim();
    if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return toast.error("Cette adresse email n'est pas valide.");
    const res = await fetch("/api/checkins", {
      method: "PUT", credentials: "include", headers: { "content-type": "application/json" },
      body: JSON.stringify({ notifyEmail: value }),
    });
    if (res.status === 401) { onLogout(); return; }
    if (!res.ok) return toast.error("Erreur lors de l'enregistrement.");
    toast.success(value ? "Adresse enregistrée." : "Adresse retirée : plus de récap par email.");
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/check-in`);
      toast.success("Lien copié.");
    } catch {
      toast.error("Impossible de copier.");
    }
  };

  const shown = rows.filter((r) => building === "all" || r.buildingId === building);
  const dateFr = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { dateStyle: "medium" });

  const exportCsv = () => {
    const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const lines = [
      ["Logement", "Nom", "Prénom", "Email", "Téléphone", "Nationalité", "Date d'arrivée", "Heure d'arrivée", "Autres demandes", "Offres acceptées", "Langue", "Enregistré le"].map(cell).join(";"),
      ...shown.map((r) => [
        r.buildingName, r.lastName, r.firstName, r.email, r.phone ?? "", r.nationality ?? "", r.arrivalDate, r.arrivalTime,
        r.requests ?? "", r.marketing ? "oui" : "non", r.lang ?? "", new Date(r.createdAt).toLocaleString("fr-FR"),
      ].map(cell).join(";")),
    ];
    const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `check-ins-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const remove = async (row: CheckinRow) => {
    if (!confirm(`Supprimer définitivement le check-in de ${row.firstName} ${row.lastName} ?`)) return;
    const res = await fetch(`/api/checkins?key=${encodeURIComponent(row.key)}`, { method: "DELETE", credentials: "include" });
    if (res.status === 401) { onLogout(); return; }
    if (!res.ok) { toast.error("Erreur lors de la suppression."); return; }
    setRows((prev) => prev.filter((r) => r.key !== row.key));
    toast.success("Check-in supprimé.");
  };

  const btn = "flex items-center gap-2 rounded-full bg-ds-seg px-4 py-2 text-sm font-semibold text-ds-ink hover:bg-ds-hover transition disabled:opacity-40";
  return (
    <div className={`min-h-screen w-full ${cream}`}>
      {header}
      <main className="mx-auto max-w-5xl px-6 py-10 space-y-6">
        <button onClick={onBack} aria-label="Retour" title="Retour" className="flex h-10 w-10 items-center justify-center rounded-full bg-ds-seg text-ds-ink transition hover:bg-ds-hover">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-ds-ink md:text-5xl">Check-ins en ligne</h1>
          <p className="text-sm text-ds-ink/50 mt-0.5">Formulaires remplis par les voyageurs avant leur arrivée, du plus récent au plus ancien.</p>
        </div>

        <div className={`${card} p-5 space-y-3`}>
          <p className="text-sm font-semibold text-ds-ink">Lien à envoyer aux voyageurs</p>
          <p className="text-xs text-ds-ink/50">Un seul lien pour tous les logements, à coller dans le message d'avant-arrivée. Le voyageur choisit son appartement et indique lui-même sa date et son heure d'arrivée.</p>
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 text-sm text-ds-ink/70 truncate">{window.location.origin}/check-in</p>
            <button type="button" onClick={copyLink} className={btn}><Copy className="h-4 w-4" /> Copier le lien</button>
          </div>
        </div>

        <div className={`${card} p-5 space-y-2`}>
          <label className="text-sm font-semibold text-ds-ink" htmlFor="notify-email">Adresse qui reçoit le récap</label>
          <p className="text-xs text-ds-ink/50">Un email est envoyé à cette adresse dès qu'un voyageur finalise son check-in. Laissez vide pour ne pas recevoir de récap : les check-ins restent visibles ici.</p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="notify-email" type="email" value={notifyEmail} onChange={(e) => setNotifyEmail(e.target.value)}
              placeholder="reservation@…" className={`${inputCls} max-w-sm bg-white`}
            />
            <button type="button" onClick={saveNotify} className={btn}>Enregistrer</button>
          </div>
          {!emailReady && (
            <p className="text-xs text-amber-700">L'envoi d'emails n'est pas encore configuré sur le site (clé Resend absente) : aucun récap ne partira tant qu'elle n'est pas ajoutée dans les réglages Netlify.</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={building} onValueChange={setBuilding}>
            <SelectTrigger className="h-auto w-[280px] max-w-full rounded-none border-ds-line bg-white px-3.5 py-2 text-sm text-ds-ink">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les logements ({rows.length})</SelectItem>
              {buildings.map((b) => (
                <SelectItem key={b.id} value={b.id}>{b.name} ({rows.filter((r) => r.buildingId === b.id).length})</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="ml-auto flex items-center gap-2">
            <button className={btn} onClick={exportCsv} disabled={shown.length === 0}><Download className="h-4 w-4" /> Exporter en CSV</button>
            <button className={btn} onClick={load} disabled={loading}><RefreshCw className="h-4 w-4" /> Actualiser</button>
          </div>
        </div>

        {loading ? (
          <div className="space-y-2">{[1, 2, 3].map((i) => <div key={i} className={`${card} h-20 animate-pulse`} />)}</div>
        ) : shown.length === 0 ? (
          <div className={`${card} px-6 py-10 text-center`}>
            <p className="text-sm text-ds-ink/50">Aucun check-in pour le moment.</p>
          </div>
        ) : (
          <div className={`${card} divide-y divide-black/8 overflow-hidden`}>
            {shown.map((r) => (
              <div key={r.key} className="flex items-start gap-4 px-5 py-4">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ds-ink">
                    <span>{r.firstName} {r.lastName}</span>
                    {r.marketing && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Offres acceptées</span>}
                  </p>
                  <p className="text-sm text-ds-ink/80">Arrive le {dateFr(r.arrivalDate)} à {r.arrivalTime} · {r.buildingName}</p>
                  <p className="text-xs text-ds-ink/50 break-words">
                    {r.email}{r.phone ? ` · ${r.phone}` : ""}{r.nationality ? ` · ${r.nationality}` : ""}
                  </p>
                  {r.requests && <p className="text-sm text-ds-ink/70 whitespace-pre-line pt-1">« {r.requests} »</p>}
                  <p className="text-xs text-ds-ink/40 pt-0.5">
                    Envoyé le {new Date(r.createdAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                    {r.lang ? ` · ${r.lang === "en" ? "Anglais" : "Français"}` : ""}
                  </p>
                </div>
                <RemoveButton onClick={() => remove(r)} />
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

type InventoryRow = {
  key: string; buildingId: string; buildingName: string; kind: "entree" | "sortie"; name: string; eventDate: string;
  checks: { label: string; ok: boolean }[]; comment?: string; photoCount: number; createdAt: number;
};

/** États des lieux envoyés par les clients (site Meeting), en lecture seule : on peut seulement en supprimer un. */
function InventoriesScreen({ header, onBack, onLogout }: { header: React.ReactNode; onBack: () => void; onLogout: () => void }) {
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/inventories", { credentials: "include" });
      if (res.status === 401) { onLogout(); return; }
      if (!res.ok) throw new Error("load_failed");
      setRows((await res.json()).inventories ?? []);
    } catch {
      toast.error("Impossible de charger les états des lieux.");
    } finally {
      setLoading(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  const remove = async (row: InventoryRow) => {
    if (!confirm(`Supprimer définitivement l'état des lieux de ${row.name} (${row.kind === "entree" ? "entrée" : "sortie"}) et ses photos ?`)) return;
    const res = await fetch(`/api/inventories?key=${encodeURIComponent(row.key)}`, { method: "DELETE", credentials: "include" });
    if (res.status === 401) { onLogout(); return; }
    if (!res.ok) { toast.error("Erreur lors de la suppression."); return; }
    setRows((prev) => prev.filter((r) => r.key !== row.key));
    toast.success("État des lieux supprimé.");
  };

  const dateFr = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { dateStyle: "medium" });
  const photoUrl = (key: string, i: number) => `/api/inventories?key=${encodeURIComponent(key)}&photo=${i}`;

  return (
    <div className={`min-h-screen w-full ${cream}`}>
      {header}
      <main className="mx-auto max-w-5xl px-6 py-10 space-y-6">
        <button onClick={onBack} aria-label="Retour" title="Retour" className="flex h-10 w-10 items-center justify-center rounded-full bg-ds-seg text-ds-ink transition hover:bg-ds-hover">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-4xl font-bold leading-tight tracking-tight text-ds-ink md:text-5xl">États des lieux</h1>
            <p className="text-sm text-ds-ink/50 mt-0.5">Remplis par les clients à leur entrée et à leur sortie, du plus récent au plus ancien. Lecture seule.</p>
          </div>
          <button className="flex items-center gap-2 rounded-full bg-ds-seg px-4 py-2 text-sm font-semibold text-ds-ink hover:bg-ds-hover transition disabled:opacity-40" onClick={load} disabled={loading}>
            <RefreshCw className="h-4 w-4" /> Actualiser
          </button>
        </div>

        {loading ? (
          <div className="space-y-2">{[1, 2].map((i) => <div key={i} className={`${card} h-24 animate-pulse`} />)}</div>
        ) : rows.length === 0 ? (
          <div className={`${card} px-6 py-10 text-center`}>
            <p className="text-sm text-ds-ink/50">Aucun état des lieux pour le moment.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((r) => {
              const missing = r.checks.filter((c) => !c.ok);
              return (
                <div key={r.key} className={`${card} p-5 space-y-3`}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ds-ink">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${r.kind === "entree" ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-700"}`}>
                          {r.kind === "entree" ? "Entrée" : "Sortie"}
                        </span>
                        <span>{r.name}</span>
                        <span className="font-normal text-ds-ink/60">· {dateFr(r.eventDate)} · {r.buildingName}</span>
                      </p>
                      <p className="text-xs text-ds-ink/40">
                        Envoyé le {new Date(r.createdAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                        {r.checks.length > 0 && ` · ${r.checks.length - missing.length} / ${r.checks.length} points cochés`}
                      </p>
                    </div>
                    <RemoveButton onClick={() => remove(r)} />
                  </div>

                  {r.checks.length > 0 && (
                    <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 text-sm">
                      {r.checks.map((c, i) => (
                        <li key={i} className={`flex items-start gap-2 ${c.ok ? "text-ds-ink/80" : "text-red-700"}`}>
                          <span aria-hidden="true">{c.ok ? "✓" : "✗"}</span>
                          <span>{c.label}{!c.ok && <span className="sr-only"> (non coché)</span>}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {r.comment && <p className="text-sm text-ds-ink/70 whitespace-pre-line">« {r.comment} »</p>}

                  {r.photoCount > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {Array.from({ length: r.photoCount }, (_, i) => (
                        <a key={i} href={photoUrl(r.key, i)} target="_blank" rel="noreferrer" className="block h-24 w-24 overflow-hidden rounded-none border border-ds-line">
                          <img src={photoUrl(r.key, i)} alt={`Photo ${i + 1}`} loading="lazy" className="h-full w-full object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

/* ─── Dashboard ──────────────────────────────────────────────────────────── */
type DashboardView =
  | { screen: "guide" }
  | { screen: "dashboard" }
  | { screen: "emails" }
  | { screen: "checkins" }
  | { screen: "inventories" }
  | { screen: "new" }
  | { screen: "edit"; slug: string };

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [buildings, setBuildings] = useState<BuildingOption[]>([]);
  const [loadingBuildings, setLoadingBuildings] = useState(true);
  const [view, setView] = useState<DashboardView>({ screen: "dashboard" });
  const [editData, setEditData] = useState<BuildingData | null>(null);
  // Logement dont la suppression attend la confirmation (fenêtre modale).
  const [toDelete, setToDelete] = useState<BuildingOption | null>(null);
  const [deployState, setDeployState] = useState<"idle" | "loading" | "ok" | "error" | "unconfigured">("idle");

  const handleDeploy = async () => {
    setDeployState("loading");
    try {
      const res = await fetch("/api/deploy", { method: "POST", credentials: "include" });
      if (res.status === 503) { setDeployState("unconfigured"); return; }
      setDeployState(res.ok ? "ok" : "error");
    } catch {
      setDeployState("error");
    } finally {
      setTimeout(() => setDeployState("idle"), 5000);
    }
  };

  const loadBuildings = async () => {
    try {
      const res = await fetch("/api/building-admin", { credentials: "include" });
      if (res.status === 401) { onLogout(); return; }
      const body = await res.json().catch(() => ({}));
      setBuildings(body.buildings ?? []);
    } catch {
      toast.error("Impossible de charger les logements.");
    } finally {
      setLoadingBuildings(false);
    }
  };

  useEffect(() => { loadBuildings(); }, []);

  const handleLogout = async () => {
    await fetch("/api/admin-logout", { method: "POST", credentials: "include" }).catch(() => {});
    onLogout();
  };

  const handleEditClick = async (b: BuildingOption) => {
    try {
      const res = await fetch(`/api/building-admin?slug=${b.id}`, { credentials: "include" });
      if (res.status === 401) { toast.error("Session expirée, reconnectez-vous."); onLogout(); return; }
      if (!res.ok) { toast.error("Impossible de charger les données du logement."); return; }
      const body = await res.json();
      setEditData(normalizeBuilding(body));
      setView({ screen: "edit", slug: b.id });
    } catch {
      toast.error("Impossible de charger les données du logement.");
    }
  };

  const handleSave = async (data: BuildingData, originalSlug?: string) => {
    const renamed = !!originalSlug && originalSlug !== data.id;
    if (renamed) {
      if (!/^[a-z0-9-]+$/.test(data.id)) { toast.error("Slug invalide : lettres minuscules, chiffres et tirets uniquement."); return; }
      if (["access", "admin"].includes(data.id)) { toast.error("Ce slug est réservé."); return; }
      if (buildings.some((b) => b.id === data.id)) { toast.error("Ce slug est déjà utilisé par un autre logement."); return; }
      if (!confirm(`Changer le slug « ${originalSlug} » → « ${data.id} » ?\nLe lien /${originalSlug} ne fonctionnera plus.`)) return;
    }
    const res = await fetch("/api/building-admin", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      if (body?.error === "unauthorized") { toast.error("Session expirée, reconnectez-vous."); onLogout(); return; }
      toast.error("Erreur lors de l'enregistrement.");
      return;
    }
    // Le serveur signale les textes qu'il n'a pas pu traduire : ils restent en français dans la version anglaise.
    const saved = await res.json().catch(() => ({}));
    if (saved?.untranslated > 0) {
      toast.warning(`${saved.untranslated} texte(s) n'ont pas pu être traduits en anglais et restent en français. Réenregistrez plus tard pour relancer la traduction.`, { duration: 10000 });
    }
    if (renamed) {
      // Le logement existe maintenant sous le nouveau slug : on retire l'ancien.
      const del = await fetch(`/api/building-admin?slug=${encodeURIComponent(originalSlug!)}`, { method: "DELETE", credentials: "include" });
      if (!del.ok) toast.error(`Enregistré sous /${data.id}, mais l'ancien logement « ${originalSlug} » n'a pas pu être supprimé.`);
      else toast.success(`Slug changé : « ${originalSlug} » → « ${data.id} ».`);
    } else {
      toast.success("Logement enregistré.");
    }
    setView({ screen: "dashboard" });
    setEditData(null);
    setLoadingBuildings(true);
    await loadBuildings();
  };

  const handleDelete = async (slug: string) => {
    const res = await fetch(`/api/building-admin?slug=${encodeURIComponent(slug)}`, { method: "DELETE", credentials: "include" });
    if (res.status === 401) { toast.error("Session expirée, reconnectez-vous."); onLogout(); return; }
    if (!res.ok) { toast.error("Erreur lors de la suppression."); return; }
    toast.success("Logement supprimé.");
    // Optimistic: retire immédiatement de l'UI sans attendre la propagation Blobs
    setBuildings((prev) => prev.filter((b) => b.id !== slug));
  };

  const handleDuplicate = async (b: BuildingOption) => {
    const newName = window.prompt("Nom du nouveau logement :", `${b.name} (copie)`);
    if (!newName?.trim()) return;
    const suggested = `${b.id}-copie`;
    const newSlug = window.prompt("Slug (identifiant URL) du nouveau logement :\nLettres minuscules, chiffres et tirets uniquement.", suggested)?.trim();
    if (!newSlug) return;
    if (!/^[a-z0-9-]+$/.test(newSlug)) { toast.error("Slug invalide : lettres minuscules, chiffres et tirets uniquement."); return; }
    if (["access", "admin"].includes(newSlug)) { toast.error("Ce slug est réservé."); return; }
    if (buildings.some((x) => x.id === newSlug)) { toast.error("Ce slug est déjà utilisé par un autre logement."); return; }

    const toastId = toast.loading("Duplication en cours…");
    try {
      const resGet = await fetch(`/api/building-admin?slug=${encodeURIComponent(b.id)}`, { credentials: "include" });
      if (resGet.status === 401) { toast.dismiss(toastId); toast.error("Session expirée, reconnectez-vous."); onLogout(); return; }
      if (!resGet.ok) { toast.dismiss(toastId); toast.error("Impossible de récupérer le logement à dupliquer."); return; }
      const data = await resGet.json();
      const resPost = await fetch("/api/building-admin", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...data, id: newSlug, name: newName.trim() }),
      });
      toast.dismiss(toastId);
      if (resPost.status === 401) { toast.error("Session expirée, reconnectez-vous."); onLogout(); return; }
      if (!resPost.ok) { toast.error("Erreur lors de la duplication."); return; }
      toast.success(`Logement dupliqué : /${newSlug}`);
      setLoadingBuildings(true);
      await loadBuildings();
    } catch {
      toast.dismiss(toastId);
      toast.error("Erreur lors de la duplication.");
    }
  };

  const buildingUrl = (slug: string) => `${window.location.origin}/${slug}`;
  const qrSrc = (slug: string) => `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(buildingUrl(slug))}`;

  const handleDownloadQr = async (slug: string, name: string) => {
    const res = await fetch(qrSrc(slug));
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `qr-${slug}.png`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  // Bandeau commun au tableau de bord et à la page des emails.
  const navBtn = (active: boolean) =>
    `border-b-[2.5px] px-0.5 pb-1.5 pt-1 text-[15px] font-semibold transition ${active ? "border-ds-ink text-ds-ink" : "border-transparent text-ds-ink hover:border-ds-ink/30"}`;
  const header = (
    <header className="border-b border-ds-line bg-white px-6 py-5">
      <div className="mx-auto grid max-w-5xl grid-cols-[auto_1fr_auto] items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
        <div className="shrink-0"><BrandLogo height={24} tone="dark" /></div>
        <nav className="flex justify-center gap-4 md:gap-6" aria-label="Pages">
          <button type="button" className={navBtn(view.screen !== "guide")} onClick={() => setView({ screen: "dashboard" })}>Welcome books</button>
          <button type="button" className={navBtn(view.screen === "guide")} onClick={() => setView({ screen: "guide" })}>Mode d'emploi</button>
        </nav>
        <div className="flex items-center justify-end gap-4">
          <button onClick={handleLogout} className="flex items-center gap-1.5 text-sm text-ds-ink/60 hover:text-ds-ink transition">
            <LogOut className="h-4 w-4" /> Déconnexion
          </button>
        </div>
      </div>
    </header>
  );

  if (view.screen === "guide") {
    return (
      <div className={`min-h-screen w-full ${cream}`}>
        {header}
        <main className="mx-auto max-w-5xl px-6 py-12">
          <AdminGuide />
        </main>
      </div>
    );
  }

  if (view.screen === "checkins") {
    return <CheckinsScreen header={header} buildings={buildings} onBack={() => setView({ screen: "dashboard" })} onLogout={onLogout} />;
  }

  if (view.screen === "inventories") {
    return <InventoriesScreen header={header} onBack={() => setView({ screen: "dashboard" })} onLogout={onLogout} />;
  }

  if (view.screen === "emails") {
    return <GuestEmailsScreen header={header} onBack={() => setView({ screen: "dashboard" })} onLogout={onLogout} />;
  }

  // ── Building form views ──────────────────────────────────────────────────
  if (view.screen === "new") {
    return (
      <BuildingForm
        initial={emptyBuilding()}
        isNew
        onSave={handleSave}
        onCancel={() => setView({ screen: "dashboard" })}
      />
    );
  }

  if (view.screen === "edit" && editData) {
    return (
      <BuildingForm
        initial={editData}
        isNew={false}
        onSave={handleSave}
        onCancel={() => { setView({ screen: "dashboard" }); setEditData(null); }}
      />
    );
  }

  // ── Dashboard ────────────────────────────────────────────────────────────
  return (
    <div className={`min-h-screen w-full ${cream}`}>
      {header}

      <main className="mx-auto max-w-5xl px-6 py-12 space-y-12">
        <section className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <h1 className="text-5xl font-bold leading-none tracking-tight text-ds-ink md:text-6xl">Welcome books</h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!IS_MEETING && (
                <button
                  className="flex items-center gap-2 whitespace-nowrap rounded-full bg-ds-seg px-5 py-2.5 text-sm font-semibold text-ds-ink hover:bg-ds-hover transition"
                  onClick={() => setView({ screen: "checkins" })}
                >
                  <ClipboardCheck className="h-4 w-4" /> Check-ins
                </button>
              )}
              {IS_MEETING && (
                <button
                  className="flex items-center gap-2 whitespace-nowrap rounded-full bg-ds-seg px-5 py-2.5 text-sm font-semibold text-ds-ink hover:bg-ds-hover transition"
                  onClick={() => setView({ screen: "inventories" })}
                >
                  <ClipboardCheck className="h-4 w-4" /> États des lieux
                </button>
              )}
              {!IS_MEETING && (
                <button
                  className="flex items-center gap-2 whitespace-nowrap rounded-full bg-ds-seg px-5 py-2.5 text-sm font-semibold text-ds-ink hover:bg-ds-hover transition"
                  onClick={() => setView({ screen: "emails" })}
                >
                  <Mail className="h-4 w-4" /> Emails voyageurs
                </button>
              )}
              <button
                className="flex items-center gap-2 whitespace-nowrap rounded-full bg-ds-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-ds-soft transition"
                onClick={() => setView({ screen: "new" })}
              >
                <Plus className="h-4 w-4" /> Nouveau logement
              </button>
            </div>
          </div>

          {loadingBuildings ? (
            <div className="space-y-3">
              {[1, 2].map((i) => <div key={i} className={`${card} h-20 animate-pulse`} />)}
            </div>
          ) : buildings.length === 0 ? (
            <div className={`${card} px-6 py-10 text-center`}>
              <p className="text-sm text-ds-ink/50">Aucun logement configuré.</p>
              <button onClick={() => setView({ screen: "new" })} className="mt-3 text-sm text-ds-ink underline underline-offset-2">
                Créer votre premier welcome book
              </button>
            </div>
          ) : (
            <div>
              {/* Liste façon design system : une ligne par logement (QR + nom + lien | actions). */}
              {buildings.map((b) => (
                <div key={b.id} className="grid gap-6 border-b border-ds-line py-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-center">
                  <div className="flex min-w-0 items-center gap-6">
                    {/* Au survol (toujours visible sur téléphone), l'icône de téléchargement du QR code. */}
                    <button
                      type="button"
                      onClick={() => handleDownloadQr(b.id, b.name)}
                      title="Télécharger le QR code"
                      aria-label={`Télécharger le QR code de ${b.name}`}
                      className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-ds-line"
                    >
                      <img src={qrSrc(b.id)} alt={`QR ${b.name}`} className="h-full w-full p-1" />
                      <span className="absolute inset-0 flex items-center justify-center bg-ds-ink/55 opacity-100 transition md:opacity-0 md:group-hover:opacity-100 md:group-focus-visible:opacity-100">
                        <Download className="h-7 w-7 text-white" strokeWidth={2} />
                      </span>
                    </button>
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-2xl font-bold leading-tight tracking-tight text-ds-ink">{b.name}</p>
                      <CopyUrl url={buildingUrl(b.id)} />
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 md:justify-end">
                      <button onClick={() => handleEditClick(b)} className="flex items-center gap-1.5 rounded-full bg-ds-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-ds-soft transition">
                        Modifier
                      </button>
                      <a href={`/${b.id}/home`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-full bg-ds-seg px-4 py-2 text-sm font-semibold text-ds-ink hover:bg-ds-hover transition">
                        <Eye className="h-3.5 w-3.5" /> Voir
                      </a>
                      <button
                        onClick={() => handleDuplicate(b)}
                        title="Dupliquer ce logement et son contenu"
                        aria-label={`Dupliquer le logement ${b.name}`}
                        className="flex h-10 w-10 items-center justify-center rounded-full bg-ds-seg text-ds-ink transition hover:bg-ds-hover"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setToDelete(b)}
                        title="Supprimer ce logement"
                        aria-label={`Supprimer le logement ${b.name}`}
                        className="flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-600 transition hover:bg-red-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <AlertDialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
          <AlertDialogContent className="admin-ds font-ds max-w-md rounded-3xl border-ds-line bg-white p-8 text-ds-ink shadow-xl sm:rounded-3xl">
            <AlertDialogTitle className="text-2xl font-bold leading-tight tracking-tight">Supprimer ce logement ?</AlertDialogTitle>
            <AlertDialogDescription className="text-base leading-relaxed text-ds-muted">
              « {toDelete?.name} » et tout son contenu seront supprimés définitivement. Le lien et le QR code ne fonctionneront plus. Cette action est irréversible.
            </AlertDialogDescription>
            <div className="mt-2 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setToDelete(null)}
                className="rounded-full bg-ds-seg px-5 py-2.5 text-sm font-semibold text-ds-ink transition hover:bg-ds-hover"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => { const b = toDelete; setToDelete(null); if (b) handleDelete(b.id); }}
                className="rounded-full bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-700"
              >
                Supprimer
              </button>
            </div>
          </AlertDialogContent>
        </AlertDialog>

        {/* Maintenance */}
        <section className="space-y-3">
          {/* Bloc Déployer masqué — conserver pour usage futur si besoin de déclencher un build Netlify
          <h2 className="text-xs font-medium text-ds-ink/40 uppercase tracking-widest">Maintenance</h2>
          <div className={`${card} px-5 py-4 flex items-center justify-between gap-4`}>
            <div>
              <p className="text-sm font-medium text-ds-ink">Redéployer le site</p>
              <p className="text-xs text-ds-ink/50 mt-0.5">
                Le contenu des welcome books est mis à jour instantanément — ce bouton sert uniquement pour déployer des mises à jour du code.
              </p>
            </div>
            <button
              onClick={handleDeploy}
              disabled={deployState === "loading"}
              className="shrink-0 flex items-center gap-2 rounded-full bg-ds-seg px-4 py-2 text-sm font-semibold text-ds-ink hover:bg-ds-hover transition disabled:opacity-40"
            >
              {deployState === "loading" && <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-ds-ink/30 border-t-ds-ink animate-spin" />}
              {deployState === "ok" ? "✓ Lancé !" : deployState === "error" ? "✗ Erreur" : deployState === "unconfigured" ? "⚠ Hook non configuré" : deployState === "loading" ? "Déploiement…" : "🚀 Déployer"}
            </button>
          </div>
          */ }
        </section>

      </main>
    </div>
  );
}

/* ─── Login ──────────────────────────────────────────────────────────────── */
function LoginForm({ onSuccess }: { onSuccess: () => void }) {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin-login", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.error === "admin_not_configured" ? "Accès admin non configuré sur cet environnement." : "Mot de passe incorrect.");
        return;
      }
      onSuccess();
    } catch {
      setError("Une erreur est survenue. Réessayez.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`min-h-screen w-full flex flex-col items-center justify-center ${cream} px-4`}>
      <div className="mb-8">
        <BrandLogo height={28} tone="dark" />
      </div>
      <form onSubmit={handleSubmit} className={`w-full max-w-sm ${card} p-7 space-y-5`}>
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-ds-ink">Espace admin</h1>
          <p className="text-sm text-ds-ink/50">Connectez-vous pour gérer vos welcome books.</p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="admin-password" className="text-sm font-medium text-ds-ink">Mot de passe</label>
          <input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus required className="w-full rounded-none border border-ds-line bg-white px-4 py-2.5 text-sm text-ds-ink placeholder:text-ds-ink/30 focus:outline-none focus:ring-2 focus:ring-ds-ink/20" />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={loading || !password} className="w-full rounded-full bg-ds-accent py-2.5 text-sm font-medium text-white transition hover:bg-ds-soft disabled:opacity-40">
          {loading ? "Connexion…" : "Se connecter"}
        </button>
      </form>
    </div>
  );
}

/* ─── Root ───────────────────────────────────────────────────────────────── */
export default function Admin() {
  const [checking, setChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/admin-check", { credentials: "include" });
        const body = await res.json().catch(() => ({}));
        if (!cancelled) setAuthenticated(!!body?.authenticated);
      } catch {
        if (!cancelled) setAuthenticated(false);
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Police du design system (Montserrat), chargée uniquement sur l'admin.
  useEffect(() => {
    const id = "ds-montserrat";
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&display=swap";
    document.head.appendChild(link);
  }, []);

  return (
    <div className="admin-ds font-ds text-ds-ink">
      {checking ? <div className={`min-h-screen ${cream}`} /> : authenticated ? <Dashboard onLogout={() => setAuthenticated(false)} /> : <LoginForm onSuccess={() => setAuthenticated(true)} />}
    </div>
  );
}
