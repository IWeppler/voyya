import { formatARS, PLATFORM_CREDIT_REASON_LABELS } from "@pedilo/domain";
import { formatDateTime } from "@pedilo/web-utils";
import Link from "next/link";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { TableSkeleton } from "@/components/table-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminCall } from "@/lib/api";

import { CreditButtons } from "./credit-buttons";

const KIND_LABEL = { AUTO: "Automática", WELCOME: "Bienvenida", COUPON: "Cupón" } as const;

export default function PlatformPromotionsPage() {
  return (
    <>
      <PageHeader
        title="Promos de Voyya"
        description="Las paga Voyya: se suman a la del comercio y al comercio se le acredita el descuento en la liquidación."
        actions={
          <Link href="/promotions/new" className={buttonVariants()}>
            Nueva promo
          </Link>
        }
      />
      <Suspense fallback={null}>
        <HeldCredits />
      </Suspense>
      <Card>
        <CardContent>
          <Suspense fallback={<TableSkeleton />}>
            <PromotionsTable />
          </Suspense>
        </CardContent>
      </Card>
    </>
  );
}

const PAYMENT = { CASH: "Efectivo", TRANSFER: "Transferencia", MERCADO_PAGO: "Mercado Pago" } as const;

/** Descuentos que pagaría Voyya en pedidos con señales raras: no se acreditan hasta decidir (ADR 0129). */
async function HeldCredits() {
  const held = await adminCall((api) => api.GET("/v1/admin/platform-credits"));
  if (held.length === 0) return null;
  const byMerchant = Map.groupBy(held, (h) => h.merchant.id);
  return (
    <section aria-labelledby="held-title" className="grid gap-3">
      <div>
        <h2 id="held-title" className="font-medium">
          Créditos por revisar
        </h2>
        <p className="max-w-[75ch] text-sm text-pretty text-muted-foreground">
          Pedidos completados que podrían no ser reales. No se le acreditan al comercio hasta que decidas. Una señal no es una prueba: ante la duda, llamá al cliente.
        </p>
      </div>
      {[...byMerchant.values()].map((orders) => (
        <Card key={orders[0]!.merchant.id}>
          <CardContent className="grid gap-3 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Link href={`/merchants/${orders[0]!.merchant.id}`} className="font-medium underline-offset-2 hover:underline">
                  {orders[0]!.merchant.name}
                </Link>
                <p className="text-muted-foreground">
                  {orders.length} {orders.length === 1 ? "pedido" : "pedidos"} · {formatARS(orders.reduce((sum, o) => sum + o.discountMinor, 0))}
                </p>
              </div>
              {orders.length > 1 && <CreditButtons all orderIds={orders.map((o) => o.orderId)} />}
            </div>
            <ul className="divide-y rounded-lg border">
              {orders.map((o) => (
                <li key={o.orderId} className="flex flex-wrap items-start justify-between gap-3 p-3">
                  <div className="grid gap-0.5">
                    <p className="font-medium">
                      {o.code} · {formatARS(o.discountMinor)} de «{o.promotion}»
                    </p>
                    <p className="text-destructive">{o.reasons.map((r) => PLATFORM_CREDIT_REASON_LABELS[r]).join(" · ")}</p>
                    <p className="text-muted-foreground">
                      {o.customer.name} · {o.customer.phone}
                      {o.address && ` · ${o.address}`}
                    </p>
                    <p className="text-muted-foreground">
                      {formatDateTime(o.completedAt)} · completado en {o.minutes} min · {PAYMENT[o.paymentMethod]} · pagó {formatARS(o.totalMinor)}
                    </p>
                  </div>
                  <CreditButtons orderIds={[o.orderId]} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}

async function PromotionsTable() {
  const promotions = await adminCall((api) => api.GET("/v1/admin/platform-promotions"));
  if (promotions.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Todavía no hay promos de Voyya.</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Promo</TableHead>
          <TableHead>Tipo</TableHead>
          <TableHead>Alcance</TableHead>
          <TableHead className="text-right">Usos</TableHead>
          <TableHead className="text-right">Pagado por Voyya</TableHead>
          <TableHead>Estado</TableHead>
          <TableHead className="w-0">
            <span className="sr-only">Acciones</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {promotions.map((p) => (
          <TableRow key={p.id}>
            <TableCell>
              <span className="font-medium">{p.title}</span>
              <span className="block text-xs text-muted-foreground">
                {p.label}
                {p.code && ` · ${p.code}`}
              </span>
            </TableCell>
            <TableCell>{KIND_LABEL[p.kind]}</TableCell>
            <TableCell className="text-sm text-muted-foreground">
              {p.cityIds ? `${p.cityIds.length} ciudad${p.cityIds.length === 1 ? "" : "es"}` : "Todas las ciudades"}
              {p.merchantIds && ` · ${p.merchantIds.length} comercio${p.merchantIds.length === 1 ? "" : "s"}`}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {p.redemptionsCount}
              {p.maxRedemptions && ` / ${p.maxRedemptions}`}
            </TableCell>
            <TableCell className="text-right tabular-nums">{formatARS(p.fundedMinor)}</TableCell>
            <TableCell>
              <StatusBadge active={p.live} />
            </TableCell>
            <TableCell>
              <Link href={`/promotions/${p.id}`} className={buttonVariants({ variant: "ghost", size: "sm" })} aria-label={`Editar ${p.title}`}>
                Editar
              </Link>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
