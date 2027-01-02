import { formatARS, SETTLEMENT_STATUS_LABELS } from "@pedilo/domain";
import { COMMISSION_ENTRY_LABELS, formatDateTime, formatDay, SETTLEMENT_PAYMENT_METHOD_LABELS } from "@pedilo/web-utils";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { SettingsSection } from "@/components/settings-section";
import { TableSkeleton } from "@/components/table-skeleton";
import { TransferButton } from "@/components/transfer-details";
import { merchantCall } from "@/lib/api";

import { EntryList } from "../../entries";

type Props = PageProps<"/m/[merchantId]/billing/settlements/[settlementId]">;

export default function SettlementPage({ params }: Props) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <Settlement params={params} />
    </Suspense>
  );
}

/** Detalle de una liquidación semanal: qué cargos incluye y qué pagos se registraron. */
async function Settlement({ params }: { params: Props["params"] }) {
  const { merchantId, settlementId } = await params;
  const s = await merchantCall(
    (api) =>
      api.GET("/v1/merchants/{merchantId}/settlements/{settlementId}", { params: { path: { merchantId, settlementId } } }),
    { notFoundOn404: true },
  );

  const byKind = new Map<string, { count: number; sum: number }>();
  for (const e of s.entries) {
    const k = byKind.get(e.kind) ?? { count: 0, sum: 0 };
    byKind.set(e.kind, { count: k.count + 1, sum: k.sum + e.amountMinor });
  }

  return (
    <>
      <PageHeader title="Liquidación" back={{ href: `/m/${merchantId}/billing`, label: "Volver a Pagos y liquidaciones" }} />

      <SettingsSection>
        <div className="grid gap-5">
          <div className="grid gap-1">
            <h2 className="text-muted-foreground">Hasta el {formatDay(s.periodEnd)}</h2>
            <p className="text-4xl leading-none font-semibold tracking-tight tabular-nums">{formatARS(s.totalMinor)}</p>
            <p className={s.status === "OVERDUE" ? "text-destructive" : "text-muted-foreground"}>
              {s.status === "OVERDUE"
                ? `Venció el ${formatDay(s.dueAt)}`
                : [SETTLEMENT_STATUS_LABELS[s.status], s.outstandingMinor > 0 && `vence el ${formatDay(s.dueAt)}`].filter(Boolean).join(" · ")}
            </p>
          </div>
          <dl className="divide-y border-y">
            {[...byKind].map(([kind, k]) => (
              <Row key={kind} label={COMMISSION_ENTRY_LABELS[kind as keyof typeof COMMISSION_ENTRY_LABELS] ?? kind} count={k.count} value={formatARS(k.sum)} />
            ))}
            {s.paidMinor > 0 && s.outstandingMinor > 0 && <Row label="Ya pagaste" value={formatARS(-s.paidMinor)} />}
            {s.paidMinor > 0 && s.outstandingMinor > 0 && <Row label="Te falta pagar" value={formatARS(s.outstandingMinor)} strong />}
          </dl>
          {s.outstandingMinor > 0 && (
            <div>
              <TransferButton amountMinor={s.outstandingMinor} concept={`Liquidación hasta ${formatDateTime(s.periodEnd)}`} after="Cuando lo recibimos, lo registramos acá." />
            </div>
          )}
        </div>
      </SettingsSection>

      {s.payments.length > 0 && (
        <SettingsSection title="Pagos recibidos">
          <ul className="divide-y">
            {s.payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-4 py-2.5">
                <span>
                  {formatDateTime(p.paidAt)} · {SETTLEMENT_PAYMENT_METHOD_LABELS[p.method]}
                  {p.reference && <span className="text-muted-foreground"> · {p.reference}</span>}
                </span>
                <span className="shrink-0 tabular-nums">{formatARS(p.amountMinor)}</span>
              </li>
            ))}
          </ul>
        </SettingsSection>
      )}

      <SettingsSection title={`Movimientos incluidos (${s.entryCount})`}>
        <EntryList entries={s.entries} />
      </SettingsSection>
    </>
  );
}

function Row({ label, count, value, strong }: { label: string; count?: number; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-2.5">
      <dt className={strong ? "font-semibold" : undefined}>
        {label}
        {count !== undefined && <span className="text-muted-foreground tabular-nums"> × {count}</span>}
      </dt>
      <dd className={strong ? "font-semibold tabular-nums" : "tabular-nums"}>{value}</dd>
    </div>
  );
}
