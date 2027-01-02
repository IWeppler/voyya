import { formatARS, SETTLEMENT_STATUS_LABELS } from "@pedilo/domain";
import { formatDay, formatMonth } from "@pedilo/web-utils";
import { Check, ChevronRight } from "reicon-react";
import Link from "next/link";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { SettingsSection } from "@/components/settings-section";
import { TableSkeleton } from "@/components/table-skeleton";
import { TransferButton, TransferDetails } from "@/components/transfer-details";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { merchantCall } from "@/lib/api";
import { cn } from "@/lib/utils";

import { payDebt } from "../../actions";
import { EntryList } from "./entries";

type Props = PageProps<"/m/[merchantId]/billing">;

export default function BillingPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <Billing params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Billing({ params, searchParams }: { params: Props["params"]; searchParams: Props["searchParams"] }) {
  const { merchantId } = await params;
  const { pago } = await searchParams;
  const [b, debt, credits] = await Promise.all([
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/billing", { params: { path: { merchantId } } }), { notFoundOn404: true }),
    merchantCall(
      (api) => api.GET("/v1/merchants/{merchantId}/debt", { params: { path: { merchantId }, query: { sync: "true" } } }),
      { notFoundOn404: true },
    ),
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/platform-credits", { params: { path: { merchantId } } }), { notFoundOn404: true }),
  ]);
  const transfer = { amountMinor: debt.totalMinor, concept: "la deuda de mi comercio", after: "Cuando lo recibimos, registramos el pago y tu cuenta queda al día." };
  const returned = typeof pago === "string" ? pago : null;
  const late = debt.stage !== "CURRENT";
  const overdue = new Set(b.settlements.filter((s) => s.status === "OVERDUE").map((s) => s.id));
  return (
    <>
      <PageHeader title="Pagos y liquidaciones" />

      {returned === "error" && (
        <Alert variant="destructive">
          <AlertDescription>No se pudo abrir el pago. Probá de nuevo en unos minutos.</AlertDescription>
        </Alert>
      )}
      {returned && returned !== "error" && (
        <Alert>
          <AlertDescription>
            {debt.totalMinor === 0
              ? "Recibimos tu pago. ¡Gracias!"
              : "Si ya pagaste, Mercado Pago puede tardar unos minutos en confirmarlo. Volvé a entrar en un rato."}
          </AlertDescription>
        </Alert>
      )}

      <SettingsSection>
        {debt.totalMinor === 0 ? (
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Check className="size-5" aria-hidden />
            </span>
            <div className="grid gap-0.5">
              <h2 className="text-lg leading-tight font-semibold">Estás al día</h2>
              <p className="text-muted-foreground">No tenés nada pendiente de pago.</p>
            </div>
          </div>
        ) : (
          <div className="grid gap-5">
            <div className="grid gap-1">
              <h2 className="text-muted-foreground">Pendiente de pago</h2>
              <p className={cn("text-4xl leading-none font-semibold tracking-tight tabular-nums", late && "text-destructive")}>
                {formatARS(debt.totalMinor)}
              </p>
            </div>

            <ul className="divide-y border-y" aria-label="Qué estás debiendo">
              {debt.items.map((i) =>
                i.settlementId ? (
                  <li key={i.settlementId}>
                    <MoneyRow
                      href={`/m/${merchantId}/billing/settlements/${i.settlementId}`}
                      title="Liquidación semanal"
                      detail={`${overdue.has(i.settlementId) ? "Venció" : "Vence"} el ${formatDay(i.startsAt)}`}
                      late={overdue.has(i.settlementId)}
                      amountMinor={i.outstandingMinor}
                    />
                  </li>
                ) : (
                  <li key={i.month}>
                    <MoneyRow title={i.month ? `Cuota de ${formatMonth(i.month)}` : "Cuota mensual"} amountMinor={i.outstandingMinor} />
                  </li>
                ),
              )}
            </ul>

            {debt.checkoutAvailable ? (
              <div className="grid gap-2">
                <div className="flex flex-wrap gap-2">
                  <form action={payDebt.bind(null, merchantId)}>
                    <SubmitButton pendingText="Abriendo Mercado Pago…">Pagar con Mercado Pago</SubmitButton>
                  </form>
                  <TransferButton {...transfer} />
                </div>
                {debt.items.length > 1 && <p className="text-xs text-muted-foreground">Se paga todo junto.</p>}
              </div>
            ) : (
              <div className="grid max-w-md gap-3">
                <p className="font-medium">Pagalo con una transferencia</p>
                <TransferDetails {...transfer} />
              </div>
            )}
          </div>
        )}
      </SettingsSection>

      {(credits.held.orders > 0 || credits.rejected.length > 0) && (
        <SettingsSection title="Descuentos que pone Voyya" description="Algunos pedidos los revisamos antes de acreditártelos.">
          <div className="grid gap-2 text-sm">
            {credits.held.orders > 0 && (
              <p>
                En revisión: {formatARS(credits.held.amountMinor)} de {credits.held.orders} {credits.held.orders === 1 ? "pedido" : "pedidos"}. Si está todo bien, se acreditan
                solos en tu cuenta.
              </p>
            )}
            {credits.rejected.map((r) => (
              <p key={r.orderId}>
                <span className="font-medium">
                  {r.code} · {formatARS(r.amountMinor)} sin acreditar.
                </span>{" "}
                {r.note}
              </p>
            ))}
          </div>
        </SettingsSection>
      )}

      <SettingsSection title="Liquidaciones" description="Cada lunes a las 8 sumamos lo de la semana.">
        {b.unsettledMinor === 0 && b.settlements.length === 0 ? (
          <p className="text-muted-foreground">Todavía no hay liquidaciones.</p>
        ) : (
          <ul className="divide-y border-t">
            {b.unsettledMinor !== 0 && (
              <li>
                <MoneyRow
                  title="Próxima liquidación"
                  detail={b.unsettledMinor > 0 ? "Lo que va sumando, todavía no se paga" : "Tenés saldo a favor"}
                  amountMinor={b.unsettledMinor}
                />
              </li>
            )}
            {b.settlements.map((s) => (
              <li key={s.id}>
                <MoneyRow
                  href={`/m/${merchantId}/billing/settlements/${s.id}`}
                  title={`Hasta el ${formatDay(s.periodEnd)}`}
                  detail={
                    s.status === "PARTIALLY_PAID"
                      ? `Pago parcial · faltan ${formatARS(s.outstandingMinor)}`
                      : s.status === "PENDING"
                        ? `Vence el ${formatDay(s.dueAt)}`
                        : SETTLEMENT_STATUS_LABELS[s.status]
                  }
                  late={s.status === "OVERDUE"}
                  amountMinor={s.totalMinor}
                />
              </li>
            ))}
          </ul>
        )}
      </SettingsSection>

      <SettingsSection title="Movimientos" description="Cada cargo de tu cuenta. En verde, lo que es a tu favor.">
        {b.entries.length === 0 ? (
          <p className="text-muted-foreground">Todavía no hay movimientos.</p>
        ) : (
          <EntryList entries={b.entries} />
        )}
      </SettingsSection>
    </>
  );
}

/** Un concepto con su monto a la derecha. Con `href`, toda la fila abre el detalle. */
function MoneyRow({
  href,
  title,
  detail,
  late,
  amountMinor,
}: {
  href?: string;
  title: string;
  detail?: string;
  late?: boolean;
  amountMinor: number;
}) {
  const content = (
    <>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="font-medium">{title}</span>
        {detail && <span className={late ? "text-destructive" : "text-muted-foreground"}>{detail}</span>}
      </span>
      <span className={cn("shrink-0 tabular-nums", amountMinor < 0 && "font-medium text-emerald-700")}>{formatARS(amountMinor)}</span>
      {/* Sin detalle que abrir queda el hueco, para que los montos sigan alineados. */}
      {href ? <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : <span className="w-4 shrink-0" />}
    </>
  );
  const row = "flex min-h-14 items-center gap-3 py-2.5";
  if (!href) return <div className={row}>{content}</div>;
  return (
    <Link
      href={href}
      className={cn(
        row,
        "-mx-3 rounded-md px-3 transition-colors duration-150 hover:bg-muted active:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
      )}
    >
      {content}
    </Link>
  );
}
