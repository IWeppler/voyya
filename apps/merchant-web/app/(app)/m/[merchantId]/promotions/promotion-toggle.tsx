"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { setPromotionActive } from "./actions";

/** Pausar, reanudar o volver a activar una promoción desde la lista, sin entrar a editarla. */
export function PromotionToggle({ merchantId, promotionId, title, state }: { merchantId: string; promotionId: string; title: string; state: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Una agotada necesita más cupo: se cambia al editarla.
  if (state === "EXHAUSTED") return null;
  const pause = state === "LIVE" || state === "SCHEDULED";
  const text = pause ? "Pausar" : state === "ENDED" ? "Volver a activar" : "Reanudar";
  return (
    <div className="grid justify-items-end gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        aria-label={`${text} «${title}»`}
        onClick={() =>
          startTransition(async () => {
            const result = await setPromotionActive(merchantId, promotionId, !pause);
            setError(result.saved ? null : (result.message ?? "No se pudo cambiar. Probá de nuevo."));
          })
        }
      >
        {pending ? "Guardando…" : text}
      </Button>
      {error && (
        <p role="alert" className="max-w-48 text-right text-xs text-pretty whitespace-normal text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
