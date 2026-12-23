import { CHAT_REPORT_REASON_LABELS } from "@pedilo/domain";
import { formatDateTime } from "@pedilo/web-utils";
import Link from "next/link";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { adminCall } from "@/lib/api";
import { cn } from "@/lib/utils";

import { ResolveForm } from "./resolve-form";

const FILTERS = ["OPEN", "RESOLVED"] as const;
type Filter = (typeof FILTERS)[number];
const LABEL: Record<Filter, string> = { OPEN: "Pendientes", RESOLVED: "Resueltas" };

// La página queda síncrona: los datos se leen dentro de <Suspense> (cacheComponents).
export default function ChatReportsPage({ searchParams }: PageProps<"/chat-reports">) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <ChatReports searchParams={searchParams} />
    </Suspense>
  );
}

async function ChatReports({ searchParams }: { searchParams: PageProps<"/chat-reports">["searchParams"] }) {
  const status: Filter = (await searchParams).status === "RESOLVED" ? "RESOLVED" : "OPEN";
  const reports = await adminCall((api) => api.GET("/v1/admin/chat-reports", { params: { query: { status } } }));

  return (
    <>
      <PageHeader title="Denuncias del chat" description="Leé la conversación y decidí. Para suspender a un repartidor o a un comercio, entrá a su sección." />
      <nav className="flex flex-wrap gap-1 rounded-lg bg-muted p-1 sm:w-fit" aria-label="Estado">
        {FILTERS.map((filter) => (
          <Link
            key={filter}
            href={`/chat-reports?status=${filter}`}
            aria-current={filter === status ? "page" : undefined}
            className={cn("rounded-md px-3 py-1 text-sm font-medium transition-colors", filter === status ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}
          >
            {LABEL[filter]}
          </Link>
        ))}
      </nav>
      {reports.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No hay denuncias {status === "OPEN" ? "pendientes" : "resueltas"}.</p>
      ) : (
        <div className="grid gap-3">
          {reports.map((r) => {
            const names = {
              CUSTOMER: `${r.customerName} (cliente)`,
              MERCHANT: `${r.merchant.name} (comercio)`,
              COURIER: `${r.courier?.name ?? "Repartidor"} (repartidor)`,
            };
            const reported = r.reporter === "CUSTOMER" ? r.thread : "CUSTOMER";
            return (
              <Card key={r.id}>
                <CardContent className="grid gap-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="destructive">{CHAT_REPORT_REASON_LABELS[r.reason]}</Badge>
                    <span>
                      <span className="font-medium">{names[r.reporter]}</span> denunció a <span className="font-medium">{names[reported]}</span>
                    </span>
                    <Link href={`/orders/${r.order.id}`} className="font-mono underline-offset-2 hover:underline">
                      {r.order.code}
                    </Link>
                    <span className="ml-auto text-muted-foreground">{formatDateTime(r.createdAt)}</span>
                  </div>
                  {r.note && <blockquote className="border-l-2 pl-3">{r.note}</blockquote>}
                  {r.messages.length === 0 ? (
                    <p className="text-muted-foreground">No hay mensajes en esta conversación.</p>
                  ) : (
                    <ol className="grid max-h-72 gap-1.5 overflow-y-auto rounded-lg bg-muted p-3">
                      {r.messages.map((m) => (
                        <li key={m.id} className="break-words whitespace-pre-wrap">
                          <span className="font-medium">{names[m.from]}:</span> {m.body} <span className="text-xs text-muted-foreground">{formatDateTime(m.createdAt)}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  {r.resolvedAt ? (
                    <p className="text-muted-foreground">
                      Resuelta el {formatDateTime(r.resolvedAt)}: {r.resolution}
                    </p>
                  ) : (
                    <ResolveForm reportId={r.id} />
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
