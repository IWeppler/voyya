import type { BranchScheduling } from "@pedilo/api-client";
import { leadLabel, MADE_TO_ORDER_MINUTES, scheduleLeavesRoom } from "@pedilo/domain";
import { optionalInt, text } from "@pedilo/web-utils";

/** Cómo recibe pedidos el comercio (ADR 0122): una sola pregunta en lugar de dos casillas. */
export const ORDER_MODES = [
  { id: "NOW", label: "En el momento", hint: "Te piden y lo preparás enseguida." },
  { id: "MADE_TO_ORDER", label: "Solo por encargo", hint: "Te piden con anticipación, para el día que elijan." },
  { id: "BOTH", label: "Las dos cosas", hint: "Pueden pedir para ahora o para otro día." },
] as const;
export type OrderMode = (typeof ORDER_MODES)[number]["id"];

export const orderModeOf = (s: Pick<BranchScheduling, "enabled" | "scheduledOnly">): OrderMode =>
  !s.enabled ? "NOW" : s.scheduledOnly ? "MADE_TO_ORDER" : "BOTH";

/** La anticipación que se propone al elegir. La ya guardada se respeta si va con lo elegido. */
export function suggestedLead(mode: OrderMode, s: BranchScheduling): number {
  if (mode === "MADE_TO_ORDER" && !s.scheduledOnly) return Math.max(MADE_TO_ORDER_MINUTES, s.leadMinutes);
  return s.leadMinutes;
}

const withCurrent = (values: number[], current: number) => [...new Set([...values, current])].sort((a, b) => a - b);

export const leadOptions = (current: number) =>
  withCurrent([60, 120, 240, 720, 1440, 2880, 4320, 7200, 10080], current).map((m) => ({ value: String(m), label: leadLabel(m) }));

/** Hasta cuándo se puede encargar, solo con lo que deja algún día para elegir. */
export const maxDaysOptions = (current: number, lead: number) =>
  withCurrent([3, 7, 14], current)
    .filter((d) => scheduleLeavesRoom(lead, d))
    .map((d) => ({ value: String(d), label: d === 1 ? "1 día" : d === 7 ? "1 semana" : d === 14 ? "2 semanas" : `${d} días` }));

/** El cuerpo de `scheduling` para la API. Los campos que el formulario no tiene quedan como estaban. */
export function schedulingBody(formData: FormData) {
  const mode = text(formData, "orderMode");
  if (mode !== "MADE_TO_ORDER" && mode !== "BOTH") return { enabled: false, scheduledOnly: false };
  const leadMinutes = optionalInt(formData, "leadMinutes") ?? Number.NaN;
  return {
    enabled: true,
    scheduledOnly: mode === "MADE_TO_ORDER",
    leadMinutes,
    maxDays: optionalInt(formData, "maxDays") ?? (scheduleLeavesRoom(leadMinutes, 7) ? 7 : 14),
    ...(formData.has("dayCapacity") && { dayCapacity: optionalInt(formData, "dayCapacity") ?? null }),
    ...(formData.has("slotCapacity") && { slotCapacity: optionalInt(formData, "slotCapacity") ?? null }),
  };
}
