import { type AddressLabel, MAX_CUSTOMER_ADDRESSES } from "@pedilo/domain";

interface Address {
  id: string;
  label: AddressLabel;
  name: string | null;
  line: string;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const LABEL_NAME = { HOME: "Casa", WORK: "Trabajo", OTHER: null } as const;

/**
 * Qué hacer con las direcciones cargadas sin cuenta al ingresar (ADR 0072). La elegida va primero, por
 * si no entran todas. Si la cuenta ya tiene esa calle, se usa la suya; si ya tiene una Casa o un Trabajo
 * en otra calle, la nueva entra como «Otra»: nunca se cambia adónde va el pedido.
 */
export function planGuestAddresses<T extends Address>(guest: T[], selectedId: string | null, existing: Address[]): { from: string; reuse?: string; add?: T }[] {
  const taken = new Set(existing.filter((a) => a.label !== "OTHER").map((a) => a.label));
  let room = MAX_CUSTOMER_ADDRESSES - existing.length;
  const plan: { from: string; reuse?: string; add?: T }[] = [];
  for (const a of [...guest].sort((x, y) => Number(y.id === selectedId) - Number(x.id === selectedId))) {
    const known = existing.find((e) => same(e.line, a.line));
    if (known) plan.push({ from: a.id, reuse: known.id });
    else if (room > 0) {
      room--;
      plan.push({ from: a.id, add: taken.has(a.label) ? { ...a, label: "OTHER", name: a.name ?? `${LABEL_NAME[a.label] ?? "Otra"} 2` } : a });
      if (a.label !== "OTHER") taken.add(a.label);
    }
  }
  return plan;
}
