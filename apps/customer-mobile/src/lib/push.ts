import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";

import { api } from "./api";
import { getOfflineStatus, subscribeNetworkStatus } from "./network-status";

/**
 * Avisos del pedido al celular (Expo Push): cambios de estado y el repartidor llegando (ADR 0054),
 * y novedades de reclamos (ADR 0020).
 *
 * Funciona en un build propio de la app con un proyecto de EAS (`extra.eas.projectId`). En Expo
 * Go (Android, desde el SDK 53) o en un emulador no hay token: se omite sin molestar al usuario.
 */

// Con la app abierta también se muestra el aviso.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const projectId = () => (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
const supported = () => Platform.OS !== "web" && Device.isDevice && Boolean(projectId());

export type PushPermission = "granted" | "denied" | "unsupported";

/** El permiso se pide solo una vez por apertura; después, si lo toca la persona. */
let asked = false;

async function permission(ask: boolean): Promise<PushPermission> {
  if (!supported()) return "unsupported";
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return "granted";
  if (!ask || !current.canAskAgain) return "denied";
  asked = true;
  return (await Notifications.requestPermissionsAsync()).granted ? "granted" : "denied";
}

/** Solo se recuerda el que salió bien: un corte de señal no apaga los avisos hasta reabrir la app. */
let cachedToken: string | null = null;

async function expoPushToken(): Promise<string> {
  cachedToken ??= (await Notifications.getExpoPushTokenAsync({ projectId: projectId()! })).data;
  return cachedToken;
}

/** Asocia este celular al pedido para recibir sus avisos. `false` = no se pudo: hay que probar de nuevo. */
async function registerOrder(orderId: string, trackingToken: string): Promise<boolean> {
  try {
    const { error } = await api.POST("/v1/public/orders/{orderId}/push-token", {
      params: { path: { orderId }, header: { "x-order-token": trackingToken } },
      body: { expoToken: await expoPushToken() },
    });
    return !error;
  } catch {
    // Sin señal, Expo Go sin soporte de push, sin Google Play Services, etc.
    return false;
  }
}

/**
 * Avisos de este pedido en el celular. Se vuelve a intentar al volver a la app (por si activó el
 * permiso en los ajustes) y al recuperar la señal (ADR 0127). `denied`: hay que decirle que están apagados.
 */
export function useOrderPush(orderId: string, trackingToken: string | undefined): { denied: boolean; enable: () => void } {
  const [status, setStatus] = useState<PushPermission | null>(null);
  const registered = useRef<string | null>(null);

  const sync = useCallback(
    async (ask: boolean): Promise<PushPermission | null> => {
      if (!trackingToken) return null;
      try {
        if (Platform.OS === "android" && supported()) {
          // eslint-disable-next-line import/namespace -- AndroidImportance se reexporta con `export *`; el plugin no lo sigue
          await Notifications.setNotificationChannelAsync("default", { name: "Pedidos", importance: Notifications.AndroidImportance.HIGH });
        }
        const next = await permission(ask);
        if (next === "granted" && registered.current !== orderId && (await registerOrder(orderId, trackingToken))) registered.current = orderId;
        return next;
      } catch {
        // Sin soporte de avisos en este teléfono.
        return null;
      }
    },
    [orderId, trackingToken],
  );

  useEffect(() => {
    let gone = false;
    const run = (ask: boolean) => void sync(ask).then((next) => !gone && next && setStatus(next));
    run(!asked);
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") run(false);
    });
    const network = subscribeNetworkStatus(() => {
      if (!getOfflineStatus()) run(false);
    });
    return () => {
      gone = true;
      app.remove();
      network();
    };
  }, [sync]);

  /** Vuelve a pedir el permiso o, si el sistema ya no deja preguntar, abre los ajustes. */
  const enable = useCallback(() => {
    void (async () => {
      const current = await Notifications.getPermissionsAsync();
      if (!current.granted && !current.canAskAgain) await Linking.openSettings();
      else setStatus(await sync(true));
    })().catch(() => undefined);
  }, [sync]);

  return { denied: status === "denied", enable };
}
