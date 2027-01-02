import { describe, expect, it } from "vitest";

import { etaLabel } from "./eta";
import { type BranchCalendar, leadLabel, scheduledAcceptDeadline, scheduleLeavesRoom, unansweredReminders, urgentReminders } from "./schedule";

const TZ = "America/Argentina/Cordoba";
/** Lunes a sábado de 9 a 13 y de 17 a 21; domingo cerrado. */
const shop: BranchCalendar = {
  timeZone: TZ,
  closures: [],
  ranges: [1, 2, 3, 4, 5, 6].flatMap((weekday) => [
    { weekday, opensAt: 9 * 60, closesAt: 13 * 60 },
    { weekday, opensAt: 17 * 60, closesAt: 21 * 60 },
  ]),
};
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

  it("insiste a los 30 min, a las 2 h, a las 6 h y una hora antes de vencer", () => {
    const now = new Date("2026-12-29T13:00:00Z"); // 10:00 local
    expect(iso(unansweredReminders(now, new Date("2026-12-30T01:00:00Z"), shop))).toEqual([
      "2026-12-29T13:30:00.000Z",
      "2026-12-29T15:00:00.000Z",
      "2026-12-29T19:00:00.000Z",
      "2026-12-30T00:00:00.000Z",
    ]);
  });

  it("de noche no suena: a las 8, al abrir y una hora antes de vencer", () => {
    const now = new Date("2026-12-30T01:45:30Z"); // martes 22:45 local
    const reminders = unansweredReminders(now, new Date("2026-12-30T15:00:30Z"), shop);
    expect(reminders.map((d) => d.toISOString().slice(0, 16))).toEqual(["2026-12-30T11:00", "2026-12-30T12:00", "2026-12-30T14:00"]);
  });

  it("si de noche está abierto, suena", () => {
    const bar: BranchCalendar = { ...shop, ranges: [{ weekday: 2, opensAt: 20 * 60, closesAt: 3 * 60 }] };
    const now = new Date("2026-12-30T01:45:00Z");
    expect(iso(unansweredReminders(now, new Date("2026-12-30T13:45:00Z"), bar))[0]).toBe("2026-12-30T02:15:00.000Z");
  });

  it("el plazo de un encargo: 12 h, o 2 h de local abierto si estuvo cerrado", () => {
    const far = new Date("2027-01-15T15:00:00Z");
    const deadline = (now: string, latest = far) => scheduledAcceptDeadline(shop, new Date(now), latest).toISOString();
    // Martes 10:00: 12 h.
    expect(deadline("2026-12-29T13:00:00Z")).toBe("2026-12-30T01:00:00.000Z");
    // Martes 21:00, recién cerrado: no vence a las 9, cuando abre, sino a las 11.
    expect(deadline("2026-12-30T00:00:00Z")).toBe("2026-12-30T14:00:00.000Z");
    // Sábado 21:00: el domingo no abre, así que lunes a las 11.
    expect(deadline("2027-01-03T00:00:00Z")).toBe("2027-01-04T14:00:00.000Z");
    // Nunca después del tope de la franja.
    expect(deadline("2026-12-30T00:00:00Z", new Date("2026-12-30T12:30:00Z"))).toBe("2026-12-30T12:30:00.000Z");
    // Cerrado muchos días, o sin horario cargado: 48 h.
    expect(scheduledAcceptDeadline({ ...shop, ranges: [] }, new Date("2026-12-29T13:00:00Z"), far)).toEqual(new Date("2026-12-31T13:00:00Z"));
  });

  it("del momento: insiste a los 2, 5, 10 y 20 minutos, nunca al final", () => {
    const now = new Date("2026-12-29T13:00:00Z");
    const at = (min: number) => new Date(now.getTime() + min * 60_000);
    expect(urgentReminders(now, at(30))).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28].map(at));
    expect(urgentReminders(now, at(5))).toEqual([at(2)]);
    expect(urgentReminders(now, at(2))).toEqual([]);
    expect(urgentReminders(now, at(-1))).toEqual([]);
  });

  it("nunca después del plazo", () => {
    const now = new Date("2026-12-29T13:00:00Z");
    expect(iso(unansweredReminders(now, new Date("2026-12-29T14:00:00Z"), shop))).toEqual(["2026-12-29T13:30:00.000Z"]);
  });

  it("solo por encargo no promete minutos", () => {
    const m = { prepMinutes: 20, acceptsDelivery: true };
    expect(etaLabel({ ...m, scheduledOnly: true, scheduleLeadMinutes: 4320 })).toBe("Con 72 h de anticipación");
    expect(etaLabel({ ...m, scheduledOnly: true })).toBe("Elegís el día");
    expect(etaLabel({ ...m, scheduledOnly: false, scheduleLeadMinutes: null })).toBe("30–40 min");
  });
});
