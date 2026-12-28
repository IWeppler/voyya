import type { Weather } from "@pedilo/domain";

/**
 * El clima de cada ciudad para los títulos del inicio (ADR 0120), de MET Norway: gratis, también para uso
 * comercial, con atribución. Pide identificarse con el sitio (`WEATHER_USER_AGENT`); sin eso queda apagado.
 * Nunca hace esperar ni falla: devuelve lo último que sabe y lo actualiza aparte.
 */
const PLACES: Record<string, { lat: number; lon: number }> = { tostado: { lat: -29.232, lon: -61.769 } };
const REFRESH_MS = 30 * 60_000;
/** Más viejo que esto, mejor el título de siempre. */
const STALE_MS = 2 * 3_600_000;
const RAIN_MM = 0.3;

interface Forecast {
  properties: { timeseries: { time: string; data: { instant: { details: { air_temperature?: number } }; next_1_hours?: { details?: { precipitation_amount?: number } } } }[] };
}

/** La hora del pronóstico que corresponde a `now`. */
export function weatherAt(forecast: Forecast, now: Date): Weather | null {
  const hour = forecast.properties.timeseries.filter((t) => new Date(t.time) <= now).at(-1) ?? forecast.properties.timeseries[0];
  const temperatureC = hour?.data.instant.details.air_temperature;
  if (temperatureC === undefined) return null;
  return { temperatureC, raining: (hour!.data.next_1_hours?.details?.precipitation_amount ?? 0) >= RAIN_MM };
}

let agent: string | null = null;
const known = new Map<string, { forecast: Forecast | null; at: number; nextTry: number }>();

export function initWeather(userAgent: string | null): void {
  agent = userAgent;
}

export function currentWeather(citySlug: string, now = new Date()): Weather | null {
  const place = PLACES[citySlug];
  if (!agent || !place) return null;
  const entry = known.get(citySlug) ?? { forecast: null, at: 0, nextTry: 0 };
  known.set(citySlug, entry);
  if (now.getTime() >= entry.nextTry) {
    entry.nextTry = now.getTime() + REFRESH_MS;
    void fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${place.lat}&lon=${place.lon}`, {
      headers: { "user-agent": agent },
      signal: AbortSignal.timeout(10_000),
    })
      .then(async (res) => {
        if (!res.ok) return;
        entry.forecast = (await res.json()) as Forecast;
        entry.at = Date.now();
      })
      .catch(() => {});
  }
  return entry.forecast && now.getTime() - entry.at < STALE_MS ? weatherAt(entry.forecast, now) : null;
}
