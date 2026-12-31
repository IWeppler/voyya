import { AnalyticsSession, type AnalyticsEventName, type AnalyticsEvents } from "@pedilo/domain";
import { useSegments } from "expo-router";
import type { PostHog } from "posthog-react-native";
import { type ReactNode, useEffect } from "react";
import { AppState, Platform } from "react-native";
import { kv } from "./storage";

const key = process.env.EXPO_PUBLIC_POSTHOG_KEY;
let client: PostHog | null = null;
function getClient(): PostHog {
  if (client) return client;
  // Se carga recién cuando hay algo para medir, no al abrir la app. Con `import` se ejecutaría en el arranque.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const sdk = require("posthog-react-native") as typeof import("posthog-react-native");
  client = new sdk.PostHog(key!, {
  host: process.env.EXPO_PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
  defaultOptIn: false, captureAppLifecycleEvents: false, enableSessionReplay: false,
  preloadFeatureFlags: false, disableGeoip: true, flushAt: 20,
  customStorage: { getItem: kv.get, setItem: kv.set },
  });
  client.reset();
  return client;
}
const session = new AnalyticsSession(key ? {
  optIn: () => getClient().optIn(), optOut: () => client?.optOut(),
  reset: () => client?.reset(), identify: (id) => { client?.identify(id); },
  capture: (event, properties) => { client?.capture(event, properties); },
} : null, "customer");
let accountId: string | null = null;

export function track<E extends AnalyticsEventName>(event: E, properties: AnalyticsEvents[E]): void {
  session.track(event, properties);
}

// Register before route effects so cold links still emit opening before the first funnel step.
session.subscribe(() => track("application_opened", { platform: Platform.OS }));

const sentOnce = new Set<string>();
/** Como `track`, pero una sola vez por sesión de la app y combinación de propiedades (vistas de bloques). */
export function trackOnce<E extends AnalyticsEventName>(event: E, properties: AnalyticsEvents[E]): void {
  const key = `${event}:${JSON.stringify(properties)}`;
  if (sentOnce.has(key)) return;
  sentOnce.add(key);
  track(event, properties);
}

export function onAnalyticsReady(callback: () => void): () => void {
  callback();
  return session.subscribe(callback);
}

export function identifyCustomer(userId: string, optOut: boolean): void {
  accountId = userId;
  void session.configure(userId, optOut);
}

export function resetAnalytics(): void {
  accountId = null;
  void session.configure(null, true);
}

export function setAnalyticsOptOut(optOut: boolean): void {
  void session.updateOptOut(accountId, optOut);
}

export function analyticsAccountIs(id: string | undefined): boolean { return Boolean(id && id === accountId); }

export function setAnalyticsCity(citySlug: string | null): void {
  session.setContext({ city_slug: citySlug });
}

/** Route templates only: never URLs, search terms, addresses or order tokens. */
export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const segments = useSegments();
  const screen = segments.join("/") || "index";
  useEffect(() => {
    const opened = () => track("application_opened", { platform: Platform.OS });
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active" && previous !== "active") opened();
      previous = next;
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    const viewed = () => track("screen_viewed", { screen });
    viewed();
    return session.subscribe(viewed);
  }, [screen]);
  return <>{children}</>;
}
