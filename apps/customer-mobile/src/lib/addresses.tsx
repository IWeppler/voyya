import { unwrap } from "@pedilo/api-client";
import type { AddressLabel, LatLng } from "@pedilo/domain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { api, useCustomerProfile } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { planGuestAddresses } from "@/lib/guest-addresses";
import { kv } from "@/lib/storage";

/**
 * Direcciones del cliente (ADR 0034) y desde cuál pide ahora («¿Desde dónde pedís?»). La elegida
 * se recuerda en el teléfono; si se borró, se usa la primera (Casa, si hay).
 *
 * Sin cuenta (ADR 0072) se puede navegar y armar el pedido: las direcciones quedan en el celular
 * y, al ingresar o registrarse, pasan solas a la cuenta.
 */

export type SavedAddress = NonNullable<ReturnType<typeof useCustomerProfile>["data"]>["addresses"][number];

export interface AddressInput {
  label: AddressLabel;
  name: string | null;
  line: string;
  notes: string | null;
  location: LatLng | null;
}

const KEY = "pedilo.deliveryAddressId";
const GUEST_KEY = "pedilo.guestAddresses";

interface DeliveryAddressContext {
  addresses: SavedAddress[];
  /** Desde dónde pide ahora; null si todavía no guardó ninguna. */
  selected: SavedAddress | null;
  select: (id: string) => void;
  ready: boolean;
  /** Sin cuenta registrada: las direcciones viven en el celular. */
  guest: boolean;
  /** Reemplaza las direcciones del celular (sin cuenta). */
  setGuestAddresses: (next: SavedAddress[]) => Promise<void>;
}

const Ctx = createContext<DeliveryAddressContext | null>(null);

export function DeliveryAddressProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const queryClient = useQueryClient();
  const profile = useCustomerProfile(status === "signedIn");
  const registered = status === "signedIn" && Boolean(profile.data);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [guestAddresses, setGuestState] = useState<SavedAddress[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void Promise.all([
      kv.get(KEY).then(setSelectedId),
      kv.get(GUEST_KEY).then((raw) => setGuestState(raw ? (JSON.parse(raw) as SavedAddress[]) : [])),
    ])
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, []);

  const select = useCallback((id: string) => {
    setSelectedId(id);
    void kv.set(KEY, id).catch(() => undefined);
  }, []);

  const setGuestAddresses = useCallback(async (next: SavedAddress[]) => {
    setGuestState(next);
    await kv.set(GUEST_KEY, JSON.stringify(next)).catch(() => undefined);
  }, []);

  // Ingresó con direcciones cargadas sin cuenta: pasan a la cuenta y la elegida sigue elegida. Mientras
  // tanto se siguen mostrando las del celular, para que el pedido no cambie de dirección.
  const userId = user?.id ?? null;
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const moving = useRef(false);
  const toMove = registered && loaded && guestAddresses.length > 0 && failedFor !== userId;
  useEffect(() => {
    if (!toMove || moving.current) return;
    moving.current = true;
    const chosen = guestAddresses.find((a) => a.id === selectedId) ?? guestAddresses[0]!;
    void moveGuestAddressesToAccount(guestAddresses, chosen.id)
      .then(async ({ profile: updated, selected }) => {
        queryClient.setQueryData(["customer", "me"], updated);
        if (selected) select(selected);
        await setGuestAddresses([]);
      })
      // Quedan guardadas en el celular y se prueba de nuevo al volver a abrir.
      .catch(() => setFailedFor(userId))
      .finally(() => (moving.current = false));
  }, [toMove, guestAddresses, selectedId, userId, queryClient, select, setGuestAddresses]);

  const value = useMemo<DeliveryAddressContext>(() => {
    const own = registered && !toMove;
    const addresses = own ? (profile.data?.addresses ?? []) : guestAddresses;
    return {
      addresses,
      selected: addresses.find((a) => a.id === selectedId) ?? addresses[0] ?? null,
      select,
      ready: loaded && (status !== "signedIn" || !profile.isPending),
      guest: !own,
      setGuestAddresses,
    };
  }, [registered, toMove, profile.data, profile.isPending, guestAddresses, selectedId, select, loaded, status, setGuestAddresses]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDeliveryAddress(): DeliveryAddressContext {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useDeliveryAddress fuera de DeliveryAddressProvider");
  return ctx;
}

const toBody = (a: AddressInput) => ({
  label: a.label,
  name: a.label === "OTHER" ? a.name?.trim() || null : null,
  line: a.line.trim(),
  notes: a.notes?.trim() || null,
  location: a.location,
});

const newGuestId = () => `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * Alta, edición y baja de direcciones. Con cuenta van a la API y refrescan el perfil (que las
 * trae); sin cuenta se guardan en el celular. Las pantallas las usan igual en los dos casos.
 */
export function useAddressMutations() {
  const queryClient = useQueryClient();
  const { guest, addresses, setGuestAddresses } = useDeliveryAddress();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["customer", "me"] });
  return {
    add: useMutation({
      mutationFn: async (a: AddressInput): Promise<SavedAddress> => {
        if (!guest) return unwrap(api.POST("/v1/customer/me/addresses", { body: toBody(a) }));
        const created: SavedAddress = { id: newGuestId(), ...toBody(a) };
        await setGuestAddresses([...addresses, created]);
        return created;
      },
      onSuccess: () => (guest ? undefined : refresh()),
    }),
    update: useMutation({
      mutationFn: async ({ id, ...a }: AddressInput & { id: string }) => {
        if (!guest) return unwrap(api.PUT("/v1/customer/me/addresses/{addressId}", { params: { path: { addressId: id } }, body: toBody(a) }));
        await setGuestAddresses(addresses.map((x) => (x.id === id ? { id, ...toBody(a) } : x)));
        return null;
      },
      onSuccess: () => (guest ? undefined : refresh()),
    }),
    remove: useMutation({
      mutationFn: async (id: string) => {
        if (!guest) return unwrap(api.DELETE("/v1/customer/me/addresses/{addressId}", { params: { path: { addressId: id } } }));
        await setGuestAddresses(addresses.filter((x) => x.id !== id));
        return null;
      },
      onSuccess: () => (guest ? undefined : refresh()),
    }),
  };
}

/** Suma a la cuenta las direcciones del celular. Devuelve el perfil al día y el id de la que estaba elegida. */
async function moveGuestAddressesToAccount(guestAddresses: SavedAddress[], selectedId: string) {
  const before = await unwrap(api.GET("/v1/customer/me"));
  let selected: string | null = null;
  for (const step of planGuestAddresses(guestAddresses, selectedId, before.addresses)) {
    const id = step.reuse ?? (await unwrap(api.POST("/v1/customer/me/addresses", { body: toBody(step.add!) }))).id;
    if (step.from === selectedId) selected = id;
  }
  return { profile: await unwrap(api.GET("/v1/customer/me")), selected };
}
