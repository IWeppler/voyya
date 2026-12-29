import { describe, expect, it } from "vitest";

import { etaLabel } from "./eta";
import { leadLabel, scheduleLeavesRoom, unansweredReminders } from "./schedule";

const TZ = "America/Argentina/Cordoba";
const iso = (dates: Date[]) => dates.map((d) => d.toISOString());

describe("por encargo (ADR 0122)", () => {
  it("anticipación en palabras", () => {
    expect([45, 90, 120, 1440, 4320, 7200, 10080].map(leadLabel)).toEqual(["45 min", "90 min", "2 h", "24 h", "72 h", "5 días", "7 días"]);
  });

  it("la anticipación tiene que dejar algún día para elegir", () => {
    expect(scheduleLeavesRoom(60, 1)).toBe(true);
    expect(scheduleLeavesRoom(4320, 3)).toBe(false);
    expect(scheduleLeavesRoom(4320, 4)).toBe(true);
    expect(scheduleLeavesRoom(10080, 14)).toBe(true);
  });

  it("insiste a los 30 min, a las 2 h y a las 6 h", () => {
    const now = new Date("2026-12-29T13:00:00Z"); // 10:00 local
    expect(iso(unansweredReminders(now, new Date("2026-12-30T01:00:00Z"), TZ))).toEqual([
      "2026-12-29T13:30:00.000Z",
      "2026-12-29T15:00:00.000Z",
      "2026-12-29T19:00:00.000Z",
    ]);
  });

  it("de noche no suena: queda un solo aviso a las 8", () => {
    const now = new Date("2026-12-30T01:45:30Z"); // 22:45 local
    const [only, ...rest] = unansweredReminders(now, new Date("2026-12-30T13:45:30Z"), TZ);
    expect(rest).toEqual([]);
    expect(only!.toISOString().slice(0, 16)).toBe("2026-12-30T11:00");
  });

  it("nunca después del plazo", () => {
    const now = new Date("2026-12-29T13:00:00Z");
    expect(iso(unansweredReminders(now, new Date("2026-12-29T14:00:00Z"), TZ))).toEqual(["2026-12-29T13:30:00.000Z"]);
  });

  it("solo por encargo no promete minutos", () => {
    const m = { prepMinutes: 20, acceptsDelivery: true };
    expect(etaLabel({ ...m, scheduledOnly: true, scheduleLeadMinutes: 4320 })).toBe("Con 72 h de anticipación");
    expect(etaLabel({ ...m, scheduledOnly: true })).toBe("Elegís el día");
    expect(etaLabel({ ...m, scheduledOnly: false, scheduleLeadMinutes: null })).toBe("30–40 min");
  });
});
