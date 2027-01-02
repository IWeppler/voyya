/** Edad para ver y comprar productos +18 (spec 001). Las fechas de nacimiento van como «AAAA-MM-DD». */
export const ADULT_AGE = 18;
const MAX_AGE = 120;

/** La leyenda que la app agrega a toda promoción de alcohol. */
export const ALCOHOL_LEGEND = "Beber con moderación. Prohibida su venta a menores de 18 años.";

/** El día de hoy en la Argentina: cumple 18 a la medianoche de acá, no a la de Londres. */
const today = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(now);
const yearsAfter = (date: string, years: number) => `${String(Number(date.slice(0, 4)) + years).padStart(4, "0")}${date.slice(4)}`;

/** Una fecha que existe, que ya pasó y de alguien que puede estar vivo. */
export function isBirthDate(date: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return false;
  return date <= today(now) && yearsAfter(date, MAX_AGE) > today(now);
}

/** Mayor de edad desde el día del cumpleaños. Sin fecha, no. */
export const isAdult = (birthDate: string | null | undefined, now = new Date()): boolean =>
  Boolean(birthDate) && isBirthDate(birthDate!, now) && yearsAfter(birthDate!, ADULT_AGE) <= today(now);

/** «5/3/1990» → «1990-03-05». null si no es una fecha de nacimiento posible. */
export function parseBirthDate(text: string, now = new Date()): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const date = `${match[3]}-${match[2]!.padStart(2, "0")}-${match[1]!.padStart(2, "0")}`;
  return isBirthDate(date, now) ? date : null;
}

/** Pone las barras mientras se escribe: «05031990» → «05/03/1990». */
export function maskBirthDate(text: string): string {
  const d = text.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join("/");
}
