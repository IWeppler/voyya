import type { MerchantOrder as Order } from "@pedilo/api-client";
import {
  ageRefusalReason,
  cashDueMinor,
  type CourierCash,
  formatARS,
  groupCourierCash,
  isOrderFinal,
  merchantOrderActions,
  ORDER_STATUS_LABELS,
} from "@pedilo/domain";
import { formatDateTime, formatSlot } from "@pedilo/web-utils";
import { Bicycle as Bike, Pin as MapPin, ShoppingBag } from "reicon-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { pageParam, Pagination } from "@/components/pagination";
import { TableSkeleton } from "@/components/table-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { getMyMerchant, merchantCall } from "@/lib/api";
import { cn } from "@/lib/utils";

import { AlertsIntro, AlertsOffNotice, InstallInvite } from "../order-alerts";
import { OrderBoard, OrderMovesProvider } from "./board";
import { TONE, toneOf } from "./columns";
import { CourierRating } from "./courier-rating";
import { Deadline } from "./deadline";
import { OrderChatButton } from "./chat";
import { DispatchPanel, SearchingDot } from "./dispatch";
import { Elapsed } from "./elapsed";
import { OrderActions } from "./order-actions";
import { PaymentConfirm, PaymentDifference } from "./payment-confirm";
import { PrintButton } from "./print";
import { ReceiveCash } from "./receive-cash";

type Props = PageProps<"/m/[merchantId]/orders">;

export default function OrdersPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <Orders params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Programado aceptado que todavía no se empezó: espera arriba del tablero, no en la cocina. */
const waitingSchedule = (o: Order) => o.status === "ACCEPTED" && o.scheduledFor !== null;
/** Minutos hasta una hora (negativo si ya pasó). */
const minutesUntil = (iso: string) => Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
/** Entre los que faltan responder, primero el que vence antes. */
const soonestDeadline = (a: Order, b: Order) => (a.acceptDeadlineAt ?? "9").localeCompare(b.acceptDeadlineAt ?? "9");
/** Con menos de una hora para el horario, el programado se avisa: hay que empezarlo. */
const SCHEDULE_ALERT_MINUTES = 60;
const scheduleDue = (o: Order) => waitingSchedule(o) && minutesUntil(o.scheduledFor!) <= SCHEDULE_ALERT_MINUTES;

const searchingCourier = (o: Order) =>
  o.dispatch?.status === "OFFERED" || o.dispatch?.status === "OFFER_EXPIRED";
/** El efectivo lo cobró un repartidor de Voyya y te lo tiene que traer. */
const courierHasCash = (o: Order) => o.paymentMethod === "CASH" && o.dispatch?.status === "DELIVERED" && Boolean(o.dispatch.courier) && o.dispatch.cashToCollectMinor > 0;

/** Filas completas con tres y con dos columnas. */
const PAGE_SIZE = 12;
/** Cuántos «Por cobrar» se fijan arriba de los finalizados; el resto, con el filtro. */
const PINNED_UNPAID = 6;

