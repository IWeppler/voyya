"use client";

import { formatARS } from "@pedilo/domain";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { confirmTransfer } from "./actions";

/** «Recibí la transferencia» (ADR 0132). Pide confirmar: publica en el momento y cuenta como cobrado. */
export function ConfirmTransfer({ kind, id, amountMinor }: { kind: "banner" | "featured"; id: string; amountMinor: number }) {
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!asking) {
    return (
      <Button size="sm" className="w-fit" onClick={() => setAsking(true)}>
        Recibí la transferencia
      </Button>
    );
  }
  return (
    <div role="group" aria-label="Confirmar la transferencia" className="grid gap-2 rounded-lg border p-3 text-sm">
      <p>¿Te llegaron {formatARS(amountMinor)}? Se publica ahora.</p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await confirmTransfer(kind, id);
              setError(result.message ?? null);
            })
          }
        >
          {pending ? "Publicando…" : "Sí, publicar"}
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setAsking(false)}>
          Cancelar
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
