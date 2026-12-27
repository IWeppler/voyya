"use client";

import type { FormState } from "@pedilo/web-utils";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check } from "reicon-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** El mismo botón avisa: «Guardar» → «Guardando…» → «Guardado» y, al rato, vuelve. */
export function SaveButton({ state, children = "Guardar" }: { state: FormState; children?: string }) {
  const { pending } = useFormStatus();
  // Cada guardado devuelve un estado nuevo: se recuerda cuál ya se mostró.
  const [shown, setShown] = useState<FormState | null>(null);
  const saved = !pending && !!state.saved && !state.message && shown !== state;
  useEffect(() => {
    if (!saved) return;
    const id = window.setTimeout(() => setShown(state), 2_000);
    return () => window.clearTimeout(id);
  }, [saved, state]);
  const step = pending ? "pending" : saved ? "saved" : "idle";
  // Las tres etiquetas ocupan la misma celda: el botón no cambia de ancho.
  const label = (name: typeof step) =>
    cn(
      "col-start-1 row-start-1 flex items-center justify-center gap-1.5 transition-[opacity,filter,translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-opacity",
      step !== name && "translate-y-1 opacity-0 blur-[2px] motion-reduce:translate-y-0",
    );
  return (
    <>
      <Button type="submit" disabled={pending} className="justify-self-start">
        <span className="grid">
          <span className={label("idle")} aria-hidden={step !== "idle"}>
            {children}
          </span>
          <span className={label("pending")} aria-hidden={step !== "pending"}>
            Guardando…
          </span>
          <span className={label("saved")} aria-hidden={step !== "saved"}>
            <Check className="size-4" aria-hidden />
            Guardado
          </span>
        </span>
      </Button>
      <span role="status" className="sr-only">
        {saved ? "Guardado" : ""}
      </span>
    </>
  );
}
