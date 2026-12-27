"use client";

import type { MerchantClaim as Claim } from "@pedilo/api-client";
import { CLAIM_REASON_LABELS, type ClaimReason, type ClaimResolutionType, claimTodo, formatARS, isClaimOpen, toArgentineMobile } from "@pedilo/domain";
import { minorToPesosInput, parsePesosToMinor } from "@pedilo/web-utils";
import { Loader as LoaderCircle, Phone } from "reicon-react";
import Link from "next/link";
import { useState } from "react";
import { FaWhatsapp } from "react-icons/fa";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

import { ClaimDeadline, useBoardAction } from "../order-alerts";
import { Elapsed } from "../orders/elapsed";

import { markClaimRefunded, proposeClaimResolution, sendClaimMessage } from "./actions";

/** Lo más común según el motivo: va primero y resaltado. */
const SUGGESTED: Record<ClaimReason, ClaimResolutionType> = {
  MISSING_ITEM: "REFUND_PARTIAL",
  WRONG_ITEM: "RESEND",
  QUALITY: "REFUND_PARTIAL",
  DELAY: "REFUND_PARTIAL",
  NOT_DELIVERED: "REFUND_FULL",
  WRONG_CHARGE: "REFUND_PARTIAL",
};
const TYPES: ClaimResolutionType[] = ["REFUND_PARTIAL", "REFUND_FULL", "RESEND", "REPLACE", "REJECT"];
const OPTION: Record<ClaimResolutionType, string> = {
  REFUND_PARTIAL: "Devolver una parte",
  REFUND_FULL: "Devolver todo",
  RESEND: "Mandar de nuevo",
  REPLACE: "Cambiarlo",
  REJECT: "Rechazar",
};

/**
 * Un reclamo con todo para resolverlo sin salir de la pantalla (ADR 0117): qué pasó, qué se había
 * pedido, cómo hablar con el cliente y el paso que sigue.
 */
export function ClaimCard({ merchantId, claim: c, detail = false }: { merchantId: string; claim: Claim; detail?: boolean }) {
  const todo = claimTodo(c.status, c.events.at(-1));
  const mobile = toArgentineMobile(c.order.customer.phone);
  const messages = c.events.filter((e) => e.kind === "MESSAGE");
  const rejection = todo === "PROPOSE_AGAIN" ? c.events.findLast((e) => e.kind === "REJECTED") : undefined;

  return (
    <article className="@container rounded-xl border bg-card p-4 text-sm" aria-label={`Reclamo ${c.orderCode}`}>
      <div className="grid gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] @3xl:gap-8">
      <div className="grid content-start gap-3">
        <div className="grid gap-0.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 className="text-base font-semibold">{CLAIM_REASON_LABELS[c.reason]}</h3>
            {todo === "RESPOND" && <ClaimDeadline dueAt={c.merchantDueAt} />}
          </div>
          <p className="text-muted-foreground">
            {detail ? <span className="font-mono">{c.orderCode}</span> : (
              <Link href={`/m/${merchantId}/claims/${c.id}`} className="font-mono underline-offset-4 hover:underline" title="Ver el historial">{c.orderCode}</Link>
            )}
            {" · "}{c.order.customer.name}{" · "}<Elapsed since={c.createdAt} prefix="Reclamó" />
          </p>
          {c.sensitive && <Badge variant="destructive" className="mt-1">Salud o seguridad: lo gestiona Voyya</Badge>}
        </div>

        <p className="whitespace-pre-wrap">«{c.description}»</p>
        {c.evidence.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {c.evidence.map((url) => (
              <a key={url} href={url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- ya viene optimizada desde la API */}
                <img src={url} alt="Foto del reclamo" className="size-20 rounded-md object-cover" />
              </a>
            ))}
          </div>
        )}

        <div className="grid gap-1 rounded-lg bg-muted p-3">
          <ul className="grid gap-0.5">
            {c.order.items.map((i, n) => (
              <li key={n} className="flex justify-between gap-3">
                <span>{i.quantity} × {i.name}</span>
                <span className="text-muted-foreground tabular-nums">{formatARS(i.totalMinor)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between gap-3 border-t pt-1 font-medium">
            <span>
              Total
              {c.order.items.reduce((n, i) => n + i.totalMinor, 0) !== c.orderTotalMinor && <span className="font-normal text-muted-foreground"> con envío y descuentos</span>}
            </span>
            <span className="tabular-nums">{formatARS(c.orderTotalMinor)}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a href={`tel:${c.order.customer.phone.replace(/[^\d+]/g, "")}`} className={cn(buttonVariants({ variant: "outline" }))}>
            <Phone aria-hidden /> <span className="tabular-nums">{c.order.customer.phone}</span>
          </a>
          {mobile && (
            <a
              href={`https://wa.me/${mobile.slice(1)}?text=${encodeURIComponent(`Hola, te escribo por el reclamo de tu pedido ${c.orderCode}.`)}`}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ variant: "outline" }))}
            >
              <FaWhatsapp aria-hidden /> WhatsApp
            </a>
          )}
        </div>
      </div>

      <div className="grid content-start gap-4 @max-3xl:border-t @max-3xl:pt-4">
        {rejection && (
          <p>
            <span className="font-medium">No aceptó tu propuesta.</span>
            {rejection.body && <> «{rejection.body}»</>}
          </p>
        )}
        {(todo === "RESPOND" || todo === "PROPOSE_AGAIN") && !c.sensitive && <Propose merchantId={merchantId} claim={c} />}
        {todo === "REFUND" && <Refund merchantId={merchantId} claim={c} />}
        {isClaimOpen(c.status) && <Messages merchantId={merchantId} claim={c} messages={messages} />}
      </div>
      </div>
    </article>
  );
}

