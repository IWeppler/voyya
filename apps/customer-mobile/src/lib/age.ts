import { isAdult } from "@pedilo/domain";
import { useSyncExternalStore } from "react";

import { kv } from "./storage";

/**
 * Edad para ver productos +18 (spec 001). Con cuenta, la fecha vive en el perfil; sin cuenta, en este
 * celular, hasta que ingrese y pase a la cuenta. Se carga una vez: corregirla es de soporte.
 */
export type AgeStatus = "loading" | "unknown" | "adult" | "minor";

/** `profile`: undefined = todavía no llegó; null = entró y no completó el registro. */
export function ageStatus(
  { signedIn, profile, device }: { signedIn: boolean; profile: { birthDate?: string | null } | null | undefined; device: string | null | undefined },
  now = new Date(),
): AgeStatus {
  // La cuenta manda sobre lo que haya en el celular: puede ser de otra persona.
  if (signedIn && profile === undefined) return "loading";
  const birthDate = (signedIn && profile?.birthDate) || device;
  if (birthDate) return isAdult(birthDate, now) ? "adult" : "minor";
  return device === undefined ? "loading" : "unknown";
}

const KEY = "voyya:birth-date";
/** undefined = todavía no se leyó. */
let device: string | null | undefined;
const listeners = new Set<() => void>();
const change = (next: string | null) => {
  device = next;
  listeners.forEach((l) => l());
};
void kv
  .get(KEY)
  .catch(() => null)
  .then((saved) => {
    if (device === undefined) change(saved);
  });

export async function setDeviceBirthDate(next: string | null): Promise<void> {
  change(next);
  await (next ? kv.set(KEY, next) : kv.remove(KEY)).catch(() => undefined);
}

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
};
export const useDeviceBirthDate = () => useSyncExternalStore(subscribe, () => device, () => undefined);
