import joroLivingLogo from "@/assets/joro-living-logo.png";
import joroMeetingLogoWhite from "@/assets/joro-meeting-logo-white.png";
import joroMeetingLogoDark from "@/assets/joro-meeting-logo-dark.png";
import { BRAND_NAME, IS_MEETING } from "@/lib/brand";

/**
 * Logo de la marque du site : Jöro Living ou Jöro Meeting (logos du design system Jöro, PNG transparents rognés).
 * `tone` : "light" = blanc (sur photo / fond sombre), "dark" = foncé (sur fond clair). `height` en px.
 */
export function BrandLogo({ height = 30, tone = "light", className = "" }: { height?: number; tone?: "light" | "dark"; className?: string }) {
  if (IS_MEETING) {
    // Les deux versions du logo Meeting existent déjà en blanc et en foncé : aucun filtre à appliquer.
    return (
      <img
        src={tone === "light" ? joroMeetingLogoWhite : joroMeetingLogoDark}
        alt={BRAND_NAME}
        style={{ height }}
        className={`w-auto object-contain ${className}`}
      />
    );
  }
  return (
    <img
      src={joroLivingLogo}
      alt={BRAND_NAME}
      style={{ height }}
      className={`w-auto object-contain ${tone === "light" ? "brightness-0 invert" : "brightness-0 opacity-80"} ${className}`}
    />
  );
}