/** Elegir una salida y confirmarla: dos toques cuando no hace falta un monto. */
function Propose({ merchantId, claim: c }: { merchantId: string; claim: Claim }) {
  const [type, setType] = useState<ClaimResolutionType | null>(null);
  const [amount, setAmount] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [note, setNote] = useState("");
  const [state, action, pending] = useBoardAction(proposeClaimResolution.bind(null, merchantId, c.id));
  const suggested = SUGGESTED[c.reason];
  const options = [suggested, ...TYPES.filter((t) => t !== suggested)];

  const minor = parsePesosToMinor(amount);
  const amountOk = minor !== undefined && Number.isSafeInteger(minor) && minor > 0 && minor < c.orderTotalMinor;
  const ready = type === "REFUND_PARTIAL" ? amountOk : type === "REJECT" ? note.trim() !== "" : type !== null;

  const toggle = (index: number) => {
    const next = picked.includes(index) ? picked.filter((i) => i !== index) : [...picked, index];
    setPicked(next);
    const sum = next.reduce((n, i) => n + c.order.items[i]!.totalMinor, 0);
    setAmount(sum > 0 ? minorToPesosInput(sum) : "");
  };

  return (
    <form action={action} className="grid gap-3" aria-busy={pending}>
      <p className="font-medium">¿Cómo lo resolvés?</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Solución">
        {options.map((t) => (
          <Button
            key={t}
            type="button"
            variant={type === t || (type === null && t === suggested) ? "default" : "outline"}
            aria-pressed={type === t}
            onClick={() => setType(t)}
          >
            {OPTION[t]}
          </Button>
        ))}
      </div>
      {type && (
        <div className="grid gap-3">
          <input type="hidden" name="type" value={type} />
          {type === "REFUND_PARTIAL" && (
            <div className="grid gap-2">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Qué devolvés">
                {c.order.items.map((i, n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={picked.includes(n)}
                    onClick={() => toggle(n)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 transition-[background-color,scale] duration-150 ease-out active:scale-[0.97] motion-reduce:active:scale-100 pointer-coarse:py-2.5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                      picked.includes(n) ? "border-foreground bg-muted font-medium" : "hover:bg-muted",
                    )}
                  >
                    {i.name}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2">
                <span aria-hidden>$</span>
                <Input name="amount" inputMode="decimal" autoComplete="off" autoFocus required aria-label="Monto a devolver en pesos" className="max-w-40" value={amount} onChange={(e) => { setAmount(e.target.value); setPicked([]); }} />
              </label>
              {minor !== undefined && minor >= c.orderTotalMinor && <p className="text-xs text-destructive">Es todo el pedido o más: elegí «Devolver todo».</p>}
            </div>
          )}
          <Input
            name="note"
            maxLength={500}
            autoComplete="off"
            autoFocus={type === "REJECT"}
            required={type === "REJECT"}
            placeholder={type === "REJECT" ? "Contale por qué (obligatorio)" : "Mensaje para el cliente (opcional)"}
            aria-label={type === "REJECT" ? "Motivo del rechazo, lo ve el cliente" : "Mensaje para el cliente"}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button type="submit" size="lg" disabled={pending || !ready}>
            {pending && <LoaderCircle className="animate-spin" aria-hidden />}
            {type === "REFUND_FULL" && `Proponer devolver ${formatARS(c.orderTotalMinor)}`}
            {type === "REFUND_PARTIAL" && (amountOk ? `Proponer devolver ${formatARS(minor)}` : "Proponer devolución")}
            {type === "RESEND" && "Proponer mandarlo de nuevo"}
            {type === "REPLACE" && "Proponer cambiarlo"}
            {type === "REJECT" && "Rechazar el reclamo"}
          </Button>
          {state.message ? (
            <p role="alert" className="text-xs text-destructive">{state.message}</p>
          ) : (
            <p className="text-xs text-muted-foreground">Le llega ahora. Si no acepta, podés proponer otra cosa.</p>
          )}
        </div>
      )}
    </form>
  );
}

/** Aceptó la devolución: falta hacerla (o pedírsela a Mercado Pago, si pagó por ahí). */
function Refund({ merchantId, claim: c }: { merchantId: string; claim: Claim }) {
  const [note, setNote] = useState("");
  const [state, action, pending] = useBoardAction(markClaimRefunded.bind(null, merchantId, c.id));
  const amount = formatARS(c.proposal?.amountMinor ?? 0);
  const mercadoPago = c.order.paymentMethod === "MERCADO_PAGO";
  return (
    <form action={action} className="grid gap-3" aria-busy={pending}>
      <p className="font-medium">
        Aceptó. {mercadoPago ? `Falta devolverle ${amount} por Mercado Pago.` : `Devolvele ${amount} en efectivo o por transferencia.`}
      </p>
      {!mercadoPago && (
        <Input name="note" maxLength={300} autoComplete="off" placeholder="Nota (opcional), ej.: operación 1234" aria-label="Nota de la devolución" value={note} onChange={(e) => setNote(e.target.value)} />
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending && <LoaderCircle className="animate-spin" aria-hidden />}
        {mercadoPago ? `Devolver ${amount}` : `Ya le devolví ${amount}`}
      </Button>
      {state.message && <p role="alert" className="text-xs text-destructive">{state.message}</p>}
    </form>
  );
}

const WHO: Record<string, string> = { CUSTOMER: "Cliente", MERCHANT: "Vos", ADMIN: "Voyya", SYSTEM: "Voyya" };

/** Los últimos mensajes y dónde contestar. */
function Messages({ merchantId, claim: c, messages }: { merchantId: string; claim: Claim; messages: Claim["events"] }) {
  const [body, setBody] = useState("");
  const [state, action, pending] = useBoardAction(async (prev, formData) => {
    const result = await sendClaimMessage(merchantId, c.id, prev, formData);
    if (result.saved) setBody("");
    return result;
  });
  return (
    <div className="grid gap-2">
      {messages.length > 0 && (
        <ul className="grid gap-1.5">
          {messages.slice(-3).map((e) => (
            <li key={e.createdAt} className={cn("w-fit max-w-[85%] rounded-lg px-3 py-1.5 whitespace-pre-wrap", e.actor === "MERCHANT" ? "ml-auto bg-muted" : "border")}>
              <span className="block text-xs text-muted-foreground">{WHO[e.actor]}</span>
              {e.body}
            </li>
          ))}
        </ul>
      )}
      <form action={action} className="flex gap-2" aria-busy={pending}>
        <Input name="body" required maxLength={1000} autoComplete="off" placeholder="Escribile al cliente" aria-label="Mensaje para el cliente" value={body} onChange={(e) => setBody(e.target.value)} />
        <Button type="submit" variant="outline" disabled={pending || body.trim() === ""}>
          {pending && <LoaderCircle className="animate-spin" aria-hidden />}
          Enviar
        </Button>
      </form>
      {state.message && <p role="alert" className="text-xs text-destructive">{state.message}</p>}
    </div>
  );
}

