import { beforeEach, describe, expect, it, vi } from "vitest";

import { precisePosition } from "./delivery-point";

const location = vi.hoisted(() => ({
  Accuracy: { High: 4 },
  PermissionStatus: { UNDETERMINED: "undetermined" },
  getForegroundPermissionsAsync: vi.fn(),
  requestForegroundPermissionsAsync: vi.fn(),
  getLastKnownPositionAsync: vi.fn(),
  getCurrentPositionAsync: vi.fn(),
}));
vi.mock("expo-location", () => location);


const at = (accuracy: number | null) => ({ coords: { latitude: -29.2, longitude: -61.7, accuracy } });

describe("marcar el punto de entrega sin mapa (ADR 0131)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    location.getForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  });

  it("devuelve la ubicación de ahora si es precisa, nunca una guardada", async () => {
    location.getCurrentPositionAsync.mockResolvedValue(at(12));
    expect(await precisePosition()).toEqual({ lat: -29.2, lng: -61.7 });
    expect(location.getLastKnownPositionAsync).not.toHaveBeenCalled();
  });

  it("rechaza una ubicación aproximada, salvo que se acepte (web)", async () => {
    location.getCurrentPositionAsync.mockResolvedValue(at(2_000));
    expect(await precisePosition()).toBe("imprecise");
    expect(await precisePosition(Infinity)).toEqual({ lat: -29.2, lng: -61.7 });
  });

  it("distingue la falta de permiso de un GPS que no responde", async () => {
    location.getCurrentPositionAsync.mockRejectedValue(new Error("sin señal"));
    expect(await precisePosition()).toBe("unavailable");
    location.getForegroundPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
    expect(await precisePosition()).toBe("denied");
  });
});
