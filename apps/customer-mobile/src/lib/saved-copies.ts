import type { Order, paths } from "@pedilo/api-client";
import { isOrderFinal } from "@pedilo/domain";

import { kv } from "./storage";

/**
 * Lo último que se supo de la cuenta y de los pedidos en curso, para abrir la app sin señal
 * (ADR 0127). Se borra al salir de la cuenta o al entrar con otra; cada pedido, cuando termina.
 */
export type CustomerProfile = paths["/v1/customer/me"]["get"]["responses"][200]["content"]["application/json"];

const PROFILE_KEY = "pedilo.copy.profile";
const ORDERS_KEY = "pedilo.copy.activeOrders";
/** Un pedido que nunca se volvió a abrir no queda guardado para siempre. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type SavedOrders = Record<string, { savedAt: number; order: Order }>;

async function read<T>(key: string): Promise<T | null> {
  try {
    return JSON.parse((await kv.get(key)) || "null") as T | null;
  } catch {
    return null;
  }
}

/** Las escrituras van de a una: dos a la vez se pisarían. */
let queue: Promise<unknown> = Promise.resolve();
function write(task: () => Promise<unknown>): Promise<void> {
  const next = queue.then(task).then(
    () => undefined,
    () => undefined,
  );
  queue = next;
  return next;
}

export async function loadProfileCopy(userId: string): Promise<CustomerProfile | null> {
  const saved = await read<{ userId: string; profile: CustomerProfile }>(PROFILE_KEY);
  return saved?.userId === userId ? saved.profile : null;
}

export const saveProfileCopy = (userId: string, profile: CustomerProfile) => write(() => kv.set(PROFILE_KEY, JSON.stringify({ userId, profile })));

export const forgetProfileCopy = () => write(() => kv.remove(PROFILE_KEY));

export async function loadOrderCopy(orderId: string): Promise<Order | null> {
  const saved = (await read<SavedOrders>(ORDERS_KEY))?.[orderId];
  return saved && Date.now() - saved.savedAt < MAX_AGE_MS ? saved.order : null;
}

function editOrders(edit: (orders: SavedOrders) => void): Promise<void> {
  return write(async () => {
    const orders = (await read<SavedOrders>(ORDERS_KEY)) ?? {};
    for (const [id, saved] of Object.entries(orders)) if (Date.now() - saved.savedAt >= MAX_AGE_MS) delete orders[id];
    edit(orders);
    await kv.set(ORDERS_KEY, JSON.stringify(orders));
  });
}

/** Guarda el pedido mientras está en curso (con su PIN); terminado, lo borra. */
export const saveOrderCopy = (order: Order) =>
  editOrders((orders) => {
    if (isOrderFinal(order.status)) delete orders[order.id];
    else orders[order.id] = { savedAt: Date.now(), order };
  });

export const forgetOrderCopies = (ids: string[]) =>
  editOrders((orders) => {
    for (const id of ids) delete orders[id];
  });

/** Al salir de la cuenta o cambiarla. */
export const forgetCopies = () =>
  write(async () => {
    await kv.remove(PROFILE_KEY);
    await kv.remove(ORDERS_KEY);
  });
