import type { MerchantOrder } from "@pedilo/api-client";
import { courierPeople, type DeliveryStatus, dispatchNeedsMerchant } from "@pedilo/domain";
import { Pin as MapPin, Phone } from "reicon-react";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { buttonVariants } from "@/components/ui/button";
import { getMyMerchant, merchantCall } from "@/lib/api";
import { cn } from "@/lib/utils";

import { DispatchPanel, ReleaseCourier } from "../orders/dispatch";
import { Elapsed } from "../orders/elapsed";

import { AddCourier } from "./add-courier";
import { People } from "./people";
import { TransitionButton } from "./transition-button";
import { WhoDelivers } from "./who-delivers";

type Props = PageProps<"/m/[merchantId]/couriers">;

export default function CouriersPage({ params }: Props) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <Couriers params={params} />
    </Suspense>
  );
}

type Dispatch = NonNullable<MerchantOrder["dispatch"]>;
/** La API tipa el estado como texto. */
const typed = (d: Dispatch) => ({ ...d, status: d.status as DeliveryStatus });

/**
 * El reparto de hoy (ADR 0116): lo que espera una decisión, quién está en la calle y las cuentas con
 * cada uno. Se actualiza sola con el pulso del tablero. Voyya registra las cuentas; se paga por fuera.
 */
async function Couriers({ params }: Pick<Props, "params">) {
  const { merchantId } = await params;
  const path = { params: { path: { merchantId } } };
  const [merchant, orders, balances, team] = await Promise.all([
    getMyMerchant(merchantId),
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/orders", { params: { path: { merchantId }, query: { scope: "active" } } }), {
      notFoundOn404: true,
    }),
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/courier-balances", path)),
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/couriers", path)),
  ]);
  const owner = merchant.role === "OWNER";

  const deliveries = orders
    .filter((o) => o.fulfillmentType === "DELIVERY" && (o.dispatch || o.status === "READY" || o.status === "PICKED_UP_BY_COURIER"))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const waiting = deliveries.filter((o) => (o.dispatch ? dispatchNeedsMerchant(typed(o.dispatch)) : o.status === "READY"));
  const running = deliveries.filter((o) => !waiting.includes(o));
  const people = courierPeople({
    team,
    balances,
    dispatches: deliveries.flatMap((o) => (o.dispatch ? [{ code: o.code, dispatch: typed(o.dispatch) }] : [])),
  });

  return (
    <>
      <PageHeader
        title="Repartidores"
        actions={
          <>
            <WhoDelivers merchantId={merchantId} value={merchant.deliveryCouriers} editable={owner} />
            {owner && <AddCourier merchantId={merchantId} />}
          </>
        }
      />

      {waiting.length > 0 && (
        <Section title="Para resolver" count={waiting.length}>
          {waiting.map((o) => (
            <DeliveryRow key={o.id} merchantId={merchantId} order={o}>
              <div className={cn("grid gap-2", !o.dispatch && "sm:grid-cols-[1.6fr_1fr]")}>
                <DispatchPanel merchantId={merchantId} order={o} />
                {!o.dispatch && <TransitionButton merchantId={merchantId} orderId={o.id} to="PICKED_UP_BY_COURIER" label="Ya salió" />}
              </div>
            </DeliveryRow>
          ))}
        </Section>
      )}

      <Section title="En curso" count={running.length} empty="Sin envíos en curso.">
        {running.map((o) => (
          <DeliveryRow key={o.id} merchantId={merchantId} order={o}>
            {o.dispatch?.courier ? (
              <div className="grid gap-2 text-sm">
                <OnTheStreet d={o.dispatch} courier={o.dispatch.courier} />
                <ReleaseCourier merchantId={merchantId} d={o.dispatch} />
              </div>
            ) : o.dispatch ? (
              <DispatchPanel merchantId={merchantId} order={o} />
            ) : (
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">Lo llevás vos</span>
                <TransitionButton merchantId={merchantId} orderId={o.id} to="DELIVERED" label="Entregado" adult={o.adult} />
              </div>
            )}
          </DeliveryRow>
        ))}
      </Section>

      <People merchantId={merchantId} people={people} owner={owner} />
    </>
  );
}

function Section({ title, count, empty, children }: { title: string; count: number; empty?: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        {title}
        {count > 0 && <span className="font-normal text-muted-foreground tabular-nums">{count}</span>}
      </h2>
      {count > 0 ? <ul className="divide-y rounded-xl border bg-card">{children}</ul> : <p className="text-sm text-muted-foreground">{empty}</p>}
    </section>
  );
}

/** Qué pedido es y hace cuánto está así, a la izquierda; qué hacer, a la derecha. */
function DeliveryRow({ merchantId, order: o, children }: { merchantId: string; order: MerchantOrder; children: ReactNode }) {
  const area = o.dispatch?.dropoff.area;
  return (
    <li className="grid gap-x-6 gap-y-2 px-3 py-2.5 md:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] md:items-center md:px-4">
      <div className="grid min-w-0 gap-0.5 text-sm">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <Link href={`/m/${merchantId}/orders`} className="font-mono text-base font-semibold underline-offset-4 hover:underline pointer-coarse:py-2">
            {o.code}
          </Link>
          <span className="min-w-0 truncate">{o.customer.name}</span>
        </div>
        <span className="text-muted-foreground tabular-nums">
          {area && `${area} · `}
          <Elapsed {...since(o)} />
        </span>
      </div>
      <div className="min-w-0">{children}</div>
    </li>
  );
}

/** Desde cuándo está en el paso en el que está. */
function since(o: MerchantOrder): { since: string; prefix: string } {
  const d = o.dispatch;
  if (d?.courier && d.pickedUpAt) return { since: d.pickedUpAt, prefix: "Retiró" };
  if (d?.courier && d.assignedAt) return { since: d.assignedAt, prefix: "Lo tomó" };
  const reached = o.events.findLast((e) => e.toStatus === o.status)?.createdAt ?? o.createdAt;
  return { since: reached, prefix: o.status === "READY" ? "Listo" : o.status === "PICKED_UP_BY_COURIER" ? "Salió" : "Aceptado" };
}

const STREET_LABELS: Partial<Record<DeliveryStatus, string>> = {
  ASSIGNED: "Lo tomó",
  ARRIVING_PICKUP: "Yendo al local",
  PICKED_UP: "En camino",
  ARRIVING_DROPOFF: "Llegando",
};

function OnTheStreet({ d, courier }: { d: Dispatch; courier: NonNullable<Dispatch["courier"]> }) {
  const at = d.courierLocation;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-sm">
      <div className="min-w-0">
        <p className="font-medium">
          {courier.name} <span className="font-normal text-muted-foreground">· {STREET_LABELS[d.status as DeliveryStatus]}</span>
        </p>
        {d.pin && (
          <p className="text-muted-foreground" title="Lo tiene el cliente y se lo da al repartidor al recibir">
            PIN <span className="font-mono tracking-widest text-foreground">{d.pin}</span>
          </p>
        )}
      </div>
      <div className="flex gap-2">
        {at && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${at.lat},${at.lng}`}
            target="_blank"
            rel="noreferrer"
            className={cn(buttonVariants({ variant: "outline" }))}
          >
            <MapPin aria-hidden /> Mapa
          </a>
        )}
        <a href={`tel:${courier.phone.replace(/[^\d+]/g, "")}`} className={cn(buttonVariants({ variant: "outline" }))} aria-label={`Llamar a ${courier.name}`}>
          <Phone aria-hidden /> {courier.phone}
        </a>
      </div>
    </div>
  );
}
