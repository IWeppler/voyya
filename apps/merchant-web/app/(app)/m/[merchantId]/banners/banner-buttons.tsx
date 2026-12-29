"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { pauseBanner, submitBanner } from "./actions";

/** Publicar (lo manda a revisar), pausar o reanudar, desde la lista (ADR 0048). */
export function BannerButtons({ merchantId, bannerId, phase }: { merchantId: string; bannerId: string; phase: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const run = (fn: () => Promise<{ message?: string | undefined }>) =>
    startTransition(async () => {
      const result = await fn();
      setError(result?.message ?? null);
      setConfirming(false);
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {phase === "DRAFT" && (
        <Button size="sm" disabled={pending} onClick={() => run(() => submitBanner(merchantId, bannerId))}>
          Publicar
        </Button>
      )}
      {(phase === "LIVE" || phase === "SCHEDULED") && !confirming && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => setConfirming(true)}>
          Pausar
        </Button>
      )}
      {(phase === "LIVE" || phase === "SCHEDULED") && confirming && (
        <div role="group" aria-label="Confirmar la pausa" className="grid gap-2 rounded-lg border p-3">
          <p className="max-w-[46ch] text-sm text-pretty">Si lo pausás, deja de mostrarse pero la fecha de fin no cambia: el tiempo pausado no se recupera ni se devuelve.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={pending} onClick={() => run(() => pauseBanner(merchantId, bannerId, true))}>
              {pending ? "Pausando…" : "Pausar igual"}
            </Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
      {phase === "PAUSED" && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => pauseBanner(merchantId, bannerId, false))}>
          Reanudar
        </Button>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
