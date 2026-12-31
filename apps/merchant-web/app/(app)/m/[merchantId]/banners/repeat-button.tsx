"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { repeatBanner } from "./actions";

/** «Volver a publicar» un banner que terminó (ADR 0132): arma otro igual y abre el editor para revisarlo. */
export function RepeatButton({ merchantId, bannerId }: { merchantId: string; bannerId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="grid gap-1">
      <Button
        type="button"
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await repeatBanner(merchantId, bannerId);
            setError(result?.message ?? null);
          })
        }
      >
        {pending ? "Preparando…" : "Volver a publicar"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
