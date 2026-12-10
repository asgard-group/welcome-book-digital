import { afterEach, describe, expect, it, vi } from "vitest";
import { sendSlackNotification } from "./checkins";

const entry = {
  buildingId: "x", lastName: "Dupont", firstName: "Jeanne", email: "jeanne@example.com", phone: "0600000000",
  arrivalDate: "2027-03-04", arrivalTime: "15:30", requests: "Lit bébé <!channel> & plus", lang: "fr" as const,
  marketing: false, createdAt: 1,
};

afterEach(() => { vi.unstubAllGlobals(); delete process.env.SLACK_WEBHOOK_URL; });

describe("sendSlackNotification", () => {
  it("ne fait rien sans webhook configuré", async () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(await sendSlackNotification(entry, "Halévy")).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it("envoie nom, logement, arrivée et demandes, sans email ni téléphone, et neutralise les mentions", async () => {
    process.env.SLACK_WEBHOOK_URL = "https://hooks.example.test/abc";
    const f = vi.fn().mockResolvedValue({ ok: true }); vi.stubGlobal("fetch", f);
    expect(await sendSlackNotification(entry, "Halévy")).toBe(true);
    const text = JSON.parse(f.mock.calls[0][1].body).text as string;
    expect(text).toContain("Jeanne Dupont");
    expect(text).toContain("Halévy");
    expect(text).toContain("Arrivée : jeudi 4 mars 2027\nHeure d'arrivée : 15:30");
    expect(text).toContain("Lit bébé &lt;!channel&gt; &amp; plus");
    expect(text).not.toContain("jeanne@example.com");
    expect(text).not.toContain("0600000000");
  });

  it("ne plante pas si Slack est injoignable", async () => {
    process.env.SLACK_WEBHOOK_URL = "https://hooks.example.test/abc";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect(await sendSlackNotification(entry, "Halévy")).toBe(false);
  });
});
