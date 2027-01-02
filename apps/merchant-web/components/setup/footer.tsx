"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

import { Button, buttonVariants } from "@/components/ui/button";

/** Volver a la izquierda y un solo botón para avanzar. En el celular queda siempre a mano. */
export function SetupFooter({ backHref, children }: { backHref?: string | undefined; children: ReactNode }) {
  return (
    <div className="sticky bottom-[var(--tabs,0px)] z-20 -mx-4 flex items-center justify-between gap-3 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:px-0 sm:pt-5">
      {backHref ? (
        <Link href={backHref} className={buttonVariants({ variant: "ghost", size: "lg" })}>
          Volver
        </Link>
      ) : (
        <span />
      )}
      {children}
    </div>
  );
}

/** Guarda el paso y pasa al próximo. */
export function SetupSubmit({ backHref, pending: outside = false }: { backHref?: string | undefined; pending?: boolean }) {
  const { pending: inside } = useFormStatus();
  const pending = inside || outside;
  return (
    <SetupFooter backHref={backHref}>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Guardando…" : "Continuar"}
      </Button>
    </SetupFooter>
  );
}
