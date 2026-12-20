import { adDurationLabel, formatARS } from "@pedilo/domain";
import { formatDateTime } from "@pedilo/web-utils";
import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { Kpi, num } from "@/components/kpi";
import { PageHeader } from "@/components/page-header";
import { TableSkeleton } from "@/components/table-skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { adminCall } from "@/lib/api";
import { cn } from "@/lib/utils";

import { AiOpinion, BannerPreview, PromoPreview } from "./ads/ad-preview";
import { ReviewButtons } from "./ads/review-buttons";
import { PushSetup } from "./live/push-setup";

/**
 * Inicio del admin (ADR 0105): primero lo que espera una decisión, con la publicidad para resolver
 * acá mismo; después cómo viene el día y lo que se publicó solo.
 */
export default function HomePage() {
  return (
    <>
      <PageHeader title="Inicio" description="Lo que espera tu decisión y cómo viene el día." />
      <AutoRefresh everyMs={20_000} />
      <PushSetup />
      {/* Los avisos abren acá: los ids van fuera del Suspense para que el navegador los encuentre. */}
      <section id="revisar" aria-labelledby="pending-title" className="grid scroll-mt-20 gap-3">
        <h2 id="pending-title" className="font-medium">
          Para resolver
        </h2>
        <Suspense fallback={<TableSkeleton rows={2} />}>
          <PendingSection />
        </Suspense>
      </section>
      <section aria-labelledby="today-title" className="grid gap-3">
        <h2 id="today-title" className="font-medium">
          Hoy
        </h2>
        <Suspense fallback={<TableSkeleton rows={1} />}>
          <TodaySection />
        </Suspense>
      </section>
      <section id="publicado" className="scroll-mt-20">
        <Suspense fallback={null}>
          <PublishedSection />
        </Suspense>
      </section>
    </>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

async function PendingSection() {
  const [pending, banners, images] = await Promise.all([
    adminCall((api) => api.GET("/v1/admin/pending")),
    adminCall((api) => api.GET("/v1/admin/banners", { params: { query: { status: "IN_REVIEW" } } })),
    adminCall((api) => api.GET("/v1/admin/promotion-images", { params: { query: { status: "IN_REVIEW" } } })),
  ]);
  // De lo más urgente a lo que puede esperar.
  const urgent = [
    { n: pending.unseenOrders, href: "/live", text: plural(pending.unseenOrders, "pedido sin ver", "pedidos sin ver"), hint: "Llamá al comercio" },
    { n: pending.blockedRefunds, href: "/live", text: plural(pending.blockedRefunds, "reembolso trabado", "reembolsos trabados"), hint: "Un cliente espera su plata" },
    { n: pending.claims, href: "/claims", text: plural(pending.claims, "reclamo por decidir", "reclamos por decidir"), hint: "El cliente y el comercio no se pusieron de acuerdo" },
    { n: pending.webhookErrors, href: "/live", text: plural(pending.webhookErrors, "aviso de Mercado Pago con error", "avisos de Mercado Pago con error"), hint: "Puede haber un pago sin registrar" },
  ].filter((r) => r.n > 0);
  const signups = [
    { n: pending.merchants, href: "/merchants?status=PENDING_REVIEW", text: plural(pending.merchants, "comercio por aprobar", "comercios por aprobar"), hint: "Esperan para empezar a vender" },
    { n: pending.couriers, href: "/couriers?status=PENDING_REVIEW", text: plural(pending.couriers, "repartidor por aprobar", "repartidores por aprobar"), hint: "Esperan para empezar a repartir" },
  ].filter((r) => r.n > 0);

  if (urgent.length + signups.length + banners.length + images.length === 0) {
    return (
      <p className="flex items-center justify-center gap-2 rounded-xl border py-10 text-sm">
        <Check className="size-4 text-(--pedilo-success)" aria-hidden /> Todo en orden: no hay nada esperándote
      </p>
    );
  }
  return (
    <div className="grid gap-3">
      <PendingRows rows={urgent} urgent />
      {(banners.length > 0 || images.length > 0) && (
        <div className="grid items-start gap-3 lg:grid-cols-2">
          {banners.map((b) => (
            <Card key={b.id}>
              <CardContent className="grid gap-3 text-sm">
                <BannerPreview imageUrl={b.imageUrl} title={b.title} />
                <div>
                  <p className="font-medium">{b.merchantName}</p>
                  <p className="text-muted-foreground">
                    {b.title} · {adDurationLabel(b.hours)} · {formatARS(b.priceMinor)}
                  </p>
                </div>
                <AiOpinion review={b.review} />
                <ReviewButtons key={b.review?.status} id={b.id} kind="banner" issues={b.review?.issues ?? []} />
              </CardContent>
            </Card>
          ))}
          {images.map((p) => (
            <Card key={p.promotionId}>
              <CardContent className="grid gap-3 text-sm">
                <PromoPreview imageUrl={p.imageUrl} title={p.title} label={p.label} merchantName={p.merchant.name} />
                <div>
                  <p className="font-medium">{p.merchant.name}</p>
                  <p className="text-muted-foreground">Imagen de la oferta «{p.title}»</p>
                </div>
                <AiOpinion review={p.review} />
                <ReviewButtons key={p.review?.status} id={p.promotionId} kind="promo" issues={p.review?.issues ?? []} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <PendingRows rows={signups} />
    </div>
  );
}

function PendingRows({ rows, urgent = false }: { rows: { href: string; text: string; hint: string }[]; urgent?: boolean }) {
  if (rows.length === 0) return null;
  return (
    <ul className={cn("divide-y overflow-hidden rounded-xl border", urgent && "border-destructive")}>
      {rows.map((r) => (
        <li key={r.text}>
          <Link
            href={r.href}
            className="flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
          >
            <span className="min-w-0 flex-1">
              <span className={cn("block font-medium", urgent && "text-destructive")}>{r.text}</span>
              <span className="block text-muted-foreground">{r.hint}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function TodaySection() {
  const { today, lastWeek } = await adminCall((api) => api.GET("/v1/admin/today"));
  const before = (value: string) => `${value} hace una semana a esta hora`;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Kpi label="Pedidos completados" value={num(today.orders)} hint={before(num(lastWeek.orders))} />
      <Kpi label="Ventas de los comercios" value={formatARS(today.salesMinor)} hint={before(formatARS(lastWeek.salesMinor))} />
      <Kpi label="Ingresos de Voyya" value={formatARS(today.incomeMinor)} hint={before(formatARS(lastWeek.incomeMinor))} />
    </div>
  );
}

/** Cuánto queda a la vista lo que se publicó sin que lo mirara una persona. */
const publishedSince = () => new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();

async function PublishedSection() {
  const [banners, images] = await Promise.all([
    adminCall((api) => api.GET("/v1/admin/banners", { params: { query: { status: "APPROVED" } } })),
    adminCall((api) => api.GET("/v1/admin/promotion-images", { params: { query: { status: "APPROVED" } } })),
  ]);
  const since = publishedSince();
  const items = [
    ...banners
      .filter((b) => b.review?.status === "OK" && b.phase !== "ENDED")
      .map((b) => ({
        id: b.id,
        kind: "banner" as const,
        merchantName: b.merchantName,
        what: `Banner · ${formatARS(b.priceMinor)}`,
        // Sale al pagarse; los que no se pagan en el momento, al aprobarse.
        at: b.events.filter((e) => e.action === "PAID" || e.action === "APPROVED").map((e) => e.createdAt).sort().at(-1) ?? b.createdAt,
        preview: <BannerPreview imageUrl={b.imageUrl} title={b.title} />,
      })),
    ...images
      .filter((p) => p.review?.status === "OK")
      .map((p) => ({
        id: p.promotionId,
        kind: "promo" as const,
        merchantName: p.merchant.name,
        what: `Oferta «${p.title}»`,
        at: p.review?.reviewedAt ?? p.submittedAt,
        preview: <PromoPreview imageUrl={p.imageUrl} title={p.title} label={p.label} merchantName={p.merchant.name} />,
      })),
  ]
    .filter((i) => i.at >= since)
    .sort((a, b) => b.at.localeCompare(a.at));
  if (items.length === 0) return null;
  return (
    <div className="grid gap-3">
      <div>
        <h2 className="font-medium">Publicado solo</h2>
        <p className="text-sm text-muted-foreground">La IA lo encontró bien y salió en las últimas 48 horas. Si algo no va, bajalo.</p>
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((i) => (
          <Card key={i.id}>
            <CardContent className="grid gap-3 text-sm">
              {i.preview}
              <div>
                <p className="font-medium">{i.merchantName}</p>
                <p className="text-muted-foreground">
                  {i.what} · {formatDateTime(i.at)}
                </p>
              </div>
              <ReviewButtons id={i.id} kind={i.kind} live />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
