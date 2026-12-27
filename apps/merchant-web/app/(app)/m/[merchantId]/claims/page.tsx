import { CLAIM_REASON_LABELS, type ClaimReason, claimTodo, formatARS, isClaimOpen } from "@pedilo/domain";
import { formatMinutes } from "@pedilo/web-utils";
import { type ReactNode, Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { merchantCall } from "@/lib/api";

import { ClaimCard } from "./claim-card";
import { ClaimRows } from "./claim-rows";

type Props = PageProps<"/m/[merchantId]/claims">;

export default function ClaimsPage({ params }: Props) {
  return (
    <>
      <PageHeader title="Reclamos" />
      <Suspense fallback={<TableSkeleton rows={6} />}>
        <Claims params={params} />
      </Suspense>
    </>
  );
}

/**
 * Los reclamos como una bandeja (ADR 0117): arriba, abiertos y listos para resolver ahí mismo, los que
 * esperan al comercio, por orden de vencimiento; después, los que esperan a otro y los terminados.
 */
async function Claims({ params }: Pick<Props, "params">) {
  const { merchantId } = await params;
  const list = (scope: "open" | "all") =>
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/claims", { params: { path: { merchantId }, query: { scope } } }), { notFoundOn404: true });
  const [open, all, m] = await Promise.all([
    list("open"),
    list("all"),
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/claims/metrics", { params: { path: { merchantId }, query: { days: 30 } } })),
  ]);
  // Primero los que vencen; después, los que ya no tienen plazo, del más viejo al más nuevo.
  const due = (c: (typeof open)[number]) => (c.status === "OPEN" ? c.merchantDueAt : `9${c.createdAt}`);
  const todo = open.filter((c) => claimTodo(c.status, c.events.at(-1))).sort((a, b) => due(a).localeCompare(due(b)));
  const waiting = open.filter((c) => !todo.includes(c));
  const closed = all.filter((c) => !isClaimOpen(c.status));
  const reasons = (Object.entries(m.byReason) as Array<[ClaimReason, number]>).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);

  return (
    <div className="grid gap-6">
      <Section title="Para resolver" count={todo.length}>
        {todo.length > 0 ? (
          todo.map((c) => <ClaimCard key={`${c.id}-${c.status}`} merchantId={merchantId} claim={c} />)
        ) : (
          <p className="rounded-xl border bg-card px-4 py-6 text-center text-sm text-muted-foreground">Estás al día. Si entra un reclamo, te avisamos acá y con una notificación.</p>
        )}
      </Section>
      {waiting.length > 0 && (
        <Section title="Esperando a otros" count={waiting.length}>
          <ClaimRows merchantId={merchantId} claims={waiting} />
        </Section>
      )}
      {closed.length > 0 && (
        <Section title="Terminados" count={closed.length}>
          <ClaimRows merchantId={merchantId} claims={closed} />
        </Section>
      )}
      {m.claims > 0 && (
        <Section title="Últimos 30 días">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
            <Stat label="Reclamos" value={String(m.claims)} hint={m.claimRatePer100 !== null ? `${m.claimRatePer100.toLocaleString("es-AR")} cada 100 pedidos` : undefined} />
            <Stat label="Tardás en responder" value={formatMinutes(m.medianMinutesToProposal)} />
            <Stat label="Se te vencieron" value={String(m.slaMissed)} hint="los revisó Voyya" />
            <Stat label="Devolviste" value={formatARS(m.refundedMinor)} />
          </dl>
          <p className="text-sm text-muted-foreground">{reasons.map(([r, n]) => `${CLAIM_REASON_LABELS[r]} (${n})`).join(" · ")}</p>
        </Section>
      )}
    </div>
  );
}

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        {title}
        {!!count && <span className="font-normal text-muted-foreground tabular-nums">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string | undefined }) {
  return (
    <div className="grid content-start gap-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
    </div>
  );
}
