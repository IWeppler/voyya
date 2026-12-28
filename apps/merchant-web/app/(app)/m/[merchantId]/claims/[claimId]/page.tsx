import { CLAIM_RESOLUTION_LABELS, CLAIM_STATUS_LABELS, formatARS } from "@pedilo/domain";
import { formatDateTime } from "@pedilo/web-utils";
import Link from "next/link";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { merchantCall } from "@/lib/api";

import { ClaimCard } from "../claim-card";

type Props = PageProps<"/m/[merchantId]/claims/[claimId]">;

const ACTOR: Record<string, string> = { CUSTOMER: "Cliente", MERCHANT: "Vos", ADMIN: "Voyya", SYSTEM: "Voyya" };
const KIND: Record<string, string> = {
  OPENED: "abrió el reclamo",
  EVIDENCE: "agregó una foto",
  PROPOSAL: "propuso una solución",
  ACCEPTED: "aceptó la propuesta",
  REJECTED: "no aceptó la propuesta",
  ESCALATED: "lo pasó a Voyya",
  REFUNDED: "registró la devolución",
  RESOLVED: "lo resolvió",
  CLOSED: "lo cerró",
};

export default function ClaimPage({ params }: Props) {
  return (
    <Suspense fallback={<TableSkeleton rows={6} />}>
      <ClaimDetail params={params} />
    </Suspense>
  );
}

async function ClaimDetail({ params }: { params: Props["params"] }) {
  const { merchantId, claimId } = await params;
  const c = await merchantCall(
    (api) => api.GET("/v1/merchants/{merchantId}/claims/{claimId}", { params: { path: { merchantId, claimId } } }),
    { notFoundOn404: true },
  );

  return (
    <>
      <PageHeader
        title={`Reclamo ${c.orderCode}`}
        description={<Badge variant="outline">{CLAIM_STATUS_LABELS[c.status]}</Badge>}
        actions={
          <Link href={`/m/${merchantId}/claims`} className={buttonVariants({ variant: "outline" })}>
            Volver
          </Link>
        }
      />

      <ClaimCard key={c.status} merchantId={merchantId} claim={c} detail />

      {c.proposal && (
        <p className="text-sm">
          Propusiste: <strong>{CLAIM_RESOLUTION_LABELS[c.proposal.type].toLowerCase()}</strong>
          {c.proposal.amountMinor ? ` de ${formatARS(c.proposal.amountMinor)}` : ""}
          {c.proposal.note && ` — «${c.proposal.note}»`}
        </p>
      )}
      {c.resolutionNote && c.status === "RESOLVED" && <p className="text-sm text-muted-foreground">Resolución: {c.resolutionNote}</p>}

      <Card>
        <CardHeader>
          <CardTitle>Historial</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-1.5 text-sm">
            {c.events.map((e, i) => (
              <li key={i}>
                <span className="text-muted-foreground">{formatDateTime(e.createdAt)} · </span>
                <span className="font-medium">{ACTOR[e.actor]}</span> {e.kind === "MESSAGE" ? "escribió" : (KIND[e.kind] ?? e.kind)}
                {e.amountMinor ? ` (${formatARS(e.amountMinor)})` : ""}
                {e.body && <span className="block whitespace-pre-wrap pl-4 text-muted-foreground">«{e.body}»</span>}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </>
  );
}
