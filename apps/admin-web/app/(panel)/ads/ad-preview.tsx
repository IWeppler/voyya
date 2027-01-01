import { AD_ISSUE_TEXT, type AdIssue } from "@pedilo/domain";
import { Sparkles } from "reicon-react";

/** La foto de un banner, entera: el nombre, el precio y el botón los pone la app al lado (ADR 0140). */
export function BannerPreview({ imageUrl, title }: { imageUrl: string | null; title: string }) {
  return (
    <div className="relative aspect-[6/5] w-full overflow-hidden rounded-xl border bg-muted">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
      {imageUrl && <img src={imageUrl} alt={title} className="size-full object-cover" />}
    </div>
  );
}

/** La oferta como en «Hoy pagás menos»: la imagen con la etiqueta del descuento y, debajo, el resto. */
export function PromoPreview({ imageUrl, title, label, conditions, merchantName }: { imageUrl: string; title: string; label: string; conditions: string; merchantName: string }) {
  return (
    <div>
      <div className="relative aspect-[2/1] w-full overflow-hidden rounded-xl border bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element -- imagen de la API */}
        <img src={imageUrl} alt={`Imagen de la oferta «${title}»`} className="size-full object-cover" />
        <span className="absolute top-3 left-3 max-w-[calc(100%-1.5rem)] truncate rounded-full bg-[#CC3914] px-3 py-1 text-sm font-bold text-white">{label}</span>
      </div>
      <p className="pt-2 font-medium text-pretty">{conditions}</p>
      <p className="truncate text-sm text-muted-foreground">{merchantName}</p>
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
