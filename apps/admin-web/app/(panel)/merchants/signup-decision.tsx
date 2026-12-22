"use client";

import { initialFormState } from "@pedilo/web-utils";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { approveMerchant, rejectMerchant } from "./actions";

/** Aprobar o rechazar un comercio sin salir del inicio. Rechazar pide el motivo (lo ve el comercio). */
export function MerchantSignupDecision({ merchantId, canApprove }: { merchantId: string; canApprove: boolean }) {
  const [rejecting, setRejecting] = useState(false);
  const [approveState, approve, approving] = useActionState(approveMerchant.bind(null, merchantId), initialFormState);
  const [rejectState, reject, rejectPending] = useActionState(rejectMerchant.bind(null, merchantId), initialFormState);
  const error = rejecting ? (rejectState.fieldErrors?.reason ?? rejectState.message) : approveState.message;

  return (
    <div className="grid content-start gap-2">
      {rejecting ? (
        <form action={reject} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="stay" value="1" />
          <Input
            name="reason"
            required
            minLength={5}
            maxLength={500}
            defaultValue={rejectState.values?.reason}
            placeholder="Qué tiene que corregir"
            className="w-64"
            aria-label="Motivo del rechazo"
            autoFocus
          />
          <Button type="submit" size="sm" variant="destructive" disabled={rejectPending}>
            {rejectPending ? "Rechazando…" : "Rechazar"}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setRejecting(false)}>
            Volver
          </Button>
        </form>
      ) : (
        <form action={approve} className="flex flex-wrap gap-2">
          <input type="hidden" name="stay" value="1" />
          <Button type="submit" size="sm" disabled={approving || !canApprove}>
            {approving ? "Aprobando…" : "Aprobar"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setRejecting(true)}>
            Rechazar…
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
