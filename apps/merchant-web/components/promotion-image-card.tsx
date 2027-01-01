"use client";

import { PROMO_IMAGE, PROMO_IMAGE_STATUS_LABELS } from "@pedilo/domain";
import { type FormState, initialFormState } from "@pedilo/web-utils";
import { ImagePlus } from "reicon-react";
import { type DragEvent, useActionState, useEffect, useRef, useState, useTransition } from "react";

import { AutoRefresh } from "@/components/auto-refresh";
import { fieldA11y } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { shrinkPhoto } from "@/lib/menu-images";
import { cn } from "@/lib/utils";

type Image = { url: string; status: keyof typeof PROMO_IMAGE_STATUS_LABELS; rejectionReason: string | null } | null;

const STATUS_VARIANT = { IN_REVIEW: "secondary", APPROVED: "default", REJECTED: "destructive" } as const;

/**
 * Imagen propia de una oferta para el inicio de la app (ADR 0103, ADR 0140). Se ve entera:
 * Voyya pone la etiqueta con el descuento arriba a la izquierda y el resto de los datos abajo de la foto.
 * Cada imagen nueva pasa por revisión.
 */
export function PromotionImageCard({
  image,
  label,
  conditions,
  merchantName,
  upload,
  remove,
}: {
  image: Image;
  /** El descuento como lo escribe la app: «20% menos». */
  label: string;
  /** Mínimo, tope y a qué aplica: también los pone la app (ADR 0128). */
  conditions: string;
  merchantName: string;
  upload: (prev: FormState, formData: FormData) => Promise<FormState>;
  remove: () => Promise<FormState>;
}) {
  const [state, formAction] = useActionState(upload, initialFormState);
  const [removing, startRemove] = useTransition();
  const [removeError, setRemoveError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ url: string; width: number; height: number } | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [focus, setFocus] = useState({ x: 50, y: 50 });
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview.url) : undefined), [preview]);

  // Al guardar bien, la imagen local ya es la del servidor: se suelta la vista previa.
  const [answered, setAnswered] = useState(state);
  if (state !== answered) {
    setAnswered(state);
    if (state.saved) setPreview(null);
  }

  const latest = useRef<File | undefined>(undefined);
  const pick = async (picked: File | undefined) => {
    setFileError(null);
    latest.current = picked;
    if (!picked) return setPreview(null);
    let file: File;
    try {
      file = await shrinkPhoto(picked);
    } catch {
      if (latest.current !== picked) return;
      setFileError("No pudimos abrir la imagen. Usá una JPG, PNG o WebP.");
      return setPreview(null);
    }
    // Mientras se achicaba eligió otra.
    if (latest.current !== picked || !fileInput.current) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    fileInput.current.files = transfer.files;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const cropW = Math.min(img.naturalWidth, img.naturalHeight * PROMO_IMAGE.aspect);
      if (cropW < PROMO_IMAGE.minWidth || cropW / PROMO_IMAGE.aspect < PROMO_IMAGE.minHeight) {
        setFileError(`Tiene poca resolución: subí una de al menos ${PROMO_IMAGE.minWidth} × ${PROMO_IMAGE.minHeight} px.`);
      }
      setFocus({ x: 50, y: 50 });
      setPreview({ url, width: img.naturalWidth, height: img.naturalHeight });
    };
    img.src = url;
  };

  const drop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    const files = e.dataTransfer.files;
    if (!files[0] || !fileInput.current) return;
    fileInput.current.files = files;
    void pick(files[0]);
  };

  const wide = preview ? preview.width / preview.height > PROMO_IMAGE.aspect : false;
  const shownUrl = preview?.url ?? image?.url ?? null;
  const error = fileError ?? state.fieldErrors?.file ?? (state.saved ? null : state.message);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Imagen para el inicio de la app
          {image && !preview && <Badge variant={STATUS_VARIANT[image.status]}>{PROMO_IMAGE_STATUS_LABELS[image.status]}</Badge>}
        </CardTitle>
        <CardDescription className="max-w-[65ch] text-pretty">
          Una buena foto de lo que está en oferta alcanza. El descuento va en una etiqueta arriba a la izquierda, y el precio y el nombre de tu comercio, debajo.
          La revisamos en segundos y aparece sola.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_auto]">
        <form action={formAction} className="grid gap-4">
          {image?.status === "REJECTED" && !preview && (
            <Alert variant="destructive">
              <AlertDescription>
                <span className="font-medium">No la aprobamos:</span> {image.rejectionReason} Subí otra y la volvemos a revisar.
              </AlertDescription>
            </Alert>
          )}
          {image?.status === "IN_REVIEW" && !preview && (
            <p className="text-sm text-muted-foreground">
              La estamos revisando. Mientras tanto, la oferta se ve con la foto de tu comercio.
              <AutoRefresh everyMs={10_000} />
            </p>
          )}
          {state.saved && image?.status !== "APPROVED" && <p className="text-sm font-medium">Imagen enviada. Te avisamos apenas esté.</p>}

          <label
            htmlFor="promo-file"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={drop}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-8 text-center transition-colors duration-150 ease-out hover:bg-muted/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
              dragging && "border-primary bg-primary/5",
            )}
          >
            <ImagePlus className="size-6 text-muted-foreground" aria-hidden />
            <span className="font-medium">{shownUrl ? "Cambiar la imagen" : "Elegí una imagen o arrastrala acá"}</span>
            <span className="max-w-[46ch] text-xs text-pretty text-muted-foreground">
              JPG, PNG o WebP. Se recorta a lo ancho (2 a 1): mínimo {PROMO_IMAGE.minWidth} × {PROMO_IMAGE.minHeight} px, ideal{" "}
              {PROMO_IMAGE.recommendedWidth} × {PROMO_IMAGE.recommendedHeight}.
            </span>
            <input
              ref={fileInput}
              {...fieldA11y("promo-file", error ?? undefined)}
              name="file"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => void pick(e.target.files?.[0])}
            />
          </label>
          {error && (
            <p id="promo-file-error" role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          {preview && (
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">{wide ? "Encuadre: mover a los costados" : "Encuadre: mover para arriba o abajo"}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={wide ? focus.x : focus.y}
                onChange={(e) => setFocus((f) => (wide ? { ...f, x: Number(e.target.value) } : { ...f, y: Number(e.target.value) }))}
                className="accent-primary"
              />
            </label>
          )}
          <input type="hidden" name="focusX" value={focus.x} />
          <input type="hidden" name="focusY" value={focus.y} />

          <ul className="grid gap-1.5 text-sm text-pretty text-muted-foreground">
            <li>Dejá libre la esquina de arriba a la izquierda: ahí va la etiqueta.</li>
            <li>No escribas el descuento en la imagen: lo pone Voyya y siempre coincide con lo que se cobra.</li>
            <li>No uses afiches ni logos de otras marcas.</li>
          </ul>

          {removeError && <p className="text-sm text-destructive">{removeError}</p>}
          <div className="flex flex-wrap gap-2">
            {preview && !fileError && <SubmitButton pendingText="Enviando…">Enviar a revisión</SubmitButton>}
            {image && !preview && (
              <Button
                type="button"
                variant="outline"
                disabled={removing}
                onClick={() =>
                  startRemove(async () => {
                    setRemoveError(null);
                    const res = await remove();
                    if (!res.saved) setRemoveError(res.message ?? "No se pudo quitar la imagen.");
                  })
                }
              >
                {removing ? "Quitando…" : "Quitar la imagen"}
              </Button>
            )}
          </div>
        </form>

        <aside className="grid justify-items-center gap-3 lg:sticky lg:top-[calc(5rem+var(--strip,0px))]">
          <OfferPreview imageUrl={shownUrl} focus={preview ? focus : null} label={label} conditions={conditions} merchantName={merchantName} />
        </aside>
      </CardContent>
    </Card>
  );
}

