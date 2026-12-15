import { Mail, Phone } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { ExternalLink } from "@/components/ExternalLink";
import { IS_MEETING } from "@/lib/brand";
import { useLanguage } from "@/i18n/LanguageContext";
import type { Translation } from "@/i18n/translations";

import { useProperty } from "@/property/useProperty";
import {
  DEFAULT_EMERGENCY_CONTACTS,
  DEFAULT_EMERGENCY_EMAIL,
  type EmergencyContact,
} from "@/property/emergency";

const actionClass =
  "flex items-center justify-center gap-2 rounded-[8px] py-3 text-sm font-medium text-brand-ink dark:text-white bg-white/70 dark:bg-white/10";

export function ContactCard({ member, t }: { member: EmergencyContact; t: Translation }) {
  const { lang } = useLanguage();
  const phone = member.phone.replace(/[^\d+]/g, "");
  const role = (lang === "en" && member.roleEn?.trim()) || member.role;
  return (
    <div className="rounded-xl p-4 backdrop-blur-md bg-brand-surface/80 dark:bg-brand-ink/80 text-brand-ink dark:text-white">
      <p className="font-semibold text-brand-ink dark:text-white text-base">{member.name}</p>
      {role && <p className="text-sm text-brand-ink/70 dark:text-white/70">{role}</p>}
      <div className="grid grid-cols-2 gap-3 mt-3">
        <ExternalLink href={`tel:${phone}`} className={actionClass}>
          <Phone className="h-5 w-5" strokeWidth={1.75} />
          {t.contact.callLabel}
        </ExternalLink>
        <ExternalLink href={`https://wa.me/${phone.replace("+", "")}`} newTab className={actionClass}>
          <WhatsAppIcon className="h-5 w-5" />
          {t.contact.whatsappLabel}
        </ExternalLink>
      </div>
    </div>
  );
}

/** Contacts de la page Urgences : le premier est mis en avant, les autres (et l'email) sont repliés. */
export function ContactWidget() {
  const { t, lang } = useLanguage();
  const { data: property } = useProperty();
  const custom = (property?.emergency?.contacts ?? []).filter((c) => c.name?.trim() && c.phone?.trim());
  const all = custom.length ? custom : DEFAULT_EMERGENCY_CONTACTS;
  // Meeting : les deux premiers contacts sont visibles, les suivants (prestataires) sont dans une liste déroulante.
  const shown = IS_MEETING ? 2 : 1;
  const [primaries, others] = [all.slice(0, shown), all.slice(shown)];
  // Email : absent = adresse par défaut, vidé dans l'admin = pas d'email.
  // Meeting : pas d'email de contact affiché.
  const email = IS_MEETING ? "" : (property?.emergency?.email ?? DEFAULT_EMERGENCY_EMAIL).trim();
  // Meeting : texte libre « Prestataires » (admin), affiché en tête du menu déroulant.
  const providers = property?.emergency?.providers;
  const providersText = IS_MEETING ? (providers?.detail?.[lang] || providers?.detail?.fr || "").trim() : "";

  return (
    <div className="space-y-3">
      {primaries.map((member, i) => (
        <ContactCard key={i} member={member} t={t} />
      ))}

      {(others.length > 0 || providersText || (!IS_MEETING && email)) && (
        <Accordion type="single" collapsible>
          <AccordionItem value="other-contacts">
            <AccordionTrigger className="justify-start gap-2 hover:no-underline py-4 text-white lg:text-brand-ink dark:lg:text-white">
              <span className="font-semibold">{t.contact.otherContacts}</span>
            </AccordionTrigger>
            <AccordionContent className="pb-4">
              <div className="space-y-3 pt-1">
                {providersText && (
                  <div className="rounded-xl p-4 backdrop-blur-md bg-brand-surface/80 dark:bg-brand-ink/80 text-brand-ink dark:text-white">
                    <p className="text-sm text-brand-ink/70 dark:text-white/70 whitespace-pre-line">{providersText}</p>
                  </div>
                )}

                {others.map((member, i) => (
                  <ContactCard key={i} member={member} t={t} />
                ))}

                {!IS_MEETING && email && (
                  <ExternalLink
                    href={`mailto:${email}`}
                    className="flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-brand-ink dark:text-white backdrop-blur-md bg-brand-surface/80 dark:bg-brand-ink/80"
                  >
                    <Mail className="h-5 w-5" strokeWidth={1.75} />
                    {email}
                  </ExternalLink>
                )}
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
    </div>
  );
}