async function Orders({
  params,
  searchParams,
}: Pick<Props, "params" | "searchParams">) {
  const [{ merchantId }, query] = await Promise.all([params, searchParams]);
  const scope = query.scope === "done" ? "done" : "active";
  const page = pageParam(query.page);
  // Finalizados, solo lo que falta cobrar.
  const onlyUnpaid = scope === "done" && query.filter === "unpaid";
  const unpaidHref = `/m/${merchantId}/orders?scope=done&filter=unpaid`;
  const doneHref = (to: number) => `/m/${merchantId}/orders?scope=done${to > 1 ? `&page=${to}` : ""}`;
  const list = (of: "active" | "unpaid") =>
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/orders", { params: { path: { merchantId }, query: { scope: of } } }), {
      notFoundOn404: true,
    });
  // Lo entregado sin cobrar va aparte (ADR 0118): fijado arriba de los finalizados hasta que recibís la plata.
  const [{ orders, total }, unpaid, merchant] = await Promise.all([
    onlyUnpaid
      ? { orders: [], total: 0 }
      : scope === "done"
        ? merchantCall(
            (api) =>
              api.GET("/v1/merchants/{merchantId}/orders/finished", {
                params: { path: { merchantId }, query: { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE } },
              }),
            { notFoundOn404: true },
          )
        : list("active").then((active) => ({ orders: active, total: active.length })),
    list("unpaid"),
    getMyMerchant(merchantId),
  ]);
  // Un link a una página que ya no existe lleva a la última.
  if (scope === "done" && orders.length === 0 && total > 0) redirect(doneHref(Math.ceil(total / PAGE_SIZE)));
  const prep = merchant.prepMinutes;
  const oldestFirst = [...orders].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  const searching = orders.filter(searchingCourier).length;
  const scheduled = oldestFirst
    .filter(waitingSchedule)
    .sort((a, b) => a.scheduledFor!.localeCompare(b.scheduledFor!));
  const due = scheduled.filter(scheduleDue).length;
  const money = scope === "done" && (onlyUnpaid || page === 1) ? moneyCards(unpaid, merchantId) : [];
  const pinned = onlyUnpaid ? money : money.slice(0, PINNED_UNPAID);

  return (
    <OrderMovesProvider>
      <PageHeader title="Pedidos" />
      {scope === "active" && (
        <>
          <AlertsIntro />
          <AlertsOffNotice />
          <InstallInvite />
        </>
      )}
      <div data-wide className="flex flex-wrap items-center gap-2">
        <nav
          className="inline-flex w-fit rounded-lg bg-muted p-1"
          aria-label="Pedidos"
        >
          {(
            [
              [
                "active",
                `En curso${scope === "active" && orders.length ? ` (${orders.length})` : ""}`,
              ],
              ["done", "Finalizados"],
            ] as const
          ).map(([value, label]) => (
            <Link
              key={value}
              href={`/m/${merchantId}/orders?scope=${value}`}
              aria-current={scope === value ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium pointer-coarse:py-2.5",
                scope === value
                  ? "bg-background shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
              {value === "done" && unpaid.length > 0 && (
                <span
                  className="grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1.5 text-xs font-semibold text-amber-950 tabular-nums"
                  title={`${unpaid.length} por cobrar`}
                >
                  {unpaid.length}
                  <span className="sr-only"> por cobrar</span>
                </span>
              )}
            </Link>
          ))}
        </nav>
        {searching > 0 && (
          <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-sm font-medium">
            <SearchingDot />{" "}
            {searching === 1
              ? "1 pedido busca repartidor"
              : `${searching} pedidos buscan repartidor`}
          </span>
        )}
        {due > 0 && (
          <span className="inline-flex items-center rounded-full bg-red-100 px-3 py-1 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-200">
            {due === 1 ? "1 programado para empezar ya" : `${due} programados para empezar ya`}
          </span>
        )}
        {scope === "done" && (
          <nav className="flex gap-1.5" aria-label="Filtrar finalizados">
            {(
              [
                [false, "Todos", doneHref(1)],
                [true, "Por cobrar", unpaidHref],
              ] as const
            ).map(([value, label, href]) => (
              <Link
                key={label}
                href={href}
                aria-current={onlyUnpaid === value ? "true" : undefined}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm font-medium pointer-coarse:py-2.5",
                  onlyUnpaid === value ? "border-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
        )}
      </div>

      {orders.length === 0 && pinned.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {scope === "active"
            ? "No hay pedidos en curso. Los nuevos aparecen acá y suenan."
            : onlyUnpaid
              ? "No te falta cobrar nada."
              : "Todavía no hay pedidos finalizados."}
        </p>
      )}

      {scope === "active" ? (
        orders.length > 0 && (
          <OrderBoard
            // Los programados que esperan, por horario; los nuevos, primero el que antes vence; el resto, del más viejo al más nuevo.
            orders={[
              ...scheduled,
              ...oldestFirst.filter((o) => o.status === "PLACED").sort(soonestDeadline),
              ...oldestFirst.filter((o) => !waitingSchedule(o) && o.status !== "PLACED"),
            ].map((o) => ({
              id: o.id,
              status: o.status,
              scheduled: o.scheduledFor !== null,
              card: (
                <OrderCard
                  order={o}
                  merchantId={merchantId}
                  prep={prep}
                  showStatus={!waitingSchedule(o) && o.status === "ACCEPTED"}
                />
              ),
            }))}
          />
        )
      ) : (
        <div className="@container grid grid-cols-1 gap-4">
          {pinned.length > 0 && (
            <section aria-label="Por cobrar" className="grid grid-cols-1 gap-2.5">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                Por cobrar
                <span className="font-normal text-muted-foreground tabular-nums">{formatARS(unpaid.reduce((sum, o) => sum + dueOf(o), 0))}</span>
              </h2>
              <div className="grid grid-cols-1 items-start gap-3 @3xl:grid-cols-2 @[56rem]:grid-cols-3">{pinned}</div>
              {pinned.length < money.length && (
                <Link href={unpaidHref} className="w-fit text-sm font-medium underline underline-offset-4 pointer-coarse:py-2">
                  Ver los {money.length}
                </Link>
              )}
            </section>
          )}
          {pinned.length > 0 && orders.length > 0 && <h2 className="mt-2 text-sm font-semibold">Terminados</h2>}
          <div className="grid grid-cols-1 gap-3 @3xl:grid-cols-2 @[56rem]:grid-cols-3">
            {/* Del más nuevo al más viejo. */}
            {orders.map((o) => (
              <OrderCard
                key={o.id}
                order={o}
                merchantId={merchantId}
                prep={prep}
                showStatus
              />
            ))}
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} label="Páginas de pedidos finalizados" href={doneHref} scroll />
        </div>
      )}
    </OrderMovesProvider>
  );
}

/** Una transferencia ya pudo llegar entera: ahí se confirma el total y lo +18 se devuelve. */
const dueOf = (o: Order) => (o.paymentMethod === "CASH" ? cashDueMinor(o) : o.totalMinor);

/** «Por cobrar» (ADR 0118): los pedidos de un mismo repartidor quedan juntos, porque trae todo de una vez. */
function moneyCards(unpaid: Order[], merchantId: string) {
  const byId = new Map(unpaid.map((o) => [o.id, o]));
  const groups = groupCourierCash(
    unpaid.filter(courierHasCash).map((o) => ({
      id: o.id,
      code: o.code,
      courier: o.dispatch!.courier!,
      cashMinor: o.dispatch!.cashToCollectMinor,
      feeMinor: o.dispatch!.courierFeeMinor + o.dispatch!.tipMinor,
      deliveredAt: o.dispatch!.deliveredAt ?? o.updatedAt,
    })),
  );
  return [
    ...groups.flatMap((group) => group.orders.map((o) => <MoneyCard key={o.id} order={byId.get(o.id)!} merchantId={merchantId} group={group} />)),
    ...unpaid.filter((o) => !courierHasCash(o)).map((o) => <MoneyCard key={o.id} order={o} merchantId={merchantId} />),
  ];
}

/** Ya se entregó: quién tiene la plata, hace cuánto y recibirla. Qué llevaba está en el detalle. */
function MoneyCard({ order: o, merchantId, group }: { order: Order; merchantId: string; group?: CourierCash }) {
  const pickup = o.fulfillmentType === "PICKUP";
  const where = group
    ? `Lo tiene ${group.courier.name}`
    : o.paymentMethod === "TRANSFER"
      ? "Transferencia a confirmar"
      : pickup
        ? "Efectivo del mostrador"
        : "Efectivo: lo llevaste vos";
  return (
    <Card className="gap-0 border-l-4 border-l-amber-500 py-0">
      <CardContent className="grid grid-cols-1 gap-3 p-3 text-sm break-words">
        <div className="grid gap-1">
          <div className="flex items-start justify-between gap-3">
            <span className="font-mono text-base font-semibold">{o.code}</span>
            <span className="shrink-0 text-base font-semibold tabular-nums">{formatARS(dueOf(o))}</span>
          </div>
          <p className="font-medium">{where}</p>
          <p className="text-muted-foreground tabular-nums">
            {o.customer.name} · <Elapsed since={reachedAt(o, o.status) ?? o.updatedAt} prefix={pickup ? "Retiró" : "Entregado"} />
          </p>
        </div>
        {o.ageCheck && o.ageCheck.result !== "VERIFIED" && (
          <p className="rounded-md bg-amber-50 px-2 py-1.5 text-amber-950">
            {ageRefusalReason(o.ageCheck.result)}.
            {o.adult &&
              o.adult.amountMinor > 0 &&
              (o.paymentMethod === "CASH"
                ? ` Ya descontamos ${formatARS(o.adult.amountMinor)}.`
                : ` Son ${formatARS(o.adult.amountMinor)}: si ya lo pagaron, devolvéselo.`)}
          </p>
        )}
        {group ? (
          <ReceiveCash merchantId={merchantId} group={group} />
        ) : (
          <PaymentConfirm merchantId={merchantId} orderId={o.id} method={o.paymentMethod as "CASH" | "TRANSFER"} totalMinor={dueOf(o)} main />
        )}
        {o.chatUnread > 0 && <OrderChatButton merchantId={merchantId} orderId={o.id} unread={o.chatUnread} />}
        <PaymentDetails o={o} />
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------

/** Pasados 5 minutos de aceptado, el comercio ya no cancela solo: lo hace Voyya (ADR 0038). */
const CANCEL_WINDOW_MS = 5 * 60 * 1000;
function cancelWindowClosed(o: Order): boolean {
  const accepted = o.events.find((e) => e.toStatus === "ACCEPTED");
  return (
    Boolean(accepted) &&
    Date.now() - new Date(accepted!.createdAt).getTime() > CANCEL_WINDOW_MS
  );
}

const BY_COURIER: string[] = [
  "PICKED_UP_BY_COURIER",
  "DELIVERED",
  "DELIVERY_FAILED",
];

const PAYMENT_LABELS: Record<Order["paymentMethod"], string> = {
  CASH: "Efectivo",
  TRANSFER: "Transferencia",
  MERCADO_PAGO: "Mercado Pago",
};

function PaymentChip({ o }: { o: Order }) {
  const paid = o.paymentStatus === "APPROVED";
  const pending = o.paymentStatus === "PENDING";
  // El efectivo lo cobra el repartidor de Voyya y te lo trae: se dice acá y en ningún otro lado.
  const courierCollects = pending && o.paymentMethod === "CASH" && (o.dispatch?.cashToCollectMinor ?? 0) > 0;
  const label: Record<Order["paymentMethod"], [paid: string, pending: string]> =
    {
      CASH: ["Efectivo cobrado", "Cobrar en efectivo"],
      TRANSFER: ["Transferencia recibida", "Transferencia a confirmar"],
      MERCADO_PAGO: ["Pagado con Mercado Pago", "Mercado Pago en proceso"],
    };
  const text = courierCollects
    ? "Efectivo: lo cobra el repartidor"
    : paid
    ? label[o.paymentMethod][0]
    : pending
      ? label[o.paymentMethod][1]
      : o.paymentStatus === "CANCELLED"
        ? `${PAYMENT_LABELS[o.paymentMethod]}: no se cobró`
        : PAYMENT_LABELS[o.paymentMethod];
  return (
    <span
      className={cn(
        "rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap",
        paid
          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
          : pending
            ? "border border-border text-foreground"
            : "bg-muted text-muted-foreground",
      )}
    >
      {text}
    </span>
  );
}

/** Sin tiempo de preparación cargado, se espera que la cocina tarde esto. */
const DEFAULT_PREP_MINUTES = 20;
/** Cuánto puede esperar un pedido listo: el repartidor, o el cliente que pasa a retirar. */
const READY_BUDGET = { DELIVERY: 10, PICKUP: 20 } as const;
/** Cuánto se espera que tarde la entrega una vez que salió. */
const OUT_BUDGET = 30;

const reachedAt = (o: Order, status: Order["status"]) => o.events.find((e) => e.toStatus === status)?.createdAt;

/**
 * El reloj de la tarjeta: cuánto lleva el pedido en su columna (no desde que entró) y cuánto se
 * espera que dure esa etapa. Así un pedido que acaba de quedar listo no se ve rojo por la cocina.
 */
function stageClock(o: Order, prep: number | null): { since: string; prefix: string; budget: number | null } {
  switch (toneOf(o.status)) {
    case "accepted":
    case "preparing": {
      if (waitingSchedule(o)) return { since: reachedAt(o, "ACCEPTED") ?? o.createdAt, prefix: "Aceptado", budget: null };
      // Un programado se cuenta desde que se empezó, no desde que se aceptó (puede ser el día anterior).
      const started = o.scheduledFor ? reachedAt(o, "PREPARING") : undefined;
      return {
        since: started ?? reachedAt(o, "ACCEPTED") ?? o.createdAt,
        prefix: started ? "Empezado" : "Aceptado",
        budget: prep ?? DEFAULT_PREP_MINUTES,
      };
    }
    case "ready":
      return { since: reachedAt(o, "READY") ?? o.createdAt, prefix: "Listo", budget: READY_BUDGET[o.fulfillmentType] };
    case "out":
      return { since: reachedAt(o, "PICKED_UP_BY_COURIER") ?? o.createdAt, prefix: "Salió", budget: OUT_BUDGET };
    default:
      // Nuevos: lo que corre es el plazo para aceptar (Deadline), que ya avisa en rojo.
      return { since: o.createdAt, prefix: "Entró", budget: null };
  }
}

function OrderCard({
  order: o,
  merchantId,
  prep,
  showStatus = false,
}: {
  order: Order;
  merchantId: string;
  prep: number | null;
  showStatus?: boolean;
}) {
  const tone = toneOf(o.status);
  const isNew = o.status === "PLACED";
  const final = isOrderFinal(o.status);
  const change =
    o.paymentMethod === "CASH" &&
    o.cashPaysWithMinor !== null &&
    o.cashPaysWithMinor > o.totalMinor;
  // Entregado, se cobra desde «Por cobrar» (MoneyCard).
  const canConfirmPayment =
    o.paymentStatus === "PENDING" &&
    (o.paymentMethod === "TRANSFER" || (o.paymentMethod === "CASH" && cashInHand(o)));
  const due = scheduleDue(o);
  const kitchen = tone === "accepted" || tone === "preparing";
  // Chat con el cliente (ADR 0058): mientras el pedido sigue, o si dejó algo sin leer.
  const hasChat = (!final || o.chatUnread > 0) && o.status !== "PENDING_PAYMENT";

  // Con repartidor de Voyya, salida y entrega las marca su app (ADR 0014).
  const allActions = merchantOrderActions(o.status, o.fulfillmentType).filter(
    (a) => !o.dispatch || !BY_COURIER.includes(a.to),
  );
  const cancelLocked = cancelWindowClosed(o) && allActions.some((a) => a.to === "CANCELLED");
  // Listo para enviar y sin repartidor: lo principal es pedirlo; mandarlo por cuenta propia queda segundo.
  const courierFirst = o.status === "READY" && o.fulfillmentType === "DELIVERY" && !o.dispatch;

  return (
    <Card
      className={cn(
        "gap-0 border-l-4 py-0",
        TONE[tone].border,
        // Recién movida y guardando: ya toma el color de la columna nueva (ver `OrderBoard`).
        "group-data-[moving=kitchen]/order:border-l-amber-500 group-data-[moving=out]/order:border-l-violet-500 group-data-[moving=ready]/order:border-l-emerald-500",
      )}
    >
      {/* Una columna minmax(0,1fr): nada de adentro puede ensanchar la tarjeta y quedar cortado. */}
      <CardContent className="grid grid-cols-1 gap-3 p-3 text-sm break-words">
        {/* Lo principal: código, importe y cuánto lleva en esta etapa. */}
        <div className="grid gap-1">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="font-mono text-base font-semibold">
                {o.code}
              </span>
              {showStatus && (
                <span
                  className={cn(
                    "rounded px-1.5 py-0.5 text-xs font-medium group-data-[moving]/order:hidden",
                    TONE[tone].badge,
                  )}
                >
                  {ORDER_STATUS_LABELS[o.status]}
                </span>
              )}
              {isNew && !o.acknowledgedAt && (
                <span className="rounded bg-red-600 px-1.5 py-0.5 text-xs font-medium text-white group-data-[moving]/order:hidden">
                  Sin ver
                </span>
              )}
            </div>
            <span className="shrink-0 text-base font-semibold tabular-nums">
              {formatARS(o.totalMinor)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
            {isNew && o.acceptDeadlineAt ? (
              <span className="font-medium text-red-700 tabular-nums group-data-[moving]/order:hidden dark:text-red-300">
                <Deadline at={o.acceptDeadlineAt} />
              </span>
            ) : (
              <span className="tabular-nums">{final ? formatDateTime(o.updatedAt) : <Elapsed {...stageClock(o, prep)} />}</span>
            )}
            <span className="inline-flex items-center gap-1">
              {o.fulfillmentType === "PICKUP" ? (
                <ShoppingBag className="size-3.5" aria-hidden />
              ) : (
                <Bike className="size-3.5" aria-hidden />
              )}
              {o.fulfillmentType === "PICKUP" ? "Retira" : "Envío"}
            </span>
            <PaymentChip o={o} />
          </div>
          {o.scheduledFor && (
            <p className={cn("text-sm font-medium", due && "text-red-700 dark:text-red-300")}>
              Para las {formatSlot(o.scheduledFor)}
              {waitingSchedule(o) && <ScheduleHint scheduledFor={o.scheduledFor} />}
            </p>
          )}
        </div>

        {/* Qué preparar: sin precios, que en la cocina no hacen falta. */}
        <ul className="grid gap-1.5 text-base leading-snug">
          {o.items.map((item) => {
            const extras = [
              ...item.comboItems.map(
                (c) => `${c.quantity > 1 ? `${c.quantity}× ` : ""}${c.name}`,
              ),
              ...item.options.map(
                (op) =>
                  `${op.quantity > 1 ? `${op.quantity}× ` : ""}${op.name}`,
              ),
            ];
            return (
              <li key={item.id}>
                <span>
                  <span className="font-semibold tabular-nums">{item.quantity}×</span> {item.productName}
                  {item.variantName && ` (${item.variantName})`}
                </span>
                {extras.length > 0 && (
                  <span className="block text-sm text-muted-foreground">
                    {extras.join(", ")}
                  </span>
                )}
                {item.notes && (
                  <span className="block text-sm font-medium text-amber-800 dark:text-amber-300">
                    «{item.notes}»
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        {/* Lo que no se puede pasar por alto. */}
        {(o.notes || (o.ageConfirmed && !o.ageCheck) || change) && (
          <div className="grid gap-0.5 rounded-md bg-amber-50 px-2.5 py-1.5 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
            {o.notes && <p>«{o.notes}»</p>}
            {o.ageConfirmed && !o.ageCheck && (
              <p className="font-medium">Tiene productos +18: pedir DNI.</p>
            )}
            {change && (
              <p>
                Paga con {formatARS(o.cashPaysWithMinor!)}: llevar{" "}
                {formatARS(o.cashPaysWithMinor! - o.totalMinor)} de vuelto.
              </p>
            )}
          </div>
        )}

        {/* Cliente y destino: la dirección es lo que se mira al despachar. */}
        <div className="grid gap-0.5">
          {/* El teléfono llega solo con un envío en curso sin repartidor de Voyya (cadete propio, ADR 0077). */}
          <p>
            <span className="font-medium">{o.customer.name}</span>
            {o.customer.phone && (
              <>
                <span className="text-muted-foreground"> · </span>
                <PhoneLink phone={o.customer.phone} />
              </>
            )}
          </p>
          {o.recipient && (
            <p>
              Recibe <span className="font-medium">{o.recipient.name}</span>
              {o.recipient.phone && (
                <>
                  {" · "}
                  <PhoneLink phone={o.recipient.phone} />
                </>
              )}
            </p>
          )}
          {o.delivery && (
            <p className="flex items-start gap-1">
              <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>
                {o.delivery.location ? (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${o.delivery.location.lat},${o.delivery.location.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="underline-offset-2 hover:underline pointer-coarse:py-2"
                  >
                    {o.delivery.addressLine}
                  </a>
                ) : (
                  o.delivery.addressLine
                )}
                {o.delivery.addressNotes && (
                  <span className="text-muted-foreground"> ({o.delivery.addressNotes})</span>
                )}
              </span>
            </p>
          )}
        </div>

        {/* En cocina se puede pedir antes, para que llegue justo; en «Listos» es lo que sigue. */}
        {!final && <DispatchPanel merchantId={merchantId} order={o} early={tone !== "ready"} />}
        {o.ageCheck && o.ageCheck.result !== "VERIFIED" && final && o.status !== "CANCELLED" && o.status !== "DELIVERY_FAILED" && (
          <p className="font-medium">
            {ageRefusalReason(o.ageCheck.result)}.{o.adult && o.adult.amountMinor > 0 && ` Son ${formatARS(o.adult.amountMinor)}: si ya lo pagaron, devolvéselo.`}
          </p>
        )}
        {o.statusReason && final && (
          <p className="text-muted-foreground">Motivo: {o.statusReason}</p>
        )}
        {o.dispatch?.courier &&
          o.courierRating &&
          (o.courierRating.stars !== null ||
            o.courierRating.ratableUntil !== null) && (
            <CourierRating
              merchantId={merchantId}
              deliveryId={o.dispatch.id}
              courierName={o.dispatch.courier.name}
              stars={o.courierRating.stars}
            />
          )}

        <OrderActions
          merchantId={merchantId}
          orderId={o.id}
          status={o.status}
          fulfillment={o.fulfillmentType}
          scheduled={o.scheduledFor !== null}
          adult={o.adult}
          actions={allActions.filter((a) => a.to !== "CANCELLED" || !cancelLocked)}
          demotePrimary={courierFirst ? "Ya salió (lo llevo yo)" : undefined}
          cancelLockedHint={cancelLocked ? "Ya no lo podés cancelar vos: escribinos con el código del pedido." : undefined}
          printOn={o.scheduledFor ? "PREPARING" : "ACCEPTED"}
          extra={
            (hasChat || kitchen || tone === "ready" || canConfirmPayment) && (
              <>
                {hasChat && <OrderChatButton merchantId={merchantId} orderId={o.id} unread={o.chatUnread} />}
                {/* En cocina, la comanda; listo para salir, el ticket de la bolsa. */}
                {kitchen && <PrintButton merchantId={merchantId} orderId={o.id} kind="kitchen" label="Comanda" />}
                {tone === "ready" && <PrintButton merchantId={merchantId} orderId={o.id} kind="ticket" label="Ticket" />}
                {canConfirmPayment && (
                  <PaymentConfirm
                    merchantId={merchantId}
                    orderId={o.id}
                    method={o.paymentMethod as "CASH" | "TRANSFER"}
                    totalMinor={o.totalMinor}
                  />
                )}
              </>
            )
          }
        />

        <PaymentDetails o={o} />
      </CardContent>
    </Card>
  );
}

/**
 * Cuándo el efectivo ya puede estar en la mano del comercio: al retirar el cliente, en el envío
 * propio cuando sale o se entrega. Con un repartidor de Voyya se recibe desde «Por cobrar».
 */
function cashInHand(o: Order): boolean {
  if (o.dispatch?.courier) return false;
  return ["READY_FOR_PICKUP", "PICKED_UP", "PICKED_UP_BY_COURIER", "DELIVERED"].includes(o.status);
}

/** «· empezalo en 25 min» / «· empezalo ya» para un programado que espera. */
function ScheduleHint({ scheduledFor }: { scheduledFor: string }) {
  const left = minutesUntil(scheduledFor) - SCHEDULE_ALERT_MINUTES;
  return <> · {left > 0 ? `empezalo en ${left >= 60 ? `${Math.floor(left / 60)} h ${left % 60} min` : `${left} min`}` : "empezalo ya"}</>;
}

/** Desglose del cobro, promos, transferencia y comisión: plegado, porque se consulta poco. */
function PaymentDetails({ o }: { o: Order }) {
  return (
    // Abierto si hay una transferencia por confirmar: ahí está el comprobante.
    <details
      className="group text-xs text-muted-foreground"
      open={o.paymentMethod === "TRANSFER" && o.paymentStatus === "PENDING"}
    >
      <summary className="cursor-pointer select-none hover:text-foreground pointer-coarse:py-2">
        Detalle del cobro
      </summary>
      <div className="mt-2 grid gap-1.5">
        <ul className="grid gap-0.5">
          {o.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-3">
              <span>
                {item.quantity}× {item.productName}
              </span>
              <span className="tabular-nums">{formatARS(item.totalMinor)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-3 border-t pt-0.5">
            <span>Subtotal</span>
            <span className="tabular-nums">{formatARS(o.subtotalMinor)}</span>
          </li>
          {o.discountMinor > 0 && (
            <li className="flex justify-between gap-3">
              <span>
                {o.promotion?.code
                  ? `Cupón ${o.promotion.code}`
                  : (o.promotion?.title ?? "Promoción")}
              </span>
              <span className="tabular-nums">
                −{formatARS(o.discountMinor)}
              </span>
            </li>
          )}
          {o.platformDiscountMinor > 0 && (
            <li className="flex justify-between gap-3">
              <span>
                {o.platformPromotion?.title ?? "Promo"} de Voyya (te la
                acredita Voyya)
              </span>
              <span className="tabular-nums">
                −{formatARS(o.platformDiscountMinor)}
              </span>
            </li>
          )}
          {o.deliveryFeeMinor > 0 && (
            <li className="flex justify-between gap-3">
              <span>Envío</span>
              <span className="tabular-nums">
                {formatARS(o.deliveryFeeMinor)}
              </span>
            </li>
          )}
          {o.serviceFeeMinor > 0 && (
            <li className="flex justify-between gap-3">
              <span>
                Tarifa de servicio (es de Voyya
                {o.paymentMethod === "MERCADO_PAGO"
                  ? ", ya la retuvo Mercado Pago"
                  : ": va a tu liquidación"}
                )
              </span>
              <span className="tabular-nums">
                {formatARS(o.serviceFeeMinor)}
              </span>
            </li>
          )}
          <li className="flex justify-between gap-3 font-medium text-foreground">
            <span>Total</span>
            <span className="tabular-nums">{formatARS(o.totalMinor)}</span>
          </li>
          {dueOf(o) < o.totalMinor && (
            <>
              <li className="flex justify-between gap-3">
                <span>Lo +18 que no se entregó</span>
                <span className="tabular-nums">−{formatARS(o.totalMinor - dueOf(o))}</span>
              </li>
              <li className="flex justify-between gap-3 font-medium text-foreground">
                <span>A cobrar</span>
                <span className="tabular-nums">{formatARS(dueOf(o))}</span>
              </li>
            </>
          )}
        </ul>
        {o.transfer && o.paymentStatus === "PENDING" && (
          <p>
            Transferencia a {o.transfer.alias ?? o.transfer.cbu} (
            {o.transfer.holder}). Confirmala recién cuando la veas en tu cuenta.
          </p>
        )}
        {o.transferReceipt && (
          <a
            href={o.transferReceipt.url}
            target="_blank"
            rel="noreferrer"
            className="flex w-fit items-center gap-3 rounded-lg border p-2 hover:bg-muted"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- ya viene optimizada desde la API */}
            <img
              src={o.transferReceipt.url}
              alt="Comprobante de la transferencia"
              className="h-20 w-12 rounded object-cover object-top"
            />
            <span className="grid">
              <span className="font-medium text-foreground">
                Comprobante del cliente
              </span>
              <span>No prueba el pago: fijate que te haya llegado.</span>
            </span>
          </a>
        )}
        {o.commission && (
          <p>
            Comisión Voyya {formatARS(o.commission.amountMinor)}
            {o.commission.capApplied && " (tope del rubro)"} · se suma al
            completar el pedido
          </p>
        )}
        {o.paymentMethod !== "MERCADO_PAGO" && o.paymentStatus === "PENDING" && !courierHasCash(o) && (
          <PaymentDifference merchantId={o.merchant.id} orderId={o.id} />
        )}
      </div>
    </details>
  );
}

function PhoneLink({ phone }: { phone: string }) {
  return (
    <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
      {phone}
    </a>
  );
}
