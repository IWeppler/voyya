import { describe, expect, it } from "vitest";

import { cashTotals, groupCourierCash, settlesAccount } from "./cash-desk";
import { courierReleaseAt } from "./deliveries";

const ana = { id: "a", name: "Ana", phone: "1" };
const bruno = { id: "b", name: "Bruno", phone: "2" };
const row = (id: string, courier: typeof ana, deliveredAt: string, cashMinor = 850_000, feeMinor = 200_000) => ({ id, code: id, courier, deliveredAt, cashMinor, feeMinor });

describe("efectivo por recibir", () => {
  it("junta los pedidos de cada repartidor, primero quien hace más que tiene la plata", () => {
    const groups = groupCourierCash([row("3", ana, "2026-12-23T15:00"), row("2", bruno, "2026-12-23T14:00"), row("1", ana, "2026-12-23T13:00")]);
    expect(groups.map((g) => [g.courier.name, g.orders.map((o) => o.id)])).toEqual([["Ana", ["1", "3"]], ["Bruno", ["2"]]]);
  });

  it("propone descontar los envíos solo si queda algo para traer", () => {
    expect(cashTotals([row("1", ana, "", 850_000, 200_000), row("2", ana, "", 850_000, 200_000)])).toEqual({ cashMinor: 1_700_000, netMinor: 1_300_000 });
    expect(cashTotals([row("1", ana, "", 850_000, 0)]).netMinor).toBeNull();
    expect(cashTotals([row("1", ana, "", 200_000, 200_000)]).netMinor).toBeNull();
  });

  it("la cuenta queda saldada en cero o cuando deja de deber", () => {
    expect(settlesAccount(-650_000, 0)).toBe(true);
    expect(settlesAccount(150_000, 0)).toBe(true);
    expect(settlesAccount(-650_000, 50_000)).toBe(true);
    expect(settlesAccount(-650_000, -100)).toBe(false);
    expect(settlesAccount(150_000, 200_000)).toBe(false);
  });
});

describe("buscar otro repartidor", () => {
  const at = (hhmm: string) => new Date(`2026-12-23T${hhmm}:00Z`);
  it("cuenta 10 minutos desde lo último: que lo tomen o que esté listo", () => {
    expect(courierReleaseAt({ status: "ASSIGNED", assignedAt: at("20:00"), pickupReadyAt: at("19:50") })).toEqual(at("20:10"));
    expect(courierReleaseAt({ status: "ARRIVING_PICKUP", assignedAt: at("20:00"), pickupReadyAt: at("20:15") })).toEqual(at("20:25"));
  });
  it("no corre con la comida sin terminar ni con el paquete retirado", () => {
    expect(courierReleaseAt({ status: "ASSIGNED", assignedAt: at("20:00"), pickupReadyAt: null })).toBeNull();
    expect(courierReleaseAt({ status: "PICKED_UP", assignedAt: at("20:00"), pickupReadyAt: at("20:00") })).toBeNull();
  });
});
