"use client";

import type { AdPackage, AdSubject, Banner } from "@pedilo/api-client";
import { AD_IMAGE, adDurationLabel, AdPlacement, adSavingPercent, AdTarget, formatARS } from "@pedilo/domain";
import { type FormState, initialFormState } from "@pedilo/web-utils";
import { Check, ImagePlus } from "reicon-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ComponentProps, type DragEvent, useActionState, useEffect, useRef, useState } from "react";

import { AdBanner } from "@/components/ad-banner";
import { AdCropFrame, type Focus } from "@/components/ad-crop-frame";
import { AdPhonePreview } from "@/components/ad-phone-preview";
import { AdSubjectPicker, choiceCard, sameSubject } from "@/components/ad-subject-picker";
import { DateTimePicker } from "@/components/date-time-picker";
import { FormField, fieldA11y } from "@/components/form-field";
import { NativeSelect } from "@/components/native-select";
import { SubmitButton } from "@/components/submit-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { isoToLocalInput, localInputToIso } from "@/lib/datetime";
import { MenuImageError, shrinkPhoto } from "@/lib/menu-images";
import { cn } from "@/lib/utils";

export interface AdSpecs {
  minWidth: number;
  minHeight: number;
  recommendedWidth: number;
  recommendedHeight: number;
  packages: AdPackage[];
  /** Se paga (con Mercado Pago o transferencia) antes de salir; si no, va a la liquidación semanal (ADR 0105). */
  payOnline: boolean;
}

const HOUR_MS = 60 * 60 * 1000;
const CENTER: Focus = { x: 50, y: 50 };

/** En qué paso está cada campo, para volver a él si el servidor lo marca. */
const STEP_OF: Record<string, number> = { targetId: 0, cityId: 1, hours: 1, startsAt: 1, file: 2 };

const PLACES = [
  { placement: AdPlacement.BANNER, label: "Banner en el inicio", hint: "Arriba de todo, con tu foto. El nombre, el precio y el botón los pone Voyya." },
  { placement: AdPlacement.FEATURED, label: "Destacado en la lista", hint: "Tu comercio entre los primeros, en la lista y en tu rubro, con una tarjeta más grande. No necesita imagen." },
] as const;

const whenFormat = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

interface Picture {
  url: string;
  width: number;
  height: number;
}

/**
 * Next conserva las pantallas visitadas con lo que tenían elegido. Acá cada visita arranca de cero, y
 * si el banner cambió desde la última vez el editor se arma con los datos nuevos: si no, se guardaría
 * lo que promocionaba antes con la imagen de ahora.
 */
export function AdEditor(props: ComponentProps<typeof Editor>) {
  const { bfcacheId } = useRouter();
  return <Editor key={`${bfcacheId}:${props.banner?.events.length ?? 0}`} {...props} />;
}

/**
 * Crear una publicidad (ADR 0106): qué promocionar, dónde y por cuánto tiempo con el precio a la
 * vista, y la imagen, que arranca propuesta. Un destacado no lleva imagen: se paga en el segundo paso.
 * Todos los pasos quedan montados (ocultos) para que el formulario mande todo junto, foto incluida.
 */
