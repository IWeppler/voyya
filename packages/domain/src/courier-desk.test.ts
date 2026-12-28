import { describe, expect, it } from "vitest";

import { courierPeople, dispatchNeedsMerchant, withRunningBalance } from "./courier-desk";

const ana = { id: "a", name: "Ana", phone: "3491 400111" };
const bruno = { id: "b", name: "Bruno", phone: "3491 400222" };
const carla = { id: "c", name: "Carla", phone: "3491 400333" };

describe("pantalla de repartidores (ADR 0116)", () => {
  it("espera algo del comercio si nadie lo tomó, lo dejaron, se trabó el PIN o no hay nadie del equipo", () => {
    const base = { pinLocked: false, teamUnavailable: false };
    expect(dispatchNeedsMerchant({ ...base, status: "OFFERED" })).toBe(false);
    expect(dispatchNeedsMerchant({ ...base, status: "PICKED_UP" })).toBe(false);
    for (const status of ["DELIVERY_NEEDED", "OFFER_EXPIRED", "COURIER_CANCELLED"] as const) {
      expect(dispatchNeedsMerchant({ ...base, status })).toBe(true);
    }
    expect(dispatchNeedsMerchant({ ...base, status: "ARRIVING_DROPOFF", pinLocked: true })).toBe(true);
    expect(dispatchNeedsMerchant({ ...base, status: "OFFERED", teamUnavailable: true })).toBe(true);
  });

  it("una fila por persona: junta equipo, saldo y lo que lleva encima", () => {
    const people = courierPeople({
      team: [{ ...carla, available: false }, { ...ana, available: true }],
      balances: [
        { courier: bruno, balanceMinor: -1_500_000 },
        { courier: ana, balanceMinor: 800_000 },
      ],
      dispatches: [
        { code: "A12", dispatch: { status: "PICKED_UP", pinLocked: false, courier: bruno } },
        // Lo dejó: ya no lo lleva.
        { code: "A13", dispatch: { status: "COURIER_CANCELLED", pinLocked: false, courier: carla } },
      ],
    });
    expect(people.map((p) => p.name)).toEqual(["Bruno", "Ana", "Carla"]);
    expect(people[0]).toMatchObject({ team: false, carrying: ["A12"], balanceMinor: -1_500_000, hasAccount: true });
    expect(people[1]).toMatchObject({ team: true, available: true, carrying: [], balanceMinor: 800_000 });
    expect(people[2]).toMatchObject({ team: true, carrying: [], balanceMinor: 0, hasAccount: false });
  });

  it("el saldo después de cada movimiento termina en el actual", () => {
    expect(withRunningBalance(500, [{ amountMinor: -300 }, { amountMinor: 800 }]).map((e) => e.balanceAfterMinor)).toEqual([500, 800]);
  });
});
