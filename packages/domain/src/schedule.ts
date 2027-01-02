/**
 * Horario semanal de una sucursal (SPEC §4.1, §15 business_hours).
 *
 * - `weekday`: 0 = domingo … 6 = sábado (como `Date.getDay()`).
 * - Horas en minutos desde medianoche (0–1440). En la API viajan como "HH:MM".
 * - Si `closesAt <= opensAt`, el rango cruza la medianoche (p. ej. 20:00–01:00).
 */
export interface OpeningRange {
  weekday: number;
  opensAt: number;
  closesAt: number;
}

export const MINUTES_PER_DAY = 1440;

export const WEEKDAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"] as const;

/** "09:30" → 570. "24:00" → 1440. Devuelve null si el formato es inválido. */
export function parseTime(value: string): number | null {
  const match = /^([01]\d|2[0-4]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes <= MINUTES_PER_DAY ? minutes : null;
}

/** 570 → "09:30". */
export function formatTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * ¿Está abierto en este día y minuto (hora LOCAL de la sucursal)?
 * Considera los rangos del día y los que vienen cruzando la medianoche desde el día anterior
 * (p. ej. viernes 20:00–01:00 cubre el sábado de 00:00 a 01:00).
 */
export function isOpenAt(ranges: readonly OpeningRange[], weekday: number, minute: number): boolean {
  const previous = (weekday + 6) % 7;
  return ranges.some((r) => {
    const overnight = r.closesAt <= r.opensAt;
    if (r.weekday === weekday) {
      return overnight ? minute >= r.opensAt : minute >= r.opensAt && minute < r.closesAt;
    }
    return overnight && r.weekday === previous && minute < r.closesAt;
  });
}

/** Día de la semana (0 = domingo) y minuto del día de un instante, en una zona horaria IANA. */
export function localWeekdayMinute(date: Date, timeZone: string): { weekday: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { weekday, minute: Number(get("hour")) * 60 + Number(get("minute")) };
}

export const ScheduleError = {
  INVALID_WEEKDAY: "INVALID_WEEKDAY",
  INVALID_TIME: "INVALID_TIME",
  EMPTY_RANGE: "EMPTY_RANGE",
  OVERLAP: "OVERLAP",
} as const;
export type ScheduleError = (typeof ScheduleError)[keyof typeof ScheduleError];

export interface ScheduleProblem {
  error: ScheduleError;
  index: number;
}

/**
 * Valida un horario semanal completo. Reglas:
 * - día entre 0 y 6, horas entre 0 y 1440;
 * - un rango no puede durar 0 minutos;
 * - los rangos de un mismo día no se superponen (un rango que cruza la medianoche
 *   se considera hasta el final de ese día para este chequeo).
 */
export function validateSchedule(ranges: readonly OpeningRange[]): ScheduleProblem[] {
  const problems: ScheduleProblem[] = [];
  const valid: Array<{ index: number; weekday: number; start: number; end: number }> = [];

  ranges.forEach((r, index) => {
    if (!Number.isInteger(r.weekday) || r.weekday < 0 || r.weekday > 6) {
      problems.push({ error: ScheduleError.INVALID_WEEKDAY, index });
      return;
    }
    const inDay = (m: number) => Number.isInteger(m) && m >= 0 && m <= MINUTES_PER_DAY;
    if (!inDay(r.opensAt) || !inDay(r.closesAt)) {
      problems.push({ error: ScheduleError.INVALID_TIME, index });
      return;
    }
    if (r.opensAt === r.closesAt || (r.opensAt === MINUTES_PER_DAY && r.closesAt === 0)) {
      problems.push({ error: ScheduleError.EMPTY_RANGE, index });
      return;
    }
    const end = r.closesAt > r.opensAt ? r.closesAt : MINUTES_PER_DAY;
    valid.push({ index, weekday: r.weekday, start: r.opensAt, end });
  });

  const byDay = new Map<number, typeof valid>();
  for (const v of valid) byDay.set(v.weekday, [...(byDay.get(v.weekday) ?? []), v]);
  for (const list of byDay.values()) {
    const sorted = [...list].sort((a, b) => a.start - b.start);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]!;
      const cur = sorted[i]!;
      if (cur.start < prev.end) problems.push({ error: ScheduleError.OVERLAP, index: cur.index });
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------
// Pedidos programados (SPEC §7.1, ADR 0011)
// ---------------------------------------------------------------------------

/** Duración de cada franja horaria para programar pedidos. */
export const SLOT_MINUTES = 30;

/** Límites de la configuración (ADR 0122). La anticipación va de 15 minutos a 7 días. */
export const SCHEDULE_LIMITS = { minLeadMinutes: 15, maxLeadMinutes: 7 * MINUTES_PER_DAY, maxDays: 14 } as const;

/** Desde esta anticipación es un encargo: el comercio lo prepara de un día para otro. */
export const MADE_TO_ORDER_MINUTES = MINUTES_PER_DAY;

/** «90 min», «2 h», «72 h», «5 días». */
export function leadLabel(minutes: number): string {
  if (minutes < 60 || minutes % 60 !== 0) return `${minutes} min`;
  if (minutes > 3 * MINUTES_PER_DAY && minutes % MINUTES_PER_DAY === 0) return `${minutes / MINUTES_PER_DAY} días`;
  return `${minutes / 60} h`;
}

/** El máximo de días tiene que dejar al menos un día para elegir después de la anticipación. */
export function scheduleLeavesRoom(leadMinutes: number, maxDays: number): boolean {
  return maxDays * MINUTES_PER_DAY > leadMinutes && (leadMinutes < MINUTES_PER_DAY || maxDays * MINUTES_PER_DAY >= leadMinutes + MINUTES_PER_DAY);
}

/** Cuánto tiene el comercio para responder un programado (ADR 0122). Se estira si estuvo cerrado. */
export const SCHEDULED_ACCEPT_MAX_MINUTES = 12 * 60;

/** Un programado no vence antes de que el local haya estado abierto todo esto (ADR 0143). */
export const SCHEDULED_ACCEPT_OPEN_MINUTES = 2 * 60;
/** Aunque esté cerrado varios días, el cliente no espera más que esto. */
export const SCHEDULED_ACCEPT_LIMIT_MINUTES = 48 * 60;

/** Horario y cierres de una sucursal. */
export interface BranchCalendar {
  ranges: readonly OpeningRange[];
  closures: readonly ClosurePeriod[];
  timeZone: string;
}

const CALENDAR_STEP_MS = 15 * 60_000;

/** El momento en que el local lleva `minutes` abierto, contando desde `from`. null si no llega antes de `until`. */
export function afterOpenMinutes(calendar: BranchCalendar, from: Date, minutes: number, until: Date): Date | null {
  let open = 0;
  // En cuartos de hora en punto: los horarios se cargan así.
  for (let t = Math.ceil(from.getTime() / CALENDAR_STEP_MS) * CALENDAR_STEP_MS; t < until.getTime(); t += CALENDAR_STEP_MS) {
    if (!isOpenAtInstant(calendar.ranges, calendar.closures, calendar.timeZone, new Date(t))) continue;
    open += CALENDAR_STEP_MS / 60_000;
    if (open >= minutes) return new Date(t + CALENDAR_STEP_MS);
  }
  return null;
}

/**
 * Hasta cuándo se puede responder un programado: 12 horas, o las que hagan falta para que el local haya
 * estado abierto 2, sin pasar de 48. Así uno que entra a la noche, o antes de un día cerrado, no vence sin que nadie lo vea.
 * El tope es `latest` (un rato antes de la franja).
 */
export function scheduledAcceptDeadline(calendar: BranchCalendar, now: Date, latest: Date): Date {
  const base = now.getTime() + SCHEDULED_ACCEPT_MAX_MINUTES * 60_000;
  const limit = new Date(Math.min(latest.getTime(), now.getTime() + SCHEDULED_ACCEPT_LIMIT_MINUTES * 60_000));
  const seen = afterOpenMinutes(calendar, now, SCHEDULED_ACCEPT_OPEN_MINUTES, limit) ?? limit;
  return new Date(Math.min(limit.getTime(), Math.max(base, seen.getTime())));
}

const URGENT_EVERY_MS = 2 * 60_000;

/** Cuándo insistir con un pedido del momento sin responder (ADR 0143): cada 2 minutos, hasta 2 antes de que venza. */
export function urgentReminders(now: Date, deadline: Date): Date[] {
  const count = Math.max(0, Math.floor((deadline.getTime() - now.getTime()) / URGENT_EVERY_MS) - 1);
  return Array.from({ length: count }, (_, i) => new Date(now.getTime() + (i + 1) * URGENT_EVERY_MS));
}

const REMINDER_OFFSETS = [30, 120, 360];
/** El último aviso, con tiempo para responder. */
const LAST_CALL_MINUTES = 60;
const QUIET_FROM = 22 * 60;
const QUIET_TO = 8 * 60;

/**
 * Cuándo insistirle al comercio con un programado sin responder: a los 30 minutos, a las 2 y a las 6
 * horas, al abrir si estaba cerrado y una hora antes de que venza. Los que caen de noche (22 a 8, hora
 * local) con el local cerrado pasan a las 8. Nunca después del plazo.
 */
export function unansweredReminders(now: Date, deadline: Date, calendar: BranchCalendar): Date[] {
  const { ranges, closures, timeZone } = calendar;
  const isOpen = (at: Date) => isOpenAtInstant(ranges, closures, timeZone, at);
  const daytime = (time: number) => {
    const at = new Date(time);
    const { minute } = localWeekdayMinute(at, timeZone);
    const quiet = (minute >= QUIET_FROM || minute < QUIET_TO) && !isOpen(at);
    return time + (quiet ? (QUIET_TO - minute + MINUTES_PER_DAY) % MINUTES_PER_DAY : 0) * 60_000;
  };
  const opening = isOpen(now) ? null : afterOpenMinutes(calendar, now, 1, deadline);
  const times = [
    ...REMINDER_OFFSETS.map((offset) => daytime(now.getTime() + offset * 60_000)),
    ...(opening ? [opening.getTime() - CALENDAR_STEP_MS] : []),
    daytime(deadline.getTime() - LAST_CALL_MINUTES * 60_000),
  ]
    .filter((t) => t > now.getTime() && t <= deadline.getTime() - 10 * 60_000)
    .sort((a, b) => a - b);
  // Dos casi juntos (los de la noche que pasan a las 8, o el de apertura) son un solo aviso.
  return times.filter((t, i) => i === 0 || t - times[i - 1]! >= 20 * 60_000).map((t) => new Date(t));
}

export interface SchedulingRules {
  /** Anticipación mínima: no se puede programar para antes de ahora + esto (fecha de corte). */
  leadMinutes: number;
  /** Hasta cuántos días adelante se puede programar. */
  maxDays: number;
  /** Cierres excepcionales: esos días no hay franjas. */
  closures?: readonly ClosurePeriod[];
}

/**
 * Franjas en las que se puede programar un pedido, en orden. Cada franja empieza en un múltiplo
 * de 30 minutos de la hora LOCAL de la sucursal y tiene que caer entera dentro del horario
 * (abierto al empezar y en su último minuto).
 */
export function scheduleSlots(
  ranges: readonly OpeningRange[],
  timeZone: string,
  now: Date,
  rules: SchedulingRules,
): Date[] {
  const minuteMs = 60_000;
  const earliest = new Date(Math.ceil((now.getTime() + rules.leadMinutes * minuteMs) / minuteMs) * minuteMs);
  const { minute } = localWeekdayMinute(earliest, timeZone);
  const first = earliest.getTime() + ((SLOT_MINUTES - (minute % SLOT_MINUTES)) % SLOT_MINUTES) * minuteMs;
  const last = now.getTime() + rules.maxDays * MINUTES_PER_DAY * minuteMs;

  const slots: Date[] = [];
  for (let t = first; t <= last; t += SLOT_MINUTES * minuteMs) {
    const start = localWeekdayMinute(new Date(t), timeZone);
    const end = localWeekdayMinute(new Date(t + (SLOT_MINUTES - 1) * minuteMs), timeZone);
    const closed =
      rules.closures?.length &&
      (closureOn(rules.closures, localDateKey(new Date(t), timeZone)) ||
        closureOn(rules.closures, localDateKey(new Date(t + (SLOT_MINUTES - 1) * minuteMs), timeZone)));
    if (!closed && isOpenAt(ranges, start.weekday, start.minute) && isOpenAt(ranges, end.weekday, end.minute)) {
      slots.push(new Date(t));
    }
  }
  return slots;
}

/** ¿`slot` es una de las franjas válidas ahora? (horario, anticipación, máximo de días y alineación). */
export function isSchedulableSlot(
  ranges: readonly OpeningRange[],
  timeZone: string,
  now: Date,
  rules: SchedulingRules,
  slot: Date,
): boolean {
  return scheduleSlots(ranges, timeZone, now, rules).some((s) => s.getTime() === slot.getTime());
}

// ---------------------------------------------------------------------------
// Cierres excepcionales (SPEC §15 special_hours, ADR 0018)
// ---------------------------------------------------------------------------

/** Días completos de cierre (feriados, vacaciones), en la fecha LOCAL de la sucursal. Inclusive. */
export interface ClosurePeriod {
  /** "YYYY-MM-DD" */
  startsOn: string;
  /** "YYYY-MM-DD", igual o posterior a startsOn. */
  endsOn: string;
}

/** Máximo de días de un cierre (para no cerrar un comercio "para siempre" por error). */
export const MAX_CLOSURE_DAYS = 60;

const dateKeyFormats = new Map<string, Intl.DateTimeFormat>();

/** Fecha local "YYYY-MM-DD" de un instante en una zona horaria IANA. */
export function localDateKey(date: Date, timeZone: string): string {
  let format = dateKeyFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    dateKeyFormats.set(timeZone, format);
  }
  return format.format(date);
}

/** El cierre que cubre esa fecha local, si hay. Las fechas "YYYY-MM-DD" se comparan como texto. */
export function closureOn<C extends ClosurePeriod>(closures: readonly C[], dateKey: string): C | undefined {
  return closures.find((c) => c.startsOn <= dateKey && dateKey <= c.endsOn);
}

/** ¿Está abierta en este instante, contando el horario semanal y los cierres excepcionales? */
export function isOpenAtInstant(
  ranges: readonly OpeningRange[],
  closures: readonly ClosurePeriod[],
  timeZone: string,
  date: Date,
): boolean {
  if (closureOn(closures, localDateKey(date, timeZone))) return false;
  const { weekday, minute } = localWeekdayMinute(date, timeZone);
  return isOpenAt(ranges, weekday, minute);
}

export const ClosureError = {
  INVALID_DATE: "INVALID_DATE",
  ENDS_BEFORE_START: "ENDS_BEFORE_START",
  TOO_LONG: "TOO_LONG",
  IN_THE_PAST: "IN_THE_PAST",
} as const;
export type ClosureError = (typeof ClosureError)[keyof typeof ClosureError];

/** Valida un cierre nuevo respecto de "hoy" (fecha local). */
export function validateClosure(c: ClosurePeriod, todayKey: string): ClosureError | null {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const valid = (s: string) => re.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
  if (!valid(c.startsOn) || !valid(c.endsOn)) return ClosureError.INVALID_DATE;
  if (c.endsOn < c.startsOn) return ClosureError.ENDS_BEFORE_START;
  if (c.endsOn < todayKey) return ClosureError.IN_THE_PAST;
  const days = (Date.parse(`${c.endsOn}T00:00:00Z`) - Date.parse(`${c.startsOn}T00:00:00Z`)) / 86_400_000 + 1;
  if (days > MAX_CLOSURE_DAYS) return ClosureError.TOO_LONG;
  return null;
}

/** Próxima apertura en hora local: «en cuántos días» (0 = hoy), qué día y a qué hora. */
export interface NextOpening {
  inDays: number;
  weekday: number;
  time: string;
}

/**
 * Cuándo vuelve a abrir, para mostrar «Abre 20:00» en un comercio cerrado (ADR 0029). Mira los
 * próximos `maxDays` días, saltea los cierres excepcionales y devuelve la hora local (sin pasar a
 * UTC: el cliente arma «hoy», «mañana» o el día). `null` si no abre en ese plazo.
 */
export function nextOpening(
  ranges: readonly OpeningRange[],
  closures: readonly ClosurePeriod[],
  timeZone: string,
  date: Date,
  maxDays = 7,
): NextOpening | null {
  const { weekday, minute } = localWeekdayMinute(date, timeZone);
  for (let d = 0; d <= maxDays; d++) {
    const day = (weekday + d) % 7;
    if (closureOn(closures, localDateKey(new Date(date.getTime() + d * 86_400_000), timeZone))) continue;
    const opens = ranges
      .filter((r) => r.weekday === day && (d > 0 || r.opensAt > minute))
      .map((r) => r.opensAt)
      .sort((a, b) => a - b);
    if (opens.length > 0) return { inDays: d, weekday: day, time: formatTime(opens[0]!) };
  }
  return null;
}

/**
 * Hasta qué hora está abierto, en hora local («Abierto hasta las 00:00»). Une los tramos que se
 * tocan (11:00–15:00 y 15:00–24:00) y los que cruzan la medianoche. `null` si ahora está cerrado o si
 * abre sin cortes toda la semana (no hay hora que mostrar). No mira los cierres excepcionales.
 */
export function openUntil(ranges: readonly OpeningRange[], timeZone: string, date: Date): string | null {
  const { weekday, minute } = localWeekdayMinute(date, timeZone);
  let t = minute;
  if (!isOpenAt(ranges, weekday, minute)) return null;
  while (t - minute <= 7 * MINUTES_PER_DAY) {
    const day = Math.floor(t / MINUTES_PER_DAY);
    const m = t % MINUTES_PER_DAY;
    const wd = (weekday + day) % 7;
    const previous = (wd + 6) % 7;
    const ends = ranges.flatMap((r) => {
      const overnight = r.closesAt <= r.opensAt;
      if (r.weekday === wd) {
        if (overnight) return m >= r.opensAt ? [(day + 1) * MINUTES_PER_DAY + r.closesAt] : [];
        return m >= r.opensAt && m < r.closesAt ? [day * MINUTES_PER_DAY + r.closesAt] : [];
      }
      return overnight && r.weekday === previous && m < r.closesAt ? [day * MINUTES_PER_DAY + r.closesAt] : [];
    });
    if (ends.length === 0) return null;
    t = Math.max(...ends);
    const nextDay = Math.floor(t / MINUTES_PER_DAY);
    if (!isOpenAt(ranges, (weekday + nextDay) % 7, t % MINUTES_PER_DAY)) return formatTime(t % MINUTES_PER_DAY);
  }
  return null;
}
