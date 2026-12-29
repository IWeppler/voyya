import { AD_ISSUE_TEXT, type AdIssue, PROMO_IMAGE } from "@pedilo/domain";
import { Sparkles } from "reicon-react";

/** Un banner como en la app: 2:1, sin nada encima («Publicidad» va debajo, ADR 0107). */
export function BannerPreview({ imageUrl, title }: { imageUrl: string | null; title: string }) {
  return (
    <div className="relative aspect-[2/1] w-full overflow-hidden rounded-xl border bg-muted">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
      {imageUrl && <img src={imageUrl} alt={title} className="size-full object-cover" />}
    </div>
  );
}

/** El mismo degradé que la app (offer-row.tsx). */
const ZONE_FADE =
  "linear-gradient(to bottom, rgb(10 20 22 / 0), rgb(10 20 22 / 0.12) 15%, rgb(10 20 22 / 0.45) 32%, rgb(10 20 22 / 0.78) 50%, rgb(10 20 22 / 0.92) 70%, rgb(10 20 22 / 0.97))";

/** La imagen de una oferta como en la app: 2:1 y el descuento en la franja de abajo, marcada. */
export function PromoPreview({ imageUrl, title, label, conditions, merchantName }: { imageUrl: string; title: string; label: string; conditions: string; merchantName: string }) {
  const zone = `${PROMO_IMAGE.textZone * 100}%`;
  return (
    <div className="relative aspect-[2/1] w-full overflow-hidden rounded-xl border bg-muted">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
      <img src={imageUrl} alt={`Imagen de la oferta «${title}»`} className="size-full object-cover" />
      <div className="absolute inset-x-0 bottom-0 flex flex-col justify-end px-4 pb-2" style={{ height: `calc(${zone} + 1.5rem)`, backgroundImage: ZONE_FADE }}>
        <p className="truncate text-[22px] leading-tight font-extrabold tracking-tight text-white">{label}</p>
        <p className="truncate text-[13px] leading-4 font-bold text-white">{conditions}</p>
        <p className="truncate text-xs font-semibold text-white/90">{merchantName}</p>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 border-t-2 border-dashed border-white/80" style={{ height: zone }} />
    </div>
  );
}

export type AiReview = { status: "PENDING" | "OK" | "DOUBT" | "SKIPPED"; issues: string[]; note: string | null } | null;

/** Lo que observó la IA (ADR 0105), para decidir más rápido. */
export function AiOpinion({ review }: { review: AiReview }) {
  if (!review) return null;
  const labels = review.issues.flatMap((i) => (i === "OTHER" ? [] : [AD_ISSUE_TEXT[i as AdIssue]?.label ?? i]));
  return (
    <div className="grid gap-0.5 rounded-lg bg-muted px-3 py-2">
      <p className="flex items-center gap-1.5 font-medium">
        <Sparkles className="size-3.5 shrink-0" aria-hidden />
        {review.status === "PENDING" && "La IA la está mirando…"}
        {review.status === "OK" && "La IA la encontró bien"}
        {review.status === "DOUBT" && (labels.length ? labels.join(" · ") : "La IA tiene una duda")}
        {review.status === "SKIPPED" && "No la revisó la IA"}
      </p>
      {review.note && <p className="text-muted-foreground">{review.note}</p>}
    </div>
  );
}
