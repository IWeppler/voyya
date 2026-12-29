"use client";

import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { decidePlatformCredits } from "./actions";

/** Acreditar o rechazar, un pedido o todos los de un comercio. Rechazar pide un motivo, que ve el comercio. */
export function CreditButtons({ orderIds, all = false }: { orderIds: string[]; all?: boolean }) {
  const [pending, startTransition] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const noteId = useId();
  const suffix = all ? " todos" : "";
  const decide = (approve: boolean) =>
    startTransition(async () => {
      const result = await decidePlatformCredits(orderIds, approve, approve ? null : note);
      setError(result.message ?? null);
    });

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={all ? "default" : "outline"} disabled={pending} onClick={() => decide(true)}>
          Acreditar{suffix}
        </Button>
        <Button size="sm" variant="outline" disabled={pending} aria-expanded={rejecting} onClick={() => setRejecting((r) => !r)}>
          Rechazar{suffix}
        </Button>
      </div>
      {rejecting && (
        <div className="grid max-w-md gap-2 rounded-lg border p-3">
          <label htmlFor={noteId} className="text-sm font-medium">
            Motivo (lo ve el comercio)
          </label>
          <textarea id={noteId} className="min-h-20 rounded-md border bg-background px-2 py-1.5 text-sm" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          <div>
            <Button size="sm" variant="destructive" disabled={pending || note.trim().length < 10} onClick={() => decide(false)}>
              No acreditar
            </Button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
