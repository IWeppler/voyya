import { nextOpening, type OpeningRange, openUntil, parseTime, WEEKDAY_NAMES } from "@pedilo/domain";

interface Hours {
  hours: ReadonlyArray<{ weekday: number; opensAt: string; closesAt: string }>;
  closures: ReadonlyArray<{ startsOn: string; endsOn: string; reason: string }>;
  timezone: string;
}

const ranges = (b: Hours): OpeningRange[] => b.hours.map((h) => ({ weekday: h.weekday, opensAt: parseTime(h.opensAt) ?? 0, closesAt: parseTime(h.closesAt) ?? 0 }));

export const closesAt = (b: Hours, now = new Date()) => openUntil(ranges(b), b.timezone, now);
export const opensNext = (b: Hours, now = new Date()) => nextOpening(ranges(b), [...b.closures], b.timezone, now);

/** «Martes a domingo · 19:30 a 00:00», de lunes a domingo, juntando los días iguales. */
export function weekLines(b: Hours): Array<{ days: string; times: string }> {
  const week = [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({
    name: WEEKDAY_NAMES[weekday]!,
    times:
      b.hours
        .filter((h) => h.weekday === weekday)
        .sort((x, y) => x.opensAt.localeCompare(y.opensAt))
        .map((h) => `${h.opensAt} a ${h.closesAt === "24:00" ? "00:00" : h.closesAt}`)
        .join(" y ") || "Cerrado",
  }));
  const groups: Array<{ first: string; last: string; times: string }> = [];
  for (const { name, times } of week) {
    const previous = groups.at(-1);
    if (previous?.times === times) previous.last = name;
    else groups.push({ first: name, last: name, times });
  }
  return groups.map((g) => ({ days: g.first === g.last ? g.first : `${g.first} a ${g.last.toLowerCase()}`, times: g.times }));
}
