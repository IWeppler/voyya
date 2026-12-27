import { ACTIVE_COURIER_STATUSES, DeliveryStatus } from "./deliveries";

/** Pantalla «Repartidores» del comercio (ADR 0116): qué espera algo de él y quién es quién. */

export interface DeskDispatch {
  status: DeliveryStatus;
  pinLocked: boolean;
  /** «Solo los míos» y nadie del equipo la puede tomar. */
  teamUnavailable?: boolean;
  courier: { id: string; name: string; phone: string } | null;
}

const WAITING: readonly DeliveryStatus[] = [
  DeliveryStatus.DELIVERY_NEEDED,
  DeliveryStatus.OFFER_EXPIRED,
  DeliveryStatus.COURIER_CANCELLED,
];

/** El envío no avanza solo: alguien del comercio tiene que decidir algo. */
export const dispatchNeedsMerchant = (d: Pick<DeskDispatch, "status" | "pinLocked" | "teamUnavailable">): boolean =>
  WAITING.includes(d.status) || d.pinLocked || d.teamUnavailable === true;

export interface CourierPerson<R extends string = string> {
  id: string;
  name: string;
  phone: string;
  /** Lo sumó el comercio. Del resto no se sabe si está disponible. */
  team: boolean;
  available: boolean;
  /** Códigos de los pedidos de este comercio que tiene encima. */
  carrying: R[];
  /** Positivo: el comercio le debe. Negativo: le debe efectivo al comercio. */
  balanceMinor: number;
  /** Hubo algún movimiento entre los dos. */
  hasAccount: boolean;
}

/**
 * Una fila por persona, juntando el equipo, las cuentas y los envíos en curso. Primero quien está en
 * la calle, después los disponibles, después con quien falta arreglar cuentas.
 */
export function courierPeople(input: {
  team: Array<{ id: string; name: string; phone: string; available: boolean }>;
  balances: Array<{ courier: { id: string; name: string; phone: string }; balanceMinor: number }>;
  dispatches: Array<{ code: string; dispatch: DeskDispatch }>;
}): CourierPerson[] {
  const people = new Map<string, CourierPerson>();
  const person = (c: { id: string; name: string; phone: string }): CourierPerson => {
    let p = people.get(c.id);
    if (!p) {
      p = { id: c.id, name: c.name, phone: c.phone, team: false, available: false, carrying: [], balanceMinor: 0, hasAccount: false };
      people.set(c.id, p);
    }
    return p;
  };
  for (const c of input.team) Object.assign(person(c), { team: true, available: c.available });
  for (const b of input.balances) Object.assign(person(b.courier), { balanceMinor: b.balanceMinor, hasAccount: true });
  for (const { code, dispatch } of input.dispatches) {
    if (dispatch.courier && ACTIVE_COURIER_STATUSES.includes(dispatch.status)) person(dispatch.courier).carrying.push(code);
  }
  const rank = (p: CourierPerson) => (p.carrying.length > 0 ? 0 : p.available ? 1 : p.balanceMinor !== 0 ? 2 : 3);
  return [...people.values()].sort(
    (a, b) => rank(a) - rank(b) || Math.abs(b.balanceMinor) - Math.abs(a.balanceMinor) || a.name.localeCompare(b.name, "es"),
  );
}

/** Saldo que quedó después de cada movimiento, del más nuevo al más viejo: así el signo se explica solo. */
export function withRunningBalance<T extends { amountMinor: number }>(balanceMinor: number, newestFirst: T[]): Array<T & { balanceAfterMinor: number }> {
  let after = balanceMinor;
  return newestFirst.map((e) => {
    const row = { ...e, balanceAfterMinor: after };
    after -= e.amountMinor;
    return row;
  });
}
