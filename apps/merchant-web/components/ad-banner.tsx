import type { AdCopy } from "@pedilo/domain";

import type { Focus } from "@/components/ad-crop-frame";
import { cn } from "@/lib/utils";

/** La marca de lo pago en la app (ADR 0140): una flecha que sube. */
export function TrendArrow({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <polyline points="16 7 22 7 22 13" />
    </svg>
  );
}

/** El mismo degradé que la app. */
const SHADE =
  "linear-gradient(to right, rgb(30 29 27) 24%, rgb(30 29 27 / 0.86) 38%, rgb(30 29 27 / 0.5) 52%, rgb(30 29 27 / 0.16) 66%, rgb(30 29 27 / 0) 80%)";

/**
 * El banner como lo compone la app (ADR 0140, banner-carousel.tsx): la foto del comercio se funde
 * en un negro carbón y ahí va el texto de Voyya. Las medidas van en `cqw`, así se ve igual en cualquier ancho.
 */
export function AdBanner({ imageUrl, focus, copy, className }: { imageUrl: string | null; focus: Focus | null; copy: AdCopy; className?: string }) {
  return (
    <div className={cn("w-full [container-type:inline-size]", className)} aria-hidden>
      <div className="relative aspect-[358/196] overflow-hidden rounded-[5.6cqw] bg-[#1E1D1B] font-sans text-white">
        <div className="absolute inset-y-0 right-0 w-[76%]">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- vista previa (blob: o imagen de la API)
            <img src={imageUrl} alt="" className="size-full object-cover" style={focus ? { objectPosition: `${focus.x}% ${focus.y}%` } : undefined} />
          ) : (
            <div className="flex size-full items-center justify-center pl-[30%] text-[4cqw] text-white/70">Tu foto va acá</div>
          )}
        </div>
        <div className="absolute inset-0" style={{ backgroundImage: SHADE }} />
        <div className="absolute inset-y-[4.5cqw] left-[4.5cqw] flex flex-col items-start justify-between">
          <div>
            <p className={cn("w-[41cqw] font-heading text-[6.1cqw] leading-[1.05] font-extrabold tracking-tight text-balance", copy.terms ? "line-clamp-2" : "line-clamp-3")}>{copy.title}</p>
            {copy.price && <p className="mt-[1.7cqw] w-[38cqw] truncate text-[4.7cqw] leading-tight font-bold">{copy.price}</p>}
            <p className="mt-[0.6cqw] w-[38cqw] truncate text-[3.4cqw] leading-tight">{copy.detail}</p>
            {copy.terms && <p className="line-clamp-2 w-[38cqw] text-[3.4cqw] leading-tight">{copy.terms}</p>}
          </div>
          <span className={cn("rounded-full px-[4.5cqw] py-[2.2cqw] text-[3.9cqw] leading-none font-bold text-[#151515]", copy.offer ? "bg-[#ff6b42]" : "bg-white")}>{copy.cta}</span>
        </div>
        <span className="absolute top-[2.5cqw] right-[2.5cqw] flex size-[7.3cqw] items-center justify-center rounded-full bg-black/60 text-white">
          <TrendArrow className="size-[4.2cqw]" />
        </span>
      </div>
    </div>
  );
}