/** La oferta como la ve el cliente en «Hoy pagás menos» (ADR 0140, offer-row.tsx), al tamaño de un celular. */
export function OfferPreview({
  imageUrl,
  focus,
  label,
  conditions,
  merchantName,
  caption = "Así se ve en el inicio de la app.",
}: {
  imageUrl: string | null;
  focus: { x: number; y: number } | null;
  label: string;
  /** Mínimo, tope y a qué aplica: también los pone la app (ADR 0128). */
  conditions: string;
  merchantName: string;
  caption?: string;
}) {
  return (
    <figure className="grid w-[21rem] gap-3 max-sm:w-full">
      <div aria-hidden>
        <div className="relative aspect-[326/184] overflow-hidden rounded-[20px] bg-muted">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) o la ya subida
            <img src={imageUrl} alt="" className="size-full object-cover" style={focus ? { objectPosition: `${focus.x}% ${focus.y}%` } : undefined} />
          ) : (
            <div className="flex size-full items-center justify-center text-xs text-muted-foreground">Tu imagen va acá</div>
          )}
          <span className="absolute top-3 left-3 max-w-[calc(100%-1.5rem)] truncate rounded-full bg-[#CC3914] px-3 py-1.5 text-[15px] leading-5 font-bold text-white">{label}</span>
        </div>
        <p className="pt-3 text-[17px] leading-tight font-bold text-pretty">{conditions}</p>
        <p className="truncate pt-0.5 text-[13px] text-muted-foreground">{merchantName}</p>
      </div>
      <figcaption className="text-center text-xs text-pretty text-muted-foreground">{caption}</figcaption>
    </figure>
  );
}
