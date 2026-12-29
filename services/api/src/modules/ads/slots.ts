/** Cupo de la publicidad: cuántos lugares se usan a la vez, no cuántos se venden en el período. */

export interface AdDates {
  startsAt: Date;
  endsAt: Date;
}

/** Lo máximo que coincide en un mismo momento dentro de esas fechas. Terminar justo cuando otro empieza no es coincidir. */
export function peakOverlap(taken: readonly AdDates[], { startsAt, endsAt }: AdDates): number {
  const inside = taken.filter((t) => t.startsAt < endsAt && t.endsAt > startsAt);
  // El máximo siempre se da cuando empieza alguno (o al principio del período).
  const moments = [startsAt, ...inside.map((t) => t.startsAt).filter((d) => d > startsAt)];
  return Math.max(...moments.map((at) => inside.filter((t) => t.startsAt <= at && t.endsAt > at).length));
}

/** Desde cuándo entra otro de la misma duración: siempre hay lugar cuando termina el último. */
export function nextFreeStart(taken: readonly AdDates[], wanted: AdDates, max: number): Date {
  const duration = wanted.endsAt.getTime() - wanted.startsAt.getTime();
  const starts = [wanted.startsAt, ...taken.map((t) => t.endsAt).filter((d) => d > wanted.startsAt)].sort((a, z) => a.getTime() - z.getTime());
  return starts.find((startsAt) => peakOverlap(taken, { startsAt, endsAt: new Date(startsAt.getTime() + duration) }) < max) ?? starts.at(-1)!;
}
