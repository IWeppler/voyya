import { adDurationLabel, formatARS } from "@pedilo/domain";
import { formatDateTime } from "@pedilo/web-utils";
import Link from "next/link";
import { Suspense } from "react";

import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { adminCall } from "@/lib/api";
import { cn } from "@/lib/utils";

import { AiOpinion, BannerPreview, PromoPreview } from "./ad-preview";
import { ConfirmTransfer } from "./confirm-transfer";
import { FeaturedCancel } from "./featured-cancel";
import { FeaturedForm } from "./featured-form";
import { ReviewButtons } from "./review-buttons";
import { AdSettingsForm } from "./settings-form";

const IMAGE_TABS = ["IN_REVIEW", "APPROVED", "REJECTED"] as const;
type ImageTab = (typeof IMAGE_TABS)[number];
const TABS = ["IN_REVIEW", "AWAITING_PAYMENT", "APPROVED", "REJECTED"] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = { IN_REVIEW: "Por revisar", AWAITING_PAYMENT: "Esperan el pago", APPROVED: "Publicados", REJECTED: "Rechazados" };

const AD_TARGET_LABEL = { MERCHANT: "Promociona el comercio", PRODUCT: "Promociona un producto", OFFER: "Promociona una oferta" } as const;

const PHASE_LABEL: Record<string, string> = {
  IN_REVIEW: "En revisión",
  AWAITING_PAYMENT: "Espera el pago",
  REJECTED: "Rechazado",
  SCHEDULED: "Programado",
  LIVE: "Activo",
  PAUSED: "Pausado",
  ENDED: "Terminado",
};

const ACTION_LABEL: Record<string, string> = {
  CREATED: "Creado",
  EDITED: "Editado",
  SUBMITTED: "Enviado a revisión",
  APPROVED: "Aprobado",
  REJECTED: "Rechazado",
  PAID: "Pagado",
  REFUNDED: "Mercado Pago devolvió el pago",
  PAUSED: "Pausado",
  RESUMED: "Reanudado",
};