function Editor({
  action,
  banner,
  featuredAgain,
  subjects,
  cities,
  specs,
  merchantId,
  merchantName,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  banner?: Banner;
  /** Repetir un destacado que terminó. */
  featuredAgain?: { hours: number | null; cityId: string | null };
  subjects: AdSubject[];
  cities: Array<{ id: string; name: string }>;
  specs: AdSpecs;
  merchantId: string;
  merchantName: string;
}) {
  const [state, formAction] = useActionState(action, initialFormState);
  const err = state.fieldErrors ?? {};
  const form = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState(featuredAgain ? 1 : 0);
  const [stepError, setStepError] = useState<string | null>(null);

  // 1. Qué
  const [target, setTarget] = useState<AdTarget>(banner?.target ?? AdTarget.MERCHANT);
  const [subject, setSubject] = useState<AdSubject | null>(
    () => subjects.find((s) => s.target === (banner?.target ?? AdTarget.MERCHANT) && s.id === (banner?.targetId ?? null)) ?? null,
  );

  // 2. Dónde y cuánto
  const packagesOf = (p: AdPlacement) => specs.packages.filter((x) => x.placement === p);
  const places = PLACES.filter((p) => packagesOf(p.placement).length > 0 && (!banner || p.placement === AdPlacement.BANNER));
  const [placement, setPlacement] = useState<AdPlacement>(
    (featuredAgain && places.find((p) => p.placement === AdPlacement.FEATURED)?.placement) ?? places[0]?.placement ?? AdPlacement.BANNER,
  );
  const packages = packagesOf(placement);
  const [chosenHours, setHours] = useState<number | null>(banner?.hours ?? featuredAgain?.hours ?? null);
  const [cityId, setCityId] = useState(banner?.cityId ?? featuredAgain?.cityId ?? cities[0]?.id ?? "");
  const [now] = useState(() => Date.now());
  const [later, setLater] = useState(() => banner !== undefined && new Date(banner.startsAt).getTime() > now);
  const [startsAt, setStartsAt] = useState(() => isoToLocalInput(later ? banner!.startsAt : new Date(now).toISOString()));
  const startsIso = later ? localInputToIso(startsAt) : null;
  const start = Math.max(now, startsIso ? new Date(startsIso).getTime() : now);
  const isBanner = placement === AdPlacement.BANNER;
  /** La oferta termina antes que ese paquete. */
  const outlasts = (p: AdPackage) => isBanner && Boolean(subject?.endsAt) && new Date(subject!.endsAt!).getTime() < start + p.hours * HOUR_MS;
  // Lo que eligió, o el recomendado; si la oferta no llega, el más largo que entra.
  const fits = packages.filter((p) => !outlasts(p));
  const pack = fits.find((p) => p.hours === chosenHours) ?? fits.find((p) => p.recommended) ?? fits.at(-1) ?? packages[0];

  // 3. Imagen: la de lo que promociona, una propia o la que ya tenía el borrador.
  const [source, setSource] = useState<"subject" | "own" | "saved">(banner?.imageUrl ? "saved" : "subject");
  const [own, setOwn] = useState<Picture | null>(null);
  const [proposed, setProposed] = useState<Picture | null>(null);
  const [focus, setFocus] = useState<Focus>(CENTER);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => (own ? URL.revokeObjectURL(own.url) : undefined), [own]);

  const subjectUrl = subject?.imageUrl ?? null;
  useEffect(() => {
    if (!subjectUrl) return;
    const img = new Image();
    img.onload = () => setProposed({ url: subjectUrl, width: img.naturalWidth, height: img.naturalHeight });
    img.src = subjectUrl;
    return () => {
      img.onload = null;
    };
  }, [subjectUrl]);
  const proposal = proposed?.url === subjectUrl ? proposed : null;

  const tooSmall = (p: Picture | null) => {
    if (!p) return false;
    const width = Math.min(p.width, p.height * AD_IMAGE.aspect);
    return width < specs.minWidth || width / AD_IMAGE.aspect < specs.minHeight;
  };
  const picture = source === "own" ? own : source === "subject" ? proposal : null;
  const shownUrl = source === "own" ? (own?.url ?? null) : source === "subject" ? subjectUrl : (banner?.imageUrl ?? null);
  const imageError =
    fileError ??
    (tooSmall(picture)
      ? source === "subject"
        ? `La foto de «${subject!.title}» es chica para un banner. Subí una de al menos ${specs.minWidth} × ${specs.minHeight} px.`
        : `Tiene poca resolución: subí una de al menos ${specs.minWidth} × ${specs.minHeight} px.`
      : null);

  // Después de cada respuesta React vacía los campos no controlados, la foto también: se vuelve a
  // poner la que se eligió, para que la vista previa y lo que se manda sigan siendo lo mismo.
  const chosen = useRef<File | null>(null);
  useEffect(() => {
    const input = fileInput.current;
    if (!input || !chosen.current || input.files?.length) return;
    const transfer = new DataTransfer();
    transfer.items.add(chosen.current);
    input.files = transfer.files;
  }, [state]);

  const steps = isBanner ? ["Qué promocionar", "Dónde y cuánto", "Foto"] : ["Qué promocionar", "Dónde y cuánto"];
  const last = steps.length - 1;

  // Si el servidor marca un campo, se vuelve al paso donde está (una vez por respuesta).
  const [answered, setAnswered] = useState(state);
  if (state !== answered) {
    setAnswered(state);
    const marked = Object.keys(state.fieldErrors ?? {}).map((k) => STEP_OF[k] ?? last);
    if (marked.length > 0) setStep(Math.min(last, ...marked));
  }

  const choose = (s: AdSubject) => {
    if (subject && sameSubject(subject, s)) return;
    setSubject(s);
    setStepError(null);
    // Cambió lo que promociona: la foto propuesta también. Una que subió el comercio se respeta.
    if (source !== "own") {
      setSource("subject");
      setFocus(CENTER);
      setFileError(null);
    }
  };
  const chooseTarget = (t: AdTarget) => {
    setTarget(t);
    const only = subjects.filter((s) => s.target === t);
    if (subject?.target === t) return;
    if (only.length === 1) choose(only[0]!);
    else setSubject(null);
  };

  const pick = async (picked: File | undefined) => {
    setFileError(null);
    setStepError(null);
    if (!picked) return;
    chosen.current = picked;
    let file: File;
    try {
      file = await shrinkPhoto(picked);
    } catch (e) {
      if (chosen.current !== picked) return;
      chosen.current = null;
      setFileError(e instanceof MenuImageError ? "No pudimos abrir la imagen. Usá una JPG, PNG o WebP." : "No pudimos preparar la imagen. Probá con otra.");
      return;
    }
    // Mientras se achicaba eligió otra.
    if (chosen.current !== picked || !fileInput.current) return;
    const transfer = new DataTransfer();
    transfer.items.add(file);
    fileInput.current.files = transfer.files;
    chosen.current = file;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setFocus(CENTER);
      setOwn({ url, width: img.naturalWidth, height: img.naturalHeight });
      setSource("own");
    };
    img.src = url;
  };
  const drop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    void pick(e.dataTransfer.files[0]);
  };

  /** Lo que falta para pasar del paso; null si está todo. */
  const missing = (at: number): string | null => {
    if (at === 0 && !subject) return target === AdTarget.OFFER ? "Elegí la oferta." : "Elegí el producto.";
    if (at === 1) {
      if (!cityId) return "Elegí la ciudad.";
      if (later && !startsIso) return "Elegí cuándo empieza.";
      if (pack && outlasts(pack)) return "Tu oferta termina antes: elegí menos tiempo o extendé la oferta.";
    }
    if (at === 2 && !shownUrl) return "Subí la foto del banner.";
    return at === 2 ? imageError : null;
  };
  const go = (to: number) => {
    // Para adelante, solo si lo de antes está completo.
    for (let at = step; at < to; at++) {
      const problem = missing(at);
      if (problem) {
        setStep(at);
        setStepError(problem);
        return;
      }
    }
    setStepError(null);
    setStep(to);
    form.current?.scrollIntoView({ block: "start" });
  };

  if (!pack) return <p className="text-sm text-muted-foreground">Por ahora no hay publicidad a la venta. Probá más adelante.</p>;

  const price = formatARS(pack.priceMinor);
  const due = banner ? Math.max(0, pack.priceMinor - (banner.priceMinor - banner.dueMinor)) : pack.priceMinor;
  const online = specs.payOnline && due > 0;

  return (
    <form
      ref={form}
      action={formAction}
      onSubmit={(e) => {
        // Enter en un campo, o un paso incompleto: no se manda a medias.
        const problem = step < last ? null : missing(last);
        if (step < last || problem) {
          e.preventDefault();
          if (problem) setStepError(problem);
          else go(step + 1);
        }
      }}
      className="grid max-w-5xl scroll-mt-20 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]"
    >
      <div className="grid min-w-0 gap-6">
        {banner?.rejectionReason && (
          <Alert variant="destructive">
            <AlertDescription>Qué hay que cambiar: {banner.rejectionReason}</AlertDescription>
          </Alert>
        )}

        <ol className="flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-label="Pasos">
          {steps.map((label, i) => (
            <li key={label}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={i === step ? "step" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-md py-1 transition-colors duration-150 ease-out focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  i === step ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full border text-xs tabular-nums transition-colors duration-150 ease-out",
                    i === step && "border-foreground bg-foreground text-background",
                    i < step && "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {i < step ? <Check className="size-3.5" /> : i + 1}
                </span>
                {/* En el celular, solo el nombre del paso actual: los tres no entran en un renglón. */}
                <span className={cn(i !== step && "max-sm:sr-only")}>{label}</span>
              </button>
            </li>
          ))}
        </ol>

        {/* 1. Qué promocionar */}
        <section hidden={step !== 0} aria-label={steps[0]} className="grid gap-4">
          <h2 className="text-lg font-semibold">¿Qué querés promocionar?</h2>
          <AdSubjectPicker subjects={subjects} value={subject} target={target} onTarget={chooseTarget} onChange={choose} merchantId={merchantId} />
          {err.targetId && (
            <p role="alert" className="text-sm text-destructive">
              {err.targetId}
            </p>
          )}
        </section>

        {/* 2. Dónde y cuánto */}
        <section hidden={step !== 1} aria-label={steps[1]} className="grid gap-6">
          {places.length > 1 && (
            <div className="grid gap-3">
              <h2 className="text-lg font-semibold">¿Dónde querés aparecer?</h2>
              <div role="group" aria-label="Dónde" className="grid gap-2 sm:grid-cols-2">
                {places.map((p) => {
                  const from = Math.min(...packagesOf(p.placement).map((x) => x.priceMinor));
                  return (
                    <button
                      key={p.placement}
                      type="button"
                      aria-pressed={placement === p.placement}
                      onClick={() => {
                        setPlacement(p.placement);
                        setStepError(null);
                      }}
                      className={cn(choiceCard(placement === p.placement), "grid content-start gap-1")}
                    >
                      <span className="font-medium">{p.label}</span>
                      <span className="text-sm text-pretty text-muted-foreground">{p.hint}</span>
                      <span className="text-sm tabular-nums">Desde {formatARS(from)}</span>
                    </button>
                  );
                })}
              </div>
              {!isBanner && subject && subject.target !== AdTarget.MERCHANT && (
                <p className="text-sm text-muted-foreground">El destacado muestra tu comercio completo. Para mostrar «{subject.title}», elegí el banner.</p>
              )}
            </div>
          )}

          <div className="grid gap-3">
            <h2 className="text-lg font-semibold">¿Por cuánto tiempo?</h2>
            <div role="group" aria-label="Por cuánto tiempo" className="grid gap-2 sm:grid-cols-3">
              {packages.map((p) => {
                const saving = adSavingPercent(p, packages);
                const blocked = outlasts(p);
                return (
                  <button
                    key={p.hours}
                    type="button"
                    disabled={blocked}
                    aria-pressed={p === pack}
                    onClick={() => {
                      setHours(p.hours);
                      setStepError(null);
                    }}
                    className={cn(
                      choiceCard(p === pack),
                      "flex items-center justify-between gap-3 disabled:pointer-events-none disabled:opacity-50 sm:flex-col sm:items-start sm:justify-start sm:gap-1",
                    )}
                  >
                    <span className="grid gap-1">
                      <span className="font-medium">{adDurationLabel(p.hours)}</span>
                      {blocked ? (
                        <span className="text-xs text-muted-foreground">Tu oferta termina antes</span>
                      ) : (
                        (p.recommended || saving > 0) && (
                          <span className="flex flex-wrap items-center gap-1.5 text-xs">
                            {p.recommended && <Badge variant="outline">Recomendado</Badge>}
                            {saving > 0 && <span className="font-medium text-primary">Ahorrás {saving}%</span>}
                          </span>
                        )
                      )}
                    </span>
                    <span className="text-lg font-semibold tabular-nums sm:order-first">{formatARS(p.priceMinor)}</span>
                  </button>
                );
              })}
            </div>
            {err.hours && (
              <p role="alert" className="text-sm text-destructive">
                {err.hours}
              </p>
            )}
          </div>

          {cities.length > 1 && (
            <FormField id="cityId" label="Ciudad" error={err.cityId}>
              <NativeSelect {...fieldA11y("cityId", err.cityId)} value={cityId} onChange={(e) => setCityId(e.target.value)} className="sm:max-w-xs">
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          )}

          <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Cuándo empieza">
              <span className="mr-1 text-sm font-medium">Empieza</span>
              <Button type="button" size="sm" variant={later ? "outline" : "secondary"} aria-pressed={!later} onClick={() => setLater(false)}>
                {online ? "Apenas pagues" : "Apenas se apruebe"}
              </Button>
              <Button type="button" size="sm" variant={later ? "secondary" : "outline"} aria-pressed={later} onClick={() => setLater(true)}>
                Otro día
              </Button>
            </div>
            {later && (
              <FormField id="startsAt" label="Desde" error={err.startsAt}>
                <DateTimePicker {...fieldA11y("startsAt", err.startsAt)} min={isoToLocalInput(new Date(now).toISOString())} value={startsAt} onChange={setStartsAt} />
              </FormField>
            )}
            <p className="text-sm text-pretty text-muted-foreground" suppressHydrationWarning>
              {later && startsIso ? `Termina el ${whenFormat.format(new Date(start + pack.hours * HOUR_MS))}. ` : ""}
              Se ve mientras tu comercio está abierto, pero el tiempo corre igual cuando está cerrado: conviene arrancar cuando abrís.
            </p>
          </div>
        </section>

        {/* 3. Imagen */}
        {isBanner && (
          <section hidden={step !== 2} aria-label={steps[2]} className="grid gap-4">
            <h2 className="text-lg font-semibold">{shownUrl ? "Así queda tu banner" : "Subí la foto"}</h2>
            {subject && <AdBanner imageUrl={shownUrl} focus={picture ? focus : null} copy={subject.copy} className="max-w-md" />}
            {picture && (
              <div className="max-w-64">
                <AdCropFrame url={picture.url} size={picture} focus={focus} onFocus={setFocus} />
              </div>
            )}
            {(imageError ?? err.file) && (
              <p id="file-error" role="alert" className="text-sm text-destructive">
                {imageError ?? err.file}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={drop}
                className={cn(
                  "cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                  shownUrl
                    ? buttonVariants({ variant: "outline" })
                    : "flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center transition-colors duration-150 ease-out hover:bg-muted/50",
                  dragging && "border-primary bg-primary/5",
                )}
              >
                <ImagePlus className={shownUrl ? "size-4" : "size-6 text-muted-foreground"} aria-hidden />
                <span className="font-medium">{shownUrl ? "Subir otra foto" : "Elegí una foto o arrastrala acá"}</span>
                {!shownUrl && (
                  <span className="max-w-[46ch] text-xs text-pretty text-muted-foreground">
                    JPG, PNG o WebP. Ideal {specs.recommendedWidth} × {specs.recommendedHeight} px.
                  </span>
                )}
                <input
                  ref={fileInput}
                  {...fieldA11y("file", imageError ?? err.file)}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void pick(e.target.files?.[0])}
                />
              </label>
              {source !== "subject" && subjectUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setSource("subject");
                    setFocus(CENTER);
                    setFileError(null);
                    setStepError(null);
                  }}
                >
                  Usar la foto de «{subject!.title}»
                </Button>
              )}
            </div>
            <p className="text-sm text-pretty text-muted-foreground">
              Subí una foto limpia, sin texto: el nombre, el precio y el botón los pone Voyya, y el precio siempre es el de tu catálogo. No uses afiches ni logos de
              otras marcas. Si promociona alcohol, la foto tiene que llevar escrito «Beber con moderación. Prohibida su venta a menores de 18 años».
            </p>
          </section>
        )}

        <input type="hidden" name="target" value={target} />
        <input type="hidden" name="targetId" value={subject?.id ?? ""} />
        <input type="hidden" name="placement" value={placement} />
        <input type="hidden" name="hours" value={pack.hours} />
        <input type="hidden" name="later" value={later ? "1" : ""} />
        {cities.length <= 1 && <input type="hidden" name="cityId" value={cityId} />}
        <input type="hidden" name="imageSource" value={source} />
        <input type="hidden" name="focusX" value={focus.x} />
        <input type="hidden" name="focusY" value={focus.y} />

        {(stepError ?? state.message) && (
          <Alert variant="destructive">
            <AlertDescription>{stepError ?? state.message}</AlertDescription>
          </Alert>
        )}

        <div className="grid gap-3 border-t pt-4">
          {step > 0 && (
            <p className="text-sm tabular-nums">
              <span className="text-muted-foreground">
                {isBanner ? "Banner" : "Destacado"} · {adDurationLabel(pack.hours)} ·{" "}
              </span>
              <span className="font-semibold">{price}</span>
              {due !== pack.priceMinor && <span className="text-muted-foreground"> · te queda pagar {formatARS(due)}</span>}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {step > 0 && (
              <Button type="button" variant="outline" onClick={() => go(step - 1)}>
                Atrás
              </Button>
            )}
            {step < last ? (
              // La clave evita que React recicle este botón como el de enviar en el mismo toque.
              <Button key="next" type="button" onClick={() => go(step + 1)}>
                Siguiente
              </Button>
            ) : isBanner ? (
              <>
                <SubmitButton key="send" pendingText="Enviando…">
                  {online ? "Enviar y pagar" : "Publicar"}
                </SubmitButton>
                <SubmitButton name="intent" value="draft" variant="ghost">
                  Guardar borrador
                </SubmitButton>
              </>
            ) : (
              <SubmitButton key="buy" pendingText={online ? "Un momento…" : "Destacando…"}>
                {online ? `Ir a pagar ${price}` : "Destacar mi comercio"}
              </SubmitButton>
            )}
            <Link href={`/m/${merchantId}/banners`} className={cn(buttonVariants({ variant: "ghost" }), "ml-auto", step === 2 && "max-sm:hidden")}>
              Cancelar
            </Link>
          </div>
          {step === last && (
            <p className="text-sm text-pretty text-muted-foreground">
              {isBanner
                ? specs.payOnline
                  ? "Revisamos la foto en segundos. Después pagás con Mercado Pago o transferencia y sale publicado."
                  : "Revisamos la foto y sale publicado. Se suma a tu liquidación semanal."
                : specs.payOnline
                  ? "Pagás con Mercado Pago o transferencia, y tu comercio pasa a los primeros lugares."
                  : "Se suma a tu liquidación semanal."}
            </p>
          )}
        </div>
      </div>

      {/* En el celular solo ayuda a elegir el lugar: con la imagen ya está el recorte, grande. */}
      <aside className={cn("grid justify-items-center gap-3 lg:sticky lg:top-[calc(5rem+var(--strip,0px))]", step !== 1 && "max-lg:hidden")} aria-label="Vista previa">
        <p className="text-sm font-medium">Así lo ve el cliente</p>
        <AdPhonePreview placement={placement} merchantName={merchantName} imageUrl={shownUrl} focus={picture ? focus : null} copy={subject?.copy ?? null} />
        <p className="max-w-[28ch] text-center text-xs text-pretty text-muted-foreground">
          {isBanner
            ? subject && subject.target === AdTarget.PRODUCT
              ? `Al tocarlo, se abre «${subject.title}».`
              : subject?.target === AdTarget.OFFER
                ? "Al tocarlo, se abre el producto en oferta o, si son varios, tu comercio."
              : "Al tocarlo, se abre tu comercio."
            : "Entre los primeros, con la foto de perfil y tres productos. Si no tenés tres con foto, va la portada."}
        </p>
      </aside>
    </form>
  );
}
