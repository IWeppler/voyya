"use client";

import { useMinutesLeft } from "../order-alerts";

/** «Aceptalo en 12 min»: cuánto le queda al comercio para aceptar un pedido. */
export function Deadline({ at }: { at: string | null }) {
  const minutes = useMinutesLeft(at);
  if (minutes === null) return null;
  return (
    <span
      className={minutes <= 3 ? "font-semibold text-destructive" : undefined}
    >
      {minutes > 0
        ? minutes >= 60
          ? `Respondelo cuanto antes: vence en ${Math.floor(minutes / 60)} h`
          : `Aceptalo en ${minutes} min`
        : "Aceptalo ya: está por vencer"}
    </span>
  );
}
