import { AdPlacement } from "@pedilo/domain";

import { cn } from "@/lib/utils";

const bar = "rounded-full bg-muted";

function MerchantRow({ name, wide }: { name?: string; wide?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2", name && "-mx-1.5 rounded-lg p-1.5 ring-2 ring-primary")}>
      <div className={cn("size-9 shrink-0 rounded-lg", name ? "bg-primary/20" : "bg-muted")} />
      <div className="grid min-w-0 flex-1 gap-1">
        {name ? (
          <>
            <span className="truncate text-[11px] leading-tight font-semibold">{name}</span>
            <span className="w-fit rounded bg-foreground/10 px-1 text-[9px] font-medium">Publicidad</span>
          </>
        ) : (
          <>
            <div className={cn(bar, "h-2", wide ? "w-28" : "w-20")} />
            <div className={cn(bar, "h-1.5 w-16")} />
          </>
        )}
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
}: {
  placement: AdPlacement;
  merchantName: string;
  imageUrl: string | null;
  focus: { x: number; y: number } | null;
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

        {banner && (
          <div className="grid gap-1.5">
            <div className={cn(bar, "h-2.5 w-28")} />
            <div className="grid grid-cols-2 gap-2">
              <div className="h-12 rounded-lg bg-muted" />
              <div className="h-12 rounded-lg bg-muted" />
            </div>
          </div>
        )}
        {banner && (
          <div className="relative aspect-[2/1] overflow-hidden rounded-xl bg-muted">
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- vista previa (blob: o imagen de la API)
              <img src={imageUrl} alt="" className="size-full object-cover" style={focus ? { objectPosition: `${focus.x}% ${focus.y}%` } : undefined} />
            ) : (
              <div className="flex size-full items-center justify-center rounded-xl border border-dashed border-foreground/20 text-[11px] text-muted-foreground">
                Tu imagen va acá
              </div>
            )}
          </div>
        )}
        {banner && (
          <div className="-mt-1.5 flex justify-between gap-2 text-[10px]">
            <span className="truncate font-semibold">{merchantName}</span>
            <span className="text-muted-foreground">Publicidad</span>
          </div>
        )}

        <div className={cn(bar, "h-2 w-20")} />
        {!banner && <MerchantRow name={merchantName} />}
        <MerchantRow wide />
        <MerchantRow />
        <MerchantRow wide />
      </div>
    </div>
  );
}
