import { adDurationLabel, formatARS } from "@pedilo/domain";
import { formatDateTime } from "@pedilo/web-utils";
import { Check, Loader as LoaderCircle } from "reicon-react";
import Link from "next/link";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { TransferButton } from "@/components/transfer-details";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { merchantCall } from "@/lib/api";

import { PayButton } from "../../pay-button";

type Props = PageProps<"/m/[merchantId]/banners/featured/[featuredId]">;

/** El destacado que compró el comercio (ADR 0106). Mercado Pago vuelve acá con `?pago=1`. */
export default function FeaturedStatusPage({ params, searchParams }: Props) {
  return (
    <>
      <PageHeader title="Tu destacado" />
      <Suspense fallback={<TableSkeleton rows={2} />}>
        <Status params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Status({ params, searchParams }: Props) {
  const [{ merchantId, featuredId }, query] = await Promise.all([params, searchParams]);
  const back = query.pago !== undefined;
  const f = await merchantCall(
    (api) =>
      api.GET("/v1/merchants/{merchantId}/featured/{featuredId}", {
        params: { path: { merchantId, featuredId }, query: { sync: back ? "true" : "false" } },
      }),
    { notFoundOn404: true },
  );
  const waiting = f.phase === "AWAITING_PAYMENT";
  // Mercado Pago agrega `status` al volver.
  const confirming = waiting && back && query.status === "approved";
  const done = f.phase === "LIVE" || f.phase === "SCHEDULED";
  const [title, text] = confirming
    ? ["Confirmando tu pago…", "Apenas Mercado Pago lo acredite, tu comercio pasa a los primeros lugares."]
    : {
        AWAITING_PAYMENT: ["Falta el pago", "Con Mercado Pago pasa a los primeros lugares al instante. Con transferencia, cuando la recibimos."],
        LIVE: ["¡Tu comercio está destacado!", `Aparece entre los primeros de la lista hasta el ${formatDateTime(f.endsAt)}.`],
        SCHEDULED: ["¡Listo! Tu destacado está programado", `Sale solo el ${formatDateTime(f.startsAt)}.`],
        ENDED: ["Ya terminó", `Estuvo destacado hasta el ${formatDateTime(f.endsAt)}.`],
        CANCELLED: ["Voyya lo dio de baja", "Si tenés dudas, escribinos."],
      }[f.phase]!;

  return (
    <Card className="max-w-2xl">
      {waiting && back && <AutoRefresh everyMs={confirming ? 4_000 : 5_000} />}
      <CardContent className="grid gap-5">
        <div className="grid gap-1" aria-live="polite">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            {confirming && <LoaderCircle className="size-5 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden />}
            {done && <Check className="size-5 text-primary" aria-hidden />}
            {title}
          </h2>
          <p className="text-sm text-muted-foreground">{text}</p>
        </div>
        <p className="text-sm text-muted-foreground tabular-nums">
          {adDurationLabel(f.hours)} · {formatARS(f.priceMinor)}
        </p>
        <div className="flex flex-wrap items-start gap-2">
          {waiting && !confirming && (
            <>
              <PayButton featured merchantId={merchantId} id={featuredId} label={`Pagar ${formatARS(f.priceMinor)} con Mercado Pago`} />
              <TransferButton amountMinor={f.priceMinor} concept="el destacado de mi comercio" after="Cuando lo recibimos, tu comercio pasa a los primeros lugares y te avisamos." />
            </>
          )}
          <Link href={`/m/${merchantId}/banners`} className={buttonVariants({ variant: "outline" })}>
            Ver mi publicidad
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
