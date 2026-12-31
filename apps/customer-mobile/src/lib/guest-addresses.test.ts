import { MAX_CUSTOMER_ADDRESSES } from "@pedilo/domain";
import { describe, expect, it } from "vitest";

import { planGuestAddresses } from "./guest-addresses";

const at = (id: string, label: "HOME" | "WORK" | "OTHER", line: string) => ({ id, label, name: null, line });

describe("las direcciones de un invitado al ingresar", () => {
  it("pasan a una cuenta nueva, la elegida primero", () => {
    const plan = planGuestAddresses([at("g1", "HOME", "San Martín 1"), at("g2", "WORK", "Belgrano 2")], "g2", []);
    expect(plan.map((p) => p.add?.id)).toEqual(["g2", "g1"]);
  });

  it("si la cuenta ya tiene esa calle, usa la suya", () => {
    expect(planGuestAddresses([at("g1", "HOME", " san martín 1 ")], "g1", [at("c1", "OTHER", "San Martín 1")])).toEqual([{ from: "g1", reuse: "c1" }]);
  });

  it("otra Casa no reemplaza a la de la cuenta ni se pierde", () => {
    const [step] = planGuestAddresses([at("g1", "HOME", "Belgrano 2")], "g1", [at("c1", "HOME", "San Martín 1")]);
    expect(step?.add).toMatchObject({ label: "OTHER", name: "Casa 2", line: "Belgrano 2" });
  });

  it("no pasa el máximo de la cuenta", () => {
    const full = Array.from({ length: MAX_CUSTOMER_ADDRESSES }, (_, i) => at(`c${i}`, "OTHER", `Calle ${i}`));
    expect(planGuestAddresses([at("g1", "HOME", "Belgrano 2")], "g1", full)).toEqual([]);
  });
});
