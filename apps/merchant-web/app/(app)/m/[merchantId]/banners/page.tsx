import { adDurationLabel, formatARS } from "@pedilo/domain";
import { formatDateTime } from "@pedilo/web-utils";
import Link from "next/link";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { TransferButton } from "@/components/transfer-details";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { merchantCall } from "@/lib/api";

import { BannerButtons } from "./banner-buttons";
import { PayButton } from "./pay-button";
import { RepeatButton } from "./repeat-button";

type Props = PageProps<"/m/[merchantId]/banners">;

const PHASE: Record<string, { label: string; tone: "default" | "secondary" | "outline" | "destructive" }> = {
  DRAFT: { label: "Borrador", tone: "outline" },
  IN_REVIEW: { label: "En revisión", tone: "secondary" },
  AWAITING_PAYMENT: { label: "Falta pagar", tone: "default" },
  REJECTED: { label: "Necesita un cambio", tone: "destructive" },
  SCHEDULED: { label: "Programado", tone: "secondary" },
  LIVE: { label: "Activo", tone: "default" },
  PAUSED: { label: "Pausado", tone: "outline" },
  ENDED: { label: "Terminado", tone: "outline" },
  CANCELLED: { label: "Dado de baja", tone: "outline" },
};

// Todo dentro de <Suspense>: con Cache Components, leer `params` afuera rompe el build.
export default function BannersPage({ params }: Props) {
  return (
    <Suspense fallback={<TableSkeleton rows={3} />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<Props, "params">) {
  const { merchantId } = await params;
  return (
    <>
      <PageHeader
        title="Publicidad"
        description="Mostrá tu comercio, un producto o una oferta en el inicio de la app, o aparecé entre los primeros de la lista."
        actions={
          <Link href={`/m/${merchantId}/banners/new`} className={buttonVariants()}>
            Crear publicidad
          </Link>
        }
      />
      <Suspense fallback={<TableSkeleton rows={3} />}>
        <Ads merchantId={merchantId} />
      </Suspense>
    </>
  );
}

async function Ads({ merchantId }: { merchantId: string }) {
  const [banners, featured] = await Promise.all([
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/banners", { params: { path: { merchantId } } }), { notFoundOn404: true }),
    merchantCall((api) => api.GET("/v1/merchants/{merchantId}/featured", { params: { path: { merchantId } } })),
  ]);
  if (banners.length === 0 && featured.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          Todavía no hiciste publicidad. Elegí qué querés promocionar y te mostramos cómo queda y cuánto sale.
        </CardContent>
      </Card>
    );
  }
  return (
    <div className="grid gap-4">
      {featured.map((f) => {
        const phase = PHASE[f.phase]!;
        return (
          <Card key={f.id}>
            <CardContent className="grid gap-1.5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">Destacado en la lista</span>
                <Badge variant={phase.tone}>{phase.label}</Badge>
              </div>
              <p className="text-muted-foreground">
                {adDurationLabel(f.hours)} · {formatARS(f.priceMinor)}
                {f.phase !== "AWAITING_PAYMENT" && ` · ${formatDateTime(f.startsAt)} → ${formatDateTime(f.endsAt)}`}
              </p>
              {f.phase !== "AWAITING_PAYMENT" && f.phase !== "SCHEDULED" && (
                <p className="text-muted-foreground">
                  {f.impressions} vistas · {f.clicks} toques
                  {f.impressions > 0 && ` (${((f.clicks / f.impressions) * 100).toFixed(1)}%)`}
                </p>
              )}
              {f.phase === "AWAITING_PAYMENT" && (
                <div className="mt-1 flex flex-wrap items-start gap-2">
                  <PayButton size="sm" featured merchantId={merchantId} id={f.id} label={`Pagar ${formatARS(f.priceMinor)} con Mercado Pago`} />
                  <TransferButton size="sm" amountMinor={f.priceMinor} concept="el destacado de mi comercio" after="Cuando lo recibimos, tu comercio pasa a los primeros lugares." />
                </div>
              )}
              {(f.phase === "ENDED" || f.phase === "CANCELLED") && (
                <div className="mt-1">
                  <Link href={`/m/${merchantId}/banners/new?lugar=destacado&horas=${f.hours}&ciudad=${f.cityId}`} className={buttonVariants({ size: "sm" })}>
                    Volver a destacar
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
      {banners.map((b) => {
        const phase = PHASE[b.phase]!;
        const editable = b.status === "DRAFT" || b.status === "REJECTED" || b.status === "AWAITING_PAYMENT";
        return (
          <Card key={b.id}>
            <CardContent className="flex flex-col gap-4 sm:flex-row">
              <div className="aspect-[6/5] w-full max-w-60 shrink-0 overflow-hidden rounded-lg border bg-muted sm:w-44">
                {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
                {b.imageUrl && <img src={b.imageUrl} alt={b.title} className="size-full object-cover" />}
              </div>
              <div className="grid flex-1 content-start gap-1.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{b.title}</span>
                  <Badge variant={phase.tone}>{phase.label}</Badge>
                </div>
                <p className="text-muted-foreground">
                  Banner · {adDurationLabel(b.hours)} · {formatARS(b.priceMinor)}
                  {/* Antes de salir las fechas todavía se pueden correr: mostrarlas confunde. */}
                  {b.status === "APPROVED" && ` · ${formatDateTime(b.startsAt)} → ${formatDateTime(b.endsAt)}`}
                </p>
                {b.status === "APPROVED" && (
                  <p className="text-muted-foreground">
                    {b.impressions} vistas · {b.clicks} toques
                    {b.impressions > 0 && ` (${((b.clicks / b.impressions) * 100).toFixed(1)}%)`}
                  </p>
                )}
                {b.offerOff && (
                  <p className="text-destructive">No se está mostrando: la oferta que promociona está pausada, terminó o no tiene productos disponibles. El tiempo sigue corriendo.</p>
                )}
                {b.status === "REJECTED" && b.rejectionReason && <p className="text-destructive">Motivo: {b.rejectionReason}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {b.phase === "AWAITING_PAYMENT" && (
                    <>
                      <PayButton size="sm" merchantId={merchantId} id={b.id} label={`Pagar ${formatARS(b.dueMinor)} con Mercado Pago`} />
                      <TransferButton size="sm" amountMinor={b.dueMinor} concept={`el banner «${b.title}»`} after="Cuando lo recibimos, sale publicado." />
                    </>
                  )}
                  {b.phase === "ENDED" && <RepeatButton merchantId={merchantId} bannerId={b.id} />}
                  {b.phase === "IN_REVIEW" && (
                    <Link href={`/m/${merchantId}/banners/${b.id}/status`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Ver cómo va
                    </Link>
                  )}
                  {editable && (
                    <Link href={`/m/${merchantId}/banners/${b.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Editar
                    </Link>
                  )}
                  <BannerButtons merchantId={merchantId} bannerId={b.id} phase={b.phase} />
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
