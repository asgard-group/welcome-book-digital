import { describe, expect, it } from "vitest";
import { defaultWelcomeSubtitle, menuKeysFor } from "./brand";

describe("marque du site", () => {
  it("Living garde toutes les rubriques, dans l'ordre d'origine", () => {
    expect(menuKeysFor("living")).toEqual(["checkin", "checkout", "facilities", "services", "explore", "info"]);
  });

  it("Meeting a un état des lieux, mais ni Check-in/out ni « Découvrir les environs »", () => {
    const keys = menuKeysFor("meeting");
    expect(keys).toEqual(["checkin", "inventory", "facilities", "services", "info"]);
    expect(keys).not.toContain("checkout");
    expect(keys).not.toContain("explore");
  });

  it("Living n'a pas d'état des lieux", () => {
    expect(menuKeysFor("living")).not.toContain("inventory");
  });

  it("le sous-titre par défaut de Meeting est l'adresse du lieu, jamais celle de Haussmann", () => {
    expect(defaultWelcomeSubtitle("meeting", "52 rue des Tournelles, 75003 Paris")).toBe("52 rue des Tournelles, 75003 Paris");
    expect(defaultWelcomeSubtitle("meeting")).toBe("");
    expect(defaultWelcomeSubtitle("living")).toContain("Haussmann");
  });
});
