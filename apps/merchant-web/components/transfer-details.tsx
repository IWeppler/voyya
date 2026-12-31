"use client";

import { formatARS } from "@pedilo/domain";
import { Check, Copy } from "reicon-react";
import { useEffect, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SUPPORT_EMAIL, TRANSFER_ACCOUNT } from "@/lib/transfer";

/**
 * Los datos para pagarle a Voyya por transferencia (ADR 0132). El pago lo confirma una persona, así
 * que siempre dice a dónde mandar el comprobante y qué pasa después.
 */
export function TransferDetails({ amountMinor, concept, after }: { amountMinor: number; /** Va en el asunto del mail. */ concept: string; /** Qué pasa al confirmarlo. */ after: string }) {
  const mail = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(`Comprobante: ${concept}`)}&body=${encodeURIComponent(
    `Hola, transferí ${formatARS(amountMinor)} por ${concept}. Adjunto el comprobante.`,
  )}`;
  return (
    <div className="grid gap-4 text-sm">
      <dl className="divide-y rounded-xl border">
        <Row label="Monto">
          <span className="font-semibold tabular-nums">{formatARS(amountMinor)}</span>
        </Row>
        <Row label="Alias" action={<CopyButton value={TRANSFER_ACCOUNT.alias} />}>
          <span className="font-semibold break-all select-all">{TRANSFER_ACCOUNT.alias}</span>
        </Row>
        <Row label="Titular">{TRANSFER_ACCOUNT.holder}</Row>
      </dl>
      <p className="text-pretty text-muted-foreground">
        Cuando transfieras, mandanos el comprobante a <span className="font-medium text-foreground">{SUPPORT_EMAIL}</span>. {after}
      </p>
      <a href={mail} className={buttonVariants({ variant: "outline", className: "w-fit" })}>
        Mandar el comprobante
      </a>
    </div>
  );
}

function Row({ label, action, children }: { label: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-13 items-center justify-between gap-3 px-4 py-2">
      <div className="grid min-w-0 gap-0.5">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd>{children}</dd>
      </div>
      {action}
    </div>
  );
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className="min-w-24"
      onClick={() => navigator.clipboard.writeText(value).then(() => setCopied(true), () => undefined)}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      <span aria-live="polite">{copied ? "Copiado" : "Copiar"}</span>
    </Button>
  );
}

/** Lo mismo en un modal, para poner al lado de «Pagar con Mercado Pago». */
export function TransferButton({ size, ...details }: { size?: "sm" } & Parameters<typeof TransferDetails>[0]) {
  return (
    <Dialog>
      <DialogTrigger render={<Button type="button" variant="outline" size={size ?? "default"} />}>Pagar con transferencia</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pagar con transferencia</DialogTitle>
          <DialogDescription>Desde cualquier banco o billetera.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <TransferDetails {...details} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
