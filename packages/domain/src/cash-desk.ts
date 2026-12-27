/** Efectivo que cobró un repartidor y todavía no llegó al comercio (ADR 0118). */

/**
 * El pago dejó la cuenta saldada: ya no queda efectivo por traer. Si el comercio le debía y le sigue
 * debiendo, no se sabe: el efectivo puede seguir en la calle.
 */
export const settlesAccount = (beforeMinor: number, afterMinor: number): boolean => afterMinor === 0 || (beforeMinor < 0 && afterMinor > 0);

export interface CashOrder {
  id: string;
  code: string;
  cashMinor: number;
  /** Lo que el comercio le paga por ese envío, con la propina. */
  feeMinor: number;
  deliveredAt: string;
}

export interface CourierCash {
  courier: { id: string; name: string; phone: string };
  /** Del más viejo al más nuevo. */
  orders: CashOrder[];
}

/** Una entrega por persona: quien vuelve con tres pedidos trae toda la plata junta. Primero quien hace más que la tiene. */
export function groupCourierCash(rows: Array<CashOrder & { courier: CourierCash["courier"] }>): CourierCash[] {
  const groups = new Map<string, CourierCash>();
  for (const { courier, ...order } of [...rows].sort((a, b) => a.deliveredAt.localeCompare(b.deliveredAt))) {
    const group = groups.get(courier.id);
    if (group) group.orders.push(order);
    else groups.set(courier.id, { courier, orders: [order] });
  }
  return [...groups.values()];
}

/** Lo que cobró y lo que queda si descuenta sus envíos. `netMinor` es null cuando no hay nada para descontar o no alcanza. */
export function cashTotals(orders: CashOrder[]): { cashMinor: number; netMinor: number | null } {
  const cashMinor = orders.reduce((sum, o) => sum + o.cashMinor, 0);
  const net = cashMinor - orders.reduce((sum, o) => sum + o.feeMinor, 0);
  return { cashMinor, netMinor: net > 0 && net < cashMinor ? net : null };
}
