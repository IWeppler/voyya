"use client";

import { AD_ISSUE_TEXT, type AdIssue, AdReviewKind, adRejectionReasons } from "@pedilo/domain";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { approveBanner, approvePromoImage, rejectBanner, rejectPromoImage } from "./actions";

const KINDS = {
  banner: { approve: approveBanner, reject: rejectBanner, reasons: adRejectionReasons(AdReviewKind.BANNER) },
  promo: { approve: approvePromoImage, reject: rejectPromoImage, reasons: adRejectionReasons(AdReviewKind.PROMO_IMAGE) },
};

/**
 * Aprobar o rechazar una imagen de publicidad, o bajar una publicada (`live`). El motivo viene
 * escrito con lo que observó la IA (`issues`, ADR 0105): se puede mandar así o cambiar.
 */
export function ReviewButtons({ id, kind, issues = [], live = false }: { id: string; kind: keyof typeof KINDS; issues?: string[]; live?: boolean }) {
  const { approve, reject, reasons } = KINDS[kind];
  const [pending, startTransition] = useTransition();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState(() => issues.flatMap((i) => AD_ISSUE_TEXT[i as AdIssue]?.reason ?? []).join("\n"));
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ message?: string | undefined }>) =>
    startTransition(async () => {
      const result = await fn();
      setError(result.message ?? null);
      if (!result.message) setRejecting(false);
    });

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {!live && (
          <Button className="max-sm:h-11 max-sm:flex-1" disabled={pending} onClick={() => run(() => approve(id))}>
            Aprobar
          </Button>
        )}
        <Button className="max-sm:h-11 max-sm:flex-1" variant="outline" disabled={pending} aria-expanded={rejecting} onClick={() => setRejecting((r) => !r)}>
          {live ? "Bajar" : "Rechazar"}
        </Button>
      </div>
      {rejecting && (
        <div className="grid gap-2 rounded-lg border p-3">
          <label htmlFor={`reason-${id}`} className="text-sm font-medium">
            Motivo (lo ve el comercio)
          </label>
          <select
            className="min-w-0 rounded-md border bg-background px-2 py-1.5 text-sm"
            value=""
            onChange={(e) => e.target.value && setReason(e.target.value)}
            aria-label="Motivos frecuentes"
          >
            <option value="">Elegir un motivo frecuente…</option>
            {reasons.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <textarea
            id={`reason-${id}`}
            className="min-h-20 rounded-md border bg-background px-2 py-1.5 text-sm"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
          />
          <div>
            <Button variant="destructive" disabled={pending || reason.trim().length < 10} onClick={() => run(() => reject(id, reason))}>
              {live ? "Bajarla y avisar" : "Enviar rechazo"}
            </Button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
