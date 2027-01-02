"use client";

import { withConnection } from "@pedilo/web-utils";
import { Copy } from "reicon-react";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { duplicateProduct } from "../../actions";

/** Crea una copia con lo que está guardado y la abre para editar. */
export function DuplicateButton({ merchantId, productId }: { merchantId: string; productId: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const duplicate = () =>
    startTransition(async () => {
      setError(null);
      const { message } = await withConnection(async () => ({ message: (await duplicateProduct(merchantId, productId))?.error }));
      if (message) setError(message);
    });
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="outline" disabled={pending} onClick={duplicate}>
        <Copy aria-hidden /> {pending ? "Duplicando…" : "Duplicar producto"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
