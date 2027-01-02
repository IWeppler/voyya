import { formatARS, ORDER_STATUS_LABELS, type OrderStatus } from "@pedilo/domain";
import { formatDateTime } from "@pedilo/web-utils";
import { Check } from "reicon-react";
import Link from "next/link";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { CallButtons } from "@/components/contacts/call-buttons";
import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminCall } from "@/lib/api";
import { cn } from "@/lib/utils";

import { PushSetup } from "./push-setup";
import { RetryRefund } from "./retry-refund";

/**
 * Pedidos en vivo y alertas (ADR 0060): lo que hay que atender ahora. Se recarga sola cada 15 s.
 * Un pedido que el comercio no vio en 3 minutos es alerta: hay que llamarlo.
 */
export default function LivePage() {
  return (
    <>
      <PageHeader
        title="En vivo"
        description="Lo que hay que atender ahora. Se actualiza sola cada 15 segundos."
      />
      <AutoRefresh />
      <PushSetup />
      <Suspense fallback={<TableSkeleton />}>
        <LiveSection />
      </Suspense>
    </>
  );
}

const minutesSince = (iso: string, now: number) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));

async function LiveSection() {
  const board = await adminCall((api) => api.GET("/v1/admin/live"));
  const now = new Date(board.generatedAt).getTime();
  const calm = board.waiting.length + board.blockedRefunds.length + board.webhookErrors.length === 0;
  const active = board.activeByStatus.reduce((n, s) => n + s.count, 0);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <Badge variant="outline" className="tabular-nums">
          {active} en curso
        </Badge>
        {board.activeByStatus.map((s) => (
          <Badge key={s.status} variant="secondary" className="tabular-nums">
            {ORDER_STATUS_LABELS[s.status as OrderStatus] ?? s.status}: {s.count}
          </Badge>
        ))}
      </div>

      {calm && (
        <p className="flex items-center justify-center gap-2 rounded-xl border py-12 text-sm">
          <Check className="size-4 text-(--pedilo-success)" aria-hidden /> Todo en orden
        </p>
      )}

      {board.waiting.length > 0 && (
        <Card className={cn(board.alertCount > 0 && "border-destructive")}>
          <CardHeader>
            <CardTitle>Pedidos sin aceptar</CardTitle>
            <CardDescription>
              Esperan que el comercio los acepte. «Sin ver» en rojo: nadie del comercio lo vio en 3 minutos. Llamá al comercio.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid divide-y md:hidden">
              {board.waiting.map((w) => (
                <li key={w.orderId} className="grid gap-3 py-4 first:pt-0 last:pb-0">
                  <div className="grid gap-1">
                    <div className="flex items-center justify-between gap-3">
                      {w.alert ? (
                        <Badge variant="destructive">Sin ver hace {minutesSince(w.placedAt, now)} min</Badge>
                      ) : (
                        <Badge variant="secondary">
                          {w.seenAt ? "Visto" : "Recién llegado"} · {minutesSince(w.placedAt, now)} min
                        </Badge>
                      )}
                      <Link href={`/orders/${w.orderId}`} className="-my-2 py-2 font-mono text-xs underline underline-offset-4">
                        {w.code}
                      </Link>
                    </div>
                    <div className="flex items-baseline justify-between gap-3 text-base font-medium">
                      <Link href={`/merchants/${w.merchant.id}`} className="truncate">
                        {w.merchant.name}
                      </Link>
                      <span className="shrink-0 tabular-nums">{formatARS(w.totalMinor)}</span>
                    </div>
                    {(w.scheduledFor ?? w.acceptDeadlineAt) && (
                      <p className="text-muted-foreground">
                        {[w.scheduledFor && `Programado ${formatDateTime(w.scheduledFor)}`, w.acceptDeadlineAt && `Vence ${formatDateTime(w.acceptDeadlineAt)}`].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                  <CallButtons name={w.merchant.name} phone={w.merchant.phone} urgent={w.alert} />
                </li>
              ))}
            </ul>
            <div className="max-md:hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pedido</TableHead>
                    <TableHead>Comercio</TableHead>
                    <TableHead>Teléfono</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Espera</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Vence</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {board.waiting.map((w) => (
                    <TableRow key={w.orderId} className={cn(w.alert && "bg-destructive/5")}>
                      <TableCell className="font-mono">
                        {w.code}
                        {w.scheduledFor && <span className="block text-xs text-muted-foreground">Programado {formatDateTime(w.scheduledFor)}</span>}
                      </TableCell>
                      <TableCell>
                        <Link href={`/merchants/${w.merchant.id}`} className="font-medium underline-offset-2 hover:underline">
                          {w.merchant.name}
                        </Link>
                      </TableCell>
                      <TableCell>
                        <a href={`tel:${w.merchant.phone.replace(/[^\d+]/g, "")}`} className="tabular-nums underline-offset-2 hover:underline">
                          {w.merchant.phone}
                        </a>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatARS(w.totalMinor)}</TableCell>
                      <TableCell className={cn("text-right tabular-nums", w.alert && "font-semibold text-destructive")}>
                        {minutesSince(w.placedAt, now)} min
                      </TableCell>
                      <TableCell>
                        {w.alert ? (
                          <Badge variant="destructive">Sin ver</Badge>
                        ) : w.seenAt ? (
                          <Badge variant="secondary">Visto</Badge>
                        ) : (
                          <Badge variant="outline">Recién llegado</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">{w.acceptDeadlineAt ? formatDateTime(w.acceptDeadlineAt) : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {board.blockedRefunds.length > 0 && (
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle>Reembolsos bloqueados</CardTitle>
            <CardDescription>
              Mercado Pago no pudo devolverle la plata al cliente (casi siempre por falta de saldo del comercio) o quedó para revisión manual. Cuando el comercio tenga saldo, reintentá: sale en menos de un minuto.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid divide-y md:hidden">
              {board.blockedRefunds.map((b) => (
                <li key={b.paymentId} className="grid gap-3 py-4 first:pt-0 last:pb-0">
                  <div className="grid gap-1">
                    <div className="flex items-center justify-between gap-3">
                      <Badge variant={b.status === "REFUND_BLOCKED" ? "destructive" : "secondary"}>
                        {b.status === "REFUND_BLOCKED" ? "Bloqueado" : "Revisión manual"}
                      </Badge>
                      <span className="font-mono text-xs">{b.code}</span>
                    </div>
                    <Link href={`/merchants/${b.merchant.id}`} className="truncate text-base font-medium">
                      {b.merchant.name}
                    </Link>
                    <p className="text-muted-foreground tabular-nums">
                      Devuelto {formatARS(b.refundedMinor)} de {formatARS(b.amountMinor)} · desde {formatDateTime(b.updatedAt)}
                    </p>
                    {b.lastError && <p className="break-words text-muted-foreground">{b.lastError}</p>}
                  </div>
                  <CallButtons name={b.merchant.name} phone={b.merchant.phone} />
                  {b.retryable && <RetryRefund paymentId={b.paymentId} />}
                </li>
              ))}
            </ul>
            <div className="max-md:hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Pedido</TableHead>
                    <TableHead>Comercio</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Pagado</TableHead>
                    <TableHead className="text-right">Devuelto</TableHead>
                    <TableHead>Último error</TableHead>
                    <TableHead className="text-right">Desde</TableHead>
                    <TableHead>
                      <span className="sr-only">Acciones</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {board.blockedRefunds.map((b) => (
                    <TableRow key={b.paymentId}>
                      <TableCell className="font-mono">{b.code}</TableCell>
                      <TableCell>
                        <Link href={`/merchants/${b.merchant.id}`} className="font-medium underline-offset-2 hover:underline">
                          {b.merchant.name}
                        </Link>
                        <span className="block text-xs text-muted-foreground tabular-nums">{b.merchant.phone}</span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={b.status === "REFUND_BLOCKED" ? "destructive" : "secondary"}>
                          {b.status === "REFUND_BLOCKED" ? "Bloqueado" : "Revisión manual"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{formatARS(b.amountMinor)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatARS(b.refundedMinor)}</TableCell>
                      <TableCell className="max-w-64 truncate text-muted-foreground" title={b.lastError ?? undefined}>
                        {b.lastError ?? "—"}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">{formatDateTime(b.updatedAt)}</TableCell>
                      <TableCell>{b.retryable && <RetryRefund paymentId={b.paymentId} />}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {board.webhookErrors.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Avisos de Mercado Pago con error</CardTitle>
            <CardDescription>De los últimos 7 días. Fallaron o llevan más de 5 minutos sin procesarse: puede haber un pago sin registrar.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid divide-y md:hidden">
              {board.webhookErrors.map((w) => (
                <li key={w.id} className="grid gap-1 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{w.topic}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{formatDateTime(w.createdAt)}</span>
                  </div>
                  <p className="break-words text-muted-foreground">{w.error ?? "Sin procesar"}</p>
                  <p className="font-mono text-xs break-all text-muted-foreground">{w.dataId}</p>
                </li>
              ))}
            </ul>
            <div className="max-md:hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tema</TableHead>
                    <TableHead>Id en Mercado Pago</TableHead>
                    <TableHead>Error</TableHead>
                    <TableHead className="text-right">Recibido</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {board.webhookErrors.map((w) => (
                    <TableRow key={w.id}>
                      <TableCell>{w.topic}</TableCell>
                      <TableCell className="font-mono text-xs">{w.dataId}</TableCell>
                      <TableCell className="max-w-80 truncate text-muted-foreground" title={w.error ?? undefined}>
                        {w.error ?? "Sin procesar"}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">{formatDateTime(w.createdAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
