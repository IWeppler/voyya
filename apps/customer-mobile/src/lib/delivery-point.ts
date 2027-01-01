import type { LatLng } from "@pedilo/domain";
import * as Location from "expo-location";

import { withLimit } from "./with-limit";

/** Adentro de una casa el GPS puede no llegar nunca. */
const POSITION_LIMIT_MS = 15_000;
/** Sin mapa nadie ve dónde cayó el punto: más impreciso que esto no sirve para marcar una casa. */
const PRECISE_METERS = 100;

export const isPrecise = (accuracy: number | null, maxMeters = PRECISE_METERS) => accuracy === null || accuracy <= maxMeters;

export async function currentPosition(ask = false): Promise<LatLng | null> {
  if (!(await ensurePermission(ask))) return null;
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: 2 * 60_000 });
    const pos = last ?? (await withLimit(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), POSITION_LIMIT_MS));
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch {
    return null;
  }
}

/**
 * Ubicación de ahora para marcarla sin mapa (ADR 0131): nunca una guardada, y solo si es precisa.
 * `"imprecise"` también es lo que da el permiso de ubicación aproximada.
 */
export async function precisePosition(maxMeters = PRECISE_METERS): Promise<LatLng | "denied" | "imprecise" | "unavailable"> {
  try {
    if (!(await ensurePermission(true))) return "denied";
    const { coords } = await withLimit(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), POSITION_LIMIT_MS);
    if (!isPrecise(coords.accuracy, maxMeters)) return "imprecise";
    return { lat: coords.latitude, lng: coords.longitude };
  } catch {
    return "unavailable";
  }
}

export const hasPermission = async () => (await Location.getForegroundPermissionsAsync().catch(() => null))?.granted ?? false;

/** Pide el permiso solo si ya se puede preguntar (y `ask`, o si todavía no se preguntó nunca). */
export async function ensurePermission(ask: boolean): Promise<boolean> {
  const p = await Location.getForegroundPermissionsAsync();
  if (p.granted) return true;
  if (!p.canAskAgain || (!ask && p.status !== Location.PermissionStatus.UNDETERMINED)) return false;
  return (await Location.requestForegroundPermissionsAsync()).granted;
}
