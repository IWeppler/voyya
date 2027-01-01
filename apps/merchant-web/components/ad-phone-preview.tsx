import { type AdCopy, AdPlacement } from "@pedilo/domain";

import { AdBanner, TrendArrow } from "@/components/ad-banner";
import { cn } from "@/lib/utils";

const bar = "rounded-full bg-muted";

function MerchantRow({ wide }: { wide?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className="size-9 shrink-0 rounded-lg bg-muted" />
      <div className="grid min-w-0 flex-1 gap-1">
        <div className={cn(bar, "h-2", wide ? "w-28" : "w-20")} />
        <div className={cn(bar, "h-1.5 w-16")} />
      </div>
    </div>
  );
}

/** La tarjeta de un comercio potenciado (ADR 0140): más grande, con la flecha y tres productos. */
function BoostedCard({ name }: { name: string }) {
  return (
    <div className="-mx-1 grid gap-2 rounded-xl bg-muted p-2 ring-2 ring-primary">
      <div className="flex items-center gap-2">
        <div className="size-7 shrink-0 rounded-full bg-primary/25" />
        <div className="grid min-w-0 gap-1">
          <span className="flex min-w-0 items-center gap-1 text-[11px] leading-tight font-semibold">
            <span className="truncate">{name}</span>
            <TrendArrow className="size-3 shrink-0" />
          </span>
          <div className="h-1.5 w-16 rounded-full bg-foreground/15" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-10 rounded-md bg-foreground/10" />
        ))}
      </div>
    </div>
  );
}

/** El inicio de la app en un celular, con la publicidad en su lugar. Lo demás es solo la silueta. */
export function AdPhonePreview({
  placement,
  merchantName,
  imageUrl,
  focus,
  copy,
}: {
  placement: AdPlacement;
  merchantName: string;
  imageUrl: string | null;
  focus: { x: number; y: number } | null;
  /** Lo que dice el banner; null mientras no eligió qué promocionar. */
  copy: AdCopy | null;
}) {
  const banner = placement === AdPlacement.BANNER;
  return (
    <div className="w-60 rounded-[2rem] border-[6px] border-foreground/85 bg-background p-3 shadow-lg" aria-hidden>
      <div className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-foreground/15" />
      <div className="grid gap-3">
        <div className="flex items-center gap-2">
          <div className="size-7 rounded-full bg-muted" />
          <div className="grid flex-1 gap-1">
            <div className={cn(bar, "h-1.5 w-12")} />
            <div className={cn(bar, "h-2 w-24")} />
          </div>
        </div>
        <div className="h-7 rounded-full bg-muted" />

        {banner && copy && <AdBanner imageUrl={imageUrl} focus={focus} copy={copy} />}
        <div className="flex justify-between">
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className="size-9 rounded-full bg-muted" />
          ))}
        </div>

        <div className={cn(bar, "h-2 w-20")} />
        {!banner && <BoostedCard name={merchantName} />}
        <MerchantRow wide />
        <MerchantRow />
        <MerchantRow wide />
      </div>
    </div>
  );
}
