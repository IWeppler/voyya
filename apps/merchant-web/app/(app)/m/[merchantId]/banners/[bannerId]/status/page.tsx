import { adDurationLabel, formatARS } from "@pedilo/domain";
import { formatDateTime } from "@pedilo/web-utils";
import { Check, Loader as LoaderCircle } from "reicon-react";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { TransferButton } from "@/components/transfer-details";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { merchantCall } from "@/lib/api";

import { PayButton } from "../../pay-button";

type Props = PageProps<"/m/[merchantId]/banners/[bannerId]/status">;

/**
 * Lo que pasa después de enviar un banner (ADR 0105): se revisa en segundos, se paga y se publica,
 * todo en esta pantalla. Mercado Pago vuelve acá con `?pago=1`.
 */
export default function BannerStatusPage({ params, searchParams }: Props) {
  return (
    <>
      <PageHeader title="Tu banner" />
      <Suspense fallback={<TableSkeleton rows={3} />}>
        <Status params={params} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Status({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ merchantId, bannerId }, query] = await Promise.all([params, searchParams]);
  const back = query.pago !== undefined;
  const banner = await merchantCall(
    (api) =>
      api.GET("/v1/merchants/{merchantId}/banners/{bannerId}", {
        params: { path: { merchantId, bannerId }, query: { sync: back ? "true" : "false" } },
      }),
    { notFoundOn404: true },
  );
  const base = `/m/${merchantId}/banners`;
  // Mercado Pago agrega `status` al volver.
  const confirming = back && query.status === "approved";
  const list = (
    <Link href={base} className={buttonVariants({ variant: "outline" })}>
      Ver mi publicidad
    </Link>
  );
  const edit = (
    <Link href={`${base}/${bannerId}`} className={buttonVariants({ variant: "outline" })}>
      Cambiar algo
    </Link>
  );

  const view = ((): { title: string; text: ReactNode; busy?: boolean; done?: boolean; actions: ReactNode; refreshMs?: number } => {
    switch (banner.phase) {
      case "IN_REVIEW":
        return banner.reviewer === "AUTO"
          ? { title: "Revisando tu imagen…", text: "Tarda unos segundos. No cierres esta pantalla.", busy: true, actions: null, refreshMs: 2_000 }
          : {
              title: "La está mirando una persona de Voyya",
              text: "Te avisamos apenas la revise. Podés cerrar esta pantalla.",
              actions: list,
              refreshMs: 15_000,
            };
      case "AWAITING_PAYMENT":
        return confirming
          ? { title: "Confirmando tu pago…", text: "Apenas Mercado Pago lo acredite, sale publicado solo.", busy: true, actions: list, refreshMs: 4_000 }
          : {
              title: "Tu imagen está aprobada",
              text: "Con Mercado Pago sale publicado al instante. Con transferencia, cuando la recibimos.",
              actions: (
                <>
                  <PayButton merchantId={merchantId} id={bannerId} label={`Pagar ${formatARS(banner.dueMinor)} con Mercado Pago`} />
                  <TransferButton amountMinor={banner.dueMinor} concept={`el banner «${banner.title}»`} after="Cuando lo recibimos, sale publicado y te avisamos." />
                  {edit}
                </>
              ),
              ...(back && { refreshMs: 5_000 }),
            };
      case "LIVE":
        return { title: "¡Tu banner está publicado!", text: `Se ve en el inicio de la app hasta el ${formatDateTime(banner.endsAt)}.`, done: true, actions: list };
      case "SCHEDULED":
        return { title: "¡Listo! Tu banner está programado", text: `Sale solo el ${formatDateTime(banner.startsAt)}.`, done: true, actions: list };
      case "REJECTED":
        return { title: "Necesita un cambio", text: banner.rejectionReason, actions: edit };
      case "DRAFT":
        return { title: "Es un borrador", text: "Terminá de armarlo para publicarlo.", actions: edit };
      case "PAUSED":
        return { title: "Está pausado", text: "Podés reanudarlo desde la lista.", actions: list };
      default:
        return { title: "Ya terminó", text: `Estuvo publicado hasta el ${formatDateTime(banner.endsAt)}.`, actions: list };
    }
  })();

  return (
    <Card className="max-w-2xl">
      {view.refreshMs && <AutoRefresh everyMs={view.refreshMs} />}
      <CardContent className="grid gap-5">
        <div className="aspect-[6/5] w-full max-w-xs overflow-hidden rounded-xl border bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
          {banner.imageUrl && <img src={banner.imageUrl} alt={banner.title} className="size-full object-cover" />}
        </div>
        <div className="grid gap-1" aria-live="polite">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            {view.busy && <LoaderCircle className="size-5 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden />}
            {view.done && <Check className="size-5 text-primary" aria-hidden />}
            {view.title}
          </h2>
          <p className="text-sm whitespace-pre-line text-muted-foreground">{view.text}</p>
        </div>
        <p className="text-sm text-muted-foreground tabular-nums">
          {banner.title} · {adDurationLabel(banner.hours)} · {formatARS(banner.priceMinor)}
        </p>
        {view.actions && <div className="flex flex-wrap items-start gap-2">{view.actions}</div>}
      </CardContent>
    </Card>
  );
}
