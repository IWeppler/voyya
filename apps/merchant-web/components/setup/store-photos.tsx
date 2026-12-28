"use client";

import type { FormState } from "@pedilo/web-utils";
import { ImagePlus } from "reicon-react";
import Link from "next/link";
import { type ReactNode, useState, useTransition } from "react";

import { SetupFooter } from "@/components/setup/footer";
import { buttonVariants } from "@/components/ui/button";
import { PHOTO_TOO_HEAVY, shrinkPhoto } from "@/lib/shrink-photo";
import { cn } from "@/lib/utils";

type Kind = "logo" | "cover";
type Upload = (kind: Kind, formData: FormData) => Promise<FormState>;

/**
 * Logo y portada sobre una muestra de cómo se ve el comercio en la app: se toca el lugar de cada
 * foto para subirla. La foto elegida se ve al instante, mientras sube.
 */
export function StorePhotos({
  name,
  rubro,
  logoUrl,
  coverUrl,
  upload,
  backHref,
  nextHref,
}: {
  name: string;
  rubro: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  upload: Upload;
  backHref: string;
  nextHref: string;
}) {
  const [busy, setBusy] = useState<Record<Kind, boolean>>({ logo: false, cover: false });
  const uploading = busy.logo || busy.cover;
  const onBusy = (kind: Kind) => (value: boolean) => setBusy((b) => ({ ...b, [kind]: value }));
  const some = logoUrl !== null || coverUrl !== null;

  return (
    <>
      <div className="overflow-hidden rounded-2xl border bg-card">
        <PhotoSlot kind="cover" url={coverUrl} upload={upload} onBusy={onBusy("cover")} className="aspect-[5/2] w-full" label="portada" size="1600 × 640 px">
          Portada
        </PhotoSlot>
        <div className="grid gap-3 px-4 pb-5 sm:px-5">
          <PhotoSlot
            kind="logo"
            url={logoUrl}
            upload={upload}
            onBusy={onBusy("logo")}
            className="z-10 -mt-12 size-28 rounded-2xl border-4 border-card"
            label="logo"
            size="512 × 512 px"
          >
            Logo
          </PhotoSlot>
          <div className="grid gap-0.5">
            <p className="truncate text-lg font-semibold">{name}</p>
            {rubro && <p className="text-sm text-muted-foreground">{rubro}</p>}
          </div>
        </div>
      </div>

      <SetupFooter backHref={backHref}>
        <Link
          href={nextHref}
          aria-disabled={uploading}
          tabIndex={uploading ? -1 : undefined}
          className={cn(buttonVariants({ size: "lg", variant: some ? "default" : "outline" }), uploading && "pointer-events-none opacity-50")}
        >
          {uploading ? "Subiendo…" : some ? "Continuar" : "Las subo después"}
        </Link>
      </SetupFooter>
    </>
  );
}

function PhotoSlot({
  kind,
  url,
  upload,
  onBusy,
  label,
  size,
  className,
  children,
}: {
  kind: Kind;
  url: string | null;
  upload: Upload;
  onBusy: (busy: boolean) => void;
  label: string;
  /** La medida ideal: es a la que la guarda la API (lib/media.ts). */
  size: string;
  className: string;
  children: ReactNode;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startUpload] = useTransition();
  const shown = preview ?? url;

  const pick = (file: File) => {
    const local = URL.createObjectURL(file);
    setError(null);
    setPreview(local);
    onBusy(true);
    startUpload(async () => {
      let problem: string | null = null;
      try {
        const light = await shrinkPhoto(file);
        if (!light) problem = PHOTO_TOO_HEAVY;
        else {
          const data = new FormData();
          data.set("file", light);
          const result = await upload(kind, data);
          if (!result.saved) problem = result.message ?? "No se pudo subir la foto. Probá de nuevo.";
        }
      } catch {
        problem = "No se pudo subir la foto. Probá de nuevo.";
      }
      // Si falló, vuelve la que había: lo que se ve es siempre lo que quedó guardado.
      if (problem) {
        setPreview(null);
        URL.revokeObjectURL(local);
      }
      setError(problem);
      onBusy(false);
    });
  };

  return (
    <div className="contents">
      <label
        className={cn(
          "relative flex cursor-pointer items-center justify-center overflow-hidden bg-muted text-muted-foreground transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.99] has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
          pending && "pointer-events-none",
          className,
        )}
      >
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={pending}
          aria-label={`${shown ? "Cambiar" : "Subir"} ${label}`}
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Para poder elegir la misma foto otra vez si algo falla.
            e.target.value = "";
            if (file) pick(file);
          }}
        />
        {shown ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- ya viene optimizada (WebP) desde la API */}
            <img src={shown} alt="" className={cn("absolute inset-0 size-full object-cover transition-opacity duration-200", pending && "opacity-50")} />
            <span className="absolute right-1.5 bottom-1.5 rounded-full bg-black/65 px-2 py-0.5 text-xs font-medium text-white">
              {pending ? "Subiendo…" : "Cambiar"}
            </span>
          </>
        ) : (
          <span className="flex flex-col items-center gap-0.5 text-sm font-medium">
            <ImagePlus className="mb-0.5 size-6" aria-hidden />
            {children}
            <span className="text-xs font-normal whitespace-nowrap tabular-nums">{size}</span>
          </span>
        )}
      </label>
      {error && (
        <p role="alert" className="px-4 pt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
