"use client";

import { useState, useTransition } from "react";

import { Button, buttonVariants } from "@/components/ui/button";

import { setSiteOpen } from "./actions";

/** Abrir la web al público, o volver a «Muy pronto» (ADR 0136). Pide confirmar. */
export function SiteOpening({ open, siteUrl }: { open: boolean; siteUrl: string }) {
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = () =>
    startTransition(async () => {
      const { message } = await setSiteOpen(!open);
      setError(message ?? null);
      if (!message) setAsking(false);
    });

  return (
    <div className="grid gap-4">
      <p className="text-sm">
        {open ? "Está abierta: cualquiera ve los comercios y sus menús en el inicio." : "Todavía no abrió: el inicio dice «Muy pronto en Tostado»."}
      </p>
      {asking ? (
        <div role="group" aria-label={open ? "Confirmar el cierre" : "Confirmar la apertura"} className="grid max-w-md gap-3 rounded-lg border p-4 text-sm">
          <p>{open ? "¿Volver a «Muy pronto»? Los comercios dejan de verse en el inicio. La app sigue igual." : "¿Abrir la web? Todos van a ver los comercios y sus menús en el inicio."}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant={open ? "destructive" : "default"} disabled={pending} onClick={confirm}>
              {pending ? "Guardando…" : open ? "Sí, volver a «Muy pronto»" : "Sí, abrir la web"}
            </Button>
            <Button variant="ghost" disabled={pending} onClick={() => setAsking(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant={open ? "outline" : "default"} onClick={() => setAsking(true)}>
            {open ? "Volver a «Muy pronto»" : "Abrir la web"}
          </Button>
          <a href={open ? siteUrl : `${siteUrl}/vista-previa`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
            {open ? "Ver la web" : "Ver cómo va a quedar"}
          </a>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
