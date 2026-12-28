import { describe, expect, it } from "vitest";

import { CAMPAIGN_TEMPLATES, campaignPhase, campaignShowsNow, currentDaypart, easterSunday, occasionsFor } from "./campaigns";

const base = { startsAt: new Date("2027-02-12T03:00:00Z"), endsAt: new Date("2027-02-15T03:00:00Z"), dailyFromMinute: null, dailyToMinute: null, weekdays: [], paused: false };

describe("campañas (ADR 0104)", () => {
  it("programada, activa, pausada y terminada", () => {
    expect(campaignPhase(base, new Date("2027-02-11T12:00:00Z"))).toBe("SCHEDULED");
    expect(campaignPhase(base, new Date("2027-02-13T12:00:00Z"))).toBe("LIVE");
    expect(campaignPhase({ ...base, paused: true }, new Date("2027-02-13T12:00:00Z"))).toBe("PAUSED");
    expect(campaignPhase({ ...base, paused: true }, new Date("2027-02-16T12:00:00Z"))).toBe("ENDED");
  });

  it("la franja diaria y los días, también cruzando la medianoche", () => {
    const evening = { ...base, dailyFromMinute: 17 * 60, dailyToMinute: 23 * 60 + 59 };
    expect(campaignShowsNow(evening, { weekday: 6, minute: 20 * 60 })).toBe(true);
    expect(campaignShowsNow(evening, { weekday: 6, minute: 9 * 60 })).toBe(false);
    const night = { ...base, dailyFromMinute: 20 * 60, dailyToMinute: 2 * 60, weekdays: [6] };
    expect(campaignShowsNow(night, { weekday: 6, minute: 22 * 60 })).toBe(true);
    // 1 de la mañana del domingo: sigue siendo la noche del sábado.
    expect(campaignShowsNow(night, { weekday: 0, minute: 60 })).toBe(true);
    expect(campaignShowsNow(night, { weekday: 0, minute: 22 * 60 })).toBe(false);
  });

  it("el momento del día y sus títulos de fin de semana", () => {
    expect(currentDaypart({ weekday: 2, minute: 8 * 60 })?.title).toBe("Arrancá bien el día");
    expect(currentDaypart({ weekday: 2, minute: 12 * 60 })?.title).toBe("¿Qué almorzamos hoy?");
    expect(currentDaypart({ weekday: 0, minute: 12 * 60 })?.title).toBe("Domingo sin cocinar");
    expect(currentDaypart({ weekday: 2, minute: 17 * 60 })?.title).toBe("Algo rico para la merienda");
    expect(currentDaypart({ weekday: 2, minute: 21 * 60 })?.title).toBe("La cena está resuelta");
    expect(currentDaypart({ weekday: 5, minute: 21 * 60 })?.title).toBe("El finde se disfruta");
    // 0:30 del domingo: la cena del sábado.
    expect(currentDaypart({ weekday: 0, minute: 30 })?.title).toBe("El finde se disfruta");
    expect(currentDaypart({ weekday: 2, minute: 3 * 60 })).toBeNull();
  });

  it("títulos con motivo: solo en su fecha o su clima (ADR 0120)", () => {
    const keys = (...args: Parameters<typeof occasionsFor>) => occasionsFor(...args).map((o) => o.key);
    const mild = { temperatureC: 24, raining: false };
    expect(keys("LUNCH", { month: 8, day: 12 }, mild)).toEqual([]);
    expect(keys("LUNCH", { month: 8, day: 12 }, null)).toEqual([]);
    expect(keys("LUNCH", { month: 7, day: 9 }, { temperatureC: 6, raining: true })).toEqual(["patria", "frio"]);
    expect(keys("DINNER", { month: 5, day: 25 }, null)).toEqual(["patria"]);
    expect(keys("DINNER", { month: 8, day: 29 }, null)).toEqual(["noquis"]);
    expect(keys("SNACK", { month: 8, day: 12 }, { temperatureC: 18, raining: true })).toEqual(["lluvia"]);
    expect(keys("SNACK", { month: 1, day: 12 }, { temperatureC: 34, raining: false })).toEqual(["calor"]);
    // Con 38° al mediodía nadie almuerza helado.
    expect(keys("LUNCH", { month: 1, day: 12 }, { temperatureC: 38, raining: false })).toEqual([]);
    expect(keys("DINNER", { month: 2, day: 14 }, mild)).toEqual(["san-valentin"]);
  });

  it("Pascua y Semana Santa", () => {
    expect(easterSunday(2026)).toEqual({ month: 4, day: 5 });
    expect(easterSunday(2027)).toEqual({ month: 3, day: 28 });
    const holy = CAMPAIGN_TEMPLATES.find((t) => t.key === "semana-santa")!.dates!(2027);
    expect(holy).toEqual({ from: { month: 3, day: 25 }, to: { month: 3, day: 28 } });
  });
});