export default function AdsPage({ searchParams }: PageProps<"/ads">) {
  return (
    <>
      <PageHeader
        title="Publicidad"
        description="La IA revisa cada imagen: si está bien sigue sola, y si tiene dudas la decidís vos acá o en el inicio. El comercio lo paga con Mercado Pago y se publica solo, o por transferencia y lo confirmás vos."
      />
      <Card>
        <CardContent className="grid gap-3">
          <div>
            <h2 className="font-medium">Qué vendés y a cuánto</h2>
            <p className="text-sm text-muted-foreground">
              Los paquetes que ve el comercio al crear una publicidad. Los paga con Mercado Pago o transferencia antes de salir.
            </p>
          </div>
          <Suspense fallback={<TableSkeleton rows={1} />}>
            <Settings />
          </Suspense>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="grid gap-4">
          <div>
            <h2 className="font-medium">Destacados en la lista de comercios</h2>
            <p className="text-sm text-muted-foreground">
              El comercio va en los primeros lugares de la lista de su ciudad, en una tarjeta más grande y con el ícono de potenciado, mientras está abierto. Lo compra desde su panel, o lo
              cargás vos acá y se suma a su liquidación.
            </p>
          </div>
          <Suspense fallback={<TableSkeleton rows={2} />}>
            <FeaturedSection />
          </Suspense>
        </CardContent>
      </Card>
      <div>
        <h2 className="font-medium">Imágenes de ofertas</h2>
        <p className="text-sm text-muted-foreground">
          La tarjeta de la oferta en el inicio de la app, con la imagen que diseñó el comercio. Arriba a la izquierda va la etiqueta del descuento: si hay algo importante en esa esquina, no conviene aprobarla.
        </p>
      </div>
      <Suspense fallback={<TableSkeleton rows={2} />}>
        <PromoImagesSection searchParams={searchParams} />
      </Suspense>
      <h2 className="font-medium">Banners</h2>
      <Suspense fallback={<TableSkeleton rows={3} />}>
        <AdsSection searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Settings() {
  const settings = await adminCall((api) => api.GET("/v1/admin/ads/settings"));
  return <AdSettingsForm settings={settings} />;
}

const FEATURED_PHASE: Record<string, string> = { AWAITING_PAYMENT: "Falta el pago", SCHEDULED: "Programado", LIVE: "Activo", ENDED: "Terminado", CANCELLED: "Sacado" };

async function FeaturedSection() {
  const [featured, merchants, cities, settings] = await Promise.all([
    adminCall((api) => api.GET("/v1/admin/featured")),
    adminCall((api) => api.GET("/v1/admin/merchants", { params: { query: { status: "APPROVED" } } })),
    adminCall((api) => api.GET("/v1/admin/cities")),
    adminCall((api) => api.GET("/v1/admin/ads/settings")),
  ]);
  const cityName = new Map(cities.map((c) => [c.id, c.name]));
  return (
    <div className="grid gap-4">
      <FeaturedForm
        merchants={merchants.map((m) => ({ id: m.id, name: m.displayName })).sort((a, b) => a.name.localeCompare(b.name, "es"))}
        cities={cities.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name }))}
        packages={settings.packages.filter((p) => p.placement === "FEATURED")}
      />
      {featured.length > 0 && (
        <ul className="divide-y rounded-lg border text-sm">
          {featured.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="grid gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{f.merchantName}</span>
                  <Badge variant={f.phase === "LIVE" ? "secondary" : "outline"}>{FEATURED_PHASE[f.phase] ?? f.phase}</Badge>
                </div>
                <span className="text-muted-foreground">
                  {cityName.get(f.cityId) ?? "—"} · {formatDateTime(f.startsAt)} → {formatDateTime(f.endsAt)} · {adDurationLabel(f.hours)} ·{" "}
                  {formatARS(f.priceMinor)}
                </span>
                {f.phase !== "AWAITING_PAYMENT" && f.phase !== "SCHEDULED" && (
                  <span className="text-muted-foreground">{f.impressions} vistas · {f.clicks} toques{f.webImpressions > 0 && ` (web: ${f.webImpressions} · ${f.webClicks})`}</span>
                )}
              </div>
              {(f.phase === "LIVE" || f.phase === "SCHEDULED") && <FeaturedCancel id={f.id} />}
              {f.phase === "AWAITING_PAYMENT" && <ConfirmTransfer kind="featured" id={f.id} amountMinor={f.priceMinor} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function PromoImagesSection({ searchParams }: { searchParams: PageProps<"/ads">["searchParams"] }) {
  const raw = (await searchParams).images;
  const status: ImageTab = IMAGE_TABS.includes(raw as ImageTab) ? (raw as ImageTab) : "IN_REVIEW";
  const images = await adminCall((api) => api.GET("/v1/admin/promotion-images", { params: { query: { status } } }));

  return (
    <div className="grid gap-4">
      <nav className="flex flex-wrap gap-1 rounded-lg bg-muted p-1 sm:w-fit" aria-label="Estado de las imágenes">
        {IMAGE_TABS.map((tab) => (
          <Link
            key={tab}
            href={`/ads?images=${tab}`}
            scroll={false}
            aria-current={tab === status ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1 text-sm font-medium transition-colors",
              tab === status ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {TAB_LABEL[tab].replace(/os$/, "as")}
          </Link>
        ))}
      </nav>

      {images.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No hay imágenes acá.</p>}

      {images.map((p) => (
        <Card key={p.promotionId}>
          <CardContent className="grid gap-4 lg:grid-cols-[22rem_1fr]">
            <PromoPreview imageUrl={p.imageUrl} title={p.title} label={p.label} conditions={p.conditions} merchantName={p.merchant.name} />
            <div className="grid content-start gap-1.5 text-sm">
              <Link href={`/merchants/${p.merchant.id}`} className="font-medium underline-offset-2 hover:underline">
                {p.merchant.name}
              </Link>
              <p>
                «{p.title}» · {p.label}
              </p>
              <p className="text-muted-foreground">Enviada el {formatDateTime(p.submittedAt)}</p>
              {p.rejectionReason && <p className="text-destructive">Motivo: {p.rejectionReason}</p>}
              <AiOpinion review={p.review} />
              {p.status !== "REJECTED" && (
                <div className="mt-2">
                  <ReviewButtons key={p.status} id={p.promotionId} kind="promo" issues={p.review?.issues ?? []} live={p.status === "APPROVED"} />
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

async function AdsSection({ searchParams }: { searchParams: PageProps<"/ads">["searchParams"] }) {
  const raw = (await searchParams).status;
  const status: Tab = TABS.includes(raw as Tab) ? (raw as Tab) : "IN_REVIEW";
  const [banners, cities] = await Promise.all([
    adminCall((api) => api.GET("/v1/admin/banners", { params: { query: { status } } })),
    adminCall((api) => api.GET("/v1/admin/cities")),
  ]);
  const cityName = new Map(cities.map((c) => [c.id, c.name]));

  return (
    <div className="grid gap-4">
      <nav className="flex flex-wrap gap-1 rounded-lg bg-muted p-1 sm:w-fit" aria-label="Estado">
        {TABS.map((tab) => (
          <Link
            key={tab}
            href={`/ads?status=${tab}`}
            aria-current={tab === status ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1 text-sm font-medium transition-colors",
              tab === status ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {TAB_LABEL[tab]}
          </Link>
        ))}
      </nav>

      {banners.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No hay banners acá.</p>}

      {banners.map((b) => (
        <Card key={b.id}>
          <CardContent className="grid gap-4 lg:grid-cols-[22rem_1fr]">
            <BannerPreview imageUrl={b.imageUrl} title={b.title} />
            <div className="grid content-start gap-1.5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{b.merchantName}</span>
                <Badge variant="outline">{PHASE_LABEL[b.phase] ?? b.phase}</Badge>
              </div>
              <p>
                {AD_TARGET_LABEL[b.target]}: {b.title} · Inicio de {cityName.get(b.cityId) ?? "—"}
              </p>
              <p className="text-muted-foreground">
                {formatDateTime(b.startsAt)} → {formatDateTime(b.endsAt)} · {adDurationLabel(b.hours)} · {formatARS(b.priceMinor)}
              </p>
              {b.status === "APPROVED" && (
                <p className="text-muted-foreground">
                  {b.impressions} vistas · {b.clicks} toques{b.webImpressions > 0 && ` (web: ${b.webImpressions} · ${b.webClicks})`}
                </p>
              )}
              {b.rejectionReason && <p className="text-destructive">Motivo: {b.rejectionReason}</p>}
              <details className="text-muted-foreground">
                <summary className="cursor-pointer">Historial ({b.events.length})</summary>
                <ul className="mt-1 space-y-0.5">
                  {b.events.map((e, i) => (
                    <li key={i}>
                      {formatDateTime(e.createdAt)} · {ACTION_LABEL[e.action] ?? e.action}
                      {e.reason && `: ${e.reason}`}
                    </li>
                  ))}
                </ul>
              </details>
              <AiOpinion review={b.review} />
              {b.phase === "AWAITING_PAYMENT" && (
                <div className="mt-2">
                  <ConfirmTransfer kind="banner" id={b.id} amountMinor={b.dueMinor} />
                </div>
              )}
              {(b.status === "IN_REVIEW" || b.status === "AWAITING_PAYMENT" || (b.status === "APPROVED" && b.phase !== "ENDED")) && (
                <div className="mt-2">
                  <ReviewButtons key={b.status} id={b.id} kind="banner" issues={b.review?.issues ?? []} live={b.status !== "IN_REVIEW"} />
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
