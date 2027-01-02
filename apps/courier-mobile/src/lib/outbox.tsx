import { ApiError, unwrap } from "@pedilo/api-client";
import { type AgeCheckResult, type DeliveryStatus, isRetryableStatus, queueAfterRejection } from "@pedilo/domain";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";

import { api } from "./api";
import { useAuth } from "./auth";
import { kv } from "./storage";
import { track } from "./analytics-client";

/**
 * Cola persistente de cambios de estado (SPEC §9.3): cada acción del repartidor («retirado»,
 * «entregado»…) se guarda en el teléfono con un `eventId` y se manda en orden. Sin señal queda
 * pendiente y se reintenta al volver la conexión o al abrir la app; el servidor deduplica por
 * `eventId`, así un reintento nunca duplica nada.
 *
 * Lo pendiente se muestra como pendiente: nunca como confirmado.
 */

export interface PendingAction {
  eventId: string;
  deliveryId: string;
  to: DeliveryStatus;
  reason: string | null;
  /** PIN de entrega que dio el cliente (solo para «entregado»). */
  pin?: string | null;
  /** Qué pasó con el DNI, si lleva algo +18. Nunca datos del documento. */
  ageCheck?: AgeCheckResult | null;
  createdAt: string;
}

interface OutboxValue {
  pending: PendingAction[];
  /** Último rechazo del servidor (PIN mal, reparto cancelado…). Queda hasta cerrarlo o volver a intentar. */
  rejected: { action: PendingAction; message: string } | null;
  enqueue: (deliveryId: string, to: DeliveryStatus, reason?: string | null, pin?: string | null, ageCheck?: AgeCheckResult | null) => Promise<void>;
  flush: () => Promise<void>;
  dismissRejected: () => void;
}

/** Una cola por cuenta: si entra otra persona en este celular, no manda lo del anterior (ADR 0126). */
const keyOf = (userId: string) => `${LEGACY_KEY}.${userId}`;
/** Donde la guardaban las versiones anteriores, sin decir de quién era. */
const LEGACY_KEY = "pedilo.courier.outbox";
const parse = (raw: string | null): PendingAction[] => {
  try {
    return raw ? (JSON.parse(raw) as PendingAction[]) : [];
  } catch {
    return [];
  }
};
const RETRY_MS = 10_000;
const OutboxContext = createContext<OutboxValue | null>(null);

const newEventId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;

export function OutboxProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { userId } = useAuth();
  const [pending, setPending] = useState<PendingAction[]>([]);
  const [rejected, setRejected] = useState<OutboxValue["rejected"]>(null);
  const queue = useRef<PendingAction[]>([]);
  const flushing = useRef(false);
  /** De quién es la cola cargada. */
  const owner = useRef<string | null>(null);

  const persist = useCallback(async (next: PendingAction[]) => {
    queue.current = next;
    setPending(next);
    if (owner.current) await kv.set(keyOf(owner.current), JSON.stringify(next));
  }, []);

  const flush = useCallback(async () => {
    const user = owner.current;
    if (flushing.current || !user) return;
    flushing.current = true;
    try {
      while (owner.current === user && queue.current.length > 0) {
        const action = queue.current[0]!;
        try {
          await unwrap(
            api.POST("/v1/courier/deliveries/{deliveryId}/status", {
              params: { path: { deliveryId: action.deliveryId } },
              body: { to: action.to, reason: action.reason, eventId: action.eventId, ...(action.pin && { pin: action.pin }), ...(action.ageCheck && { ageCheck: action.ageCheck }) },
            }),
          );
          track("courier_delivery_status_changed", {
            delivery_id: action.deliveryId, status: action.to, event_id: action.eventId,
            seconds_queued: Math.max(0, Math.round((Date.now() - new Date(action.createdAt).getTime()) / 1000)),
          });
        } catch (err) {
          // Cerró sesión mientras se mandaba: queda guardada para cuando vuelva a entrar.
          if (owner.current !== user) break;
          // Sin conexión o error del servidor: se reintenta más tarde, en el mismo orden.
          if (!(err instanceof ApiError) || isRetryableStatus(err.status)) break;
          // El servidor la rechazó (4xx): reintentar no sirve. Se descarta y se avisa.
          setRejected({ action, message: err.message });
          await persist(queueAfterRejection(queue.current));
          await queryClient.invalidateQueries({ queryKey: ["courier", "deliveries"] });
          continue;
        }
        // El servidor no la repite (`eventId`), así que puede quedar en la cola de quien salió.
        if (owner.current !== user) break;
        await persist(queue.current.slice(1));
        if (action.to === "DELIVERED") {
          // Lo entregado cambia lo generado y la cuenta con el comercio.
          void queryClient.invalidateQueries({ queryKey: ["courier", "earnings"] });
          void queryClient.invalidateQueries({ queryKey: ["courier", "balances"] });
        }
        await queryClient.invalidateQueries({ queryKey: ["courier", "deliveries"] });
      }
    } finally {
      flushing.current = false;
    }
  }, [persist, queryClient]);

  // Al abrir la app o entrar con una cuenta: recuperar lo que quedó sin mandar.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [own, legacy] = userId ? await Promise.all([kv.get(keyOf(userId)), kv.get(LEGACY_KEY)]) : [null, null];
      if (cancelled) return;
      owner.current = userId;
      setRejected(null);
      await persist([...parse(legacy), ...parse(own)]);
      if (legacy) await kv.remove(LEGACY_KEY);
      void flush();
    })();
    return () => {
      cancelled = true;
      owner.current = null;
      queue.current = [];
    };
  }, [userId, persist, flush]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void flush();
    });
    return () => sub.remove();
  }, [flush]);

  useEffect(() => {
    if (pending.length === 0) return;
    const id = setInterval(() => void flush(), RETRY_MS);
    return () => clearInterval(id);
  }, [pending.length, flush]);

  const enqueue = useCallback(
    async (deliveryId: string, to: DeliveryStatus, reason: string | null = null, pin: string | null = null, ageCheck: AgeCheckResult | null = null) => {
      // Un nuevo intento reemplaza el aviso del anterior (p. ej. un PIN mal escrito).
      setRejected((r) => (r?.action.deliveryId === deliveryId ? null : r));
      await persist([...queue.current, { eventId: newEventId(), deliveryId, to, reason, pin, ageCheck, createdAt: new Date().toISOString() }]);
      await flush();
    },
    [persist, flush],
  );

  const value = useMemo(
    () => ({ pending, rejected, enqueue, flush, dismissRejected: () => setRejected(null) }),
    [pending, rejected, enqueue, flush],
  );
  return <OutboxContext.Provider value={value}>{children}</OutboxContext.Provider>;
}

export function useOutbox(): OutboxValue {
  const value = useContext(OutboxContext);
  if (!value) throw new Error("useOutbox fuera de OutboxProvider");
  return value;
}
