"use client";

import { formatARS } from "@pedilo/domain";
import { type FormState, initialFormState } from "@pedilo/web-utils";
import { ImagePlus, Trash6 as Trash } from "reicon-react";
import Link from "next/link";
import { startTransition, useActionState, useMemo, useRef, useState, useTransition } from "react";

import { FormField, fieldA11y } from "@/components/form-field";
import { MoneyInput } from "@/components/money-input";
import { ProductTypeCombobox, type TypeOption } from "@/components/product-type-combobox";
import { SetupFooter } from "@/components/setup/footer";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type ProductType, typeOptions } from "@/lib/product-types";
import { PHOTO_TOO_HEAVY, productPhotoError, shrinkPhoto } from "@/lib/shrink-photo";
import { cn } from "@/lib/utils";

export interface SetupProduct {
  id: string;
  name: string;
  priceMinor: number;
  imageUrl: string | null;
  categoryId: string | null;
}

/** Foto, nombre, precio y tipo: lo mínimo para vender y que lo encuentren. El resto se completa después en el catálogo. */
export function ProductsStep({
  products,
  unpriced,
  starterHref,
  catalogHref,
  productTypes,
  add,
  remove,
  setType,
  photoImportHref,
  importHref,
  backHref,
  nextHref,
}: {
  products: SetupProduct[];
  /** Cargados sin precio (ADR 0133): no se ven hasta que lo tengan. */
  unpriced: number;
  /** Armar el catálogo con propuestas, si hay algo para ofrecerle. */
  starterHref: string | null;
  catalogHref: string;
  productTypes: ProductType[];
  add: (prev: FormState, formData: FormData) => Promise<FormState>;
  remove: (productId: string) => Promise<string | null>;
  setType: (productId: string, categoryId: string) => Promise<string | null>;
  /** Leer la carta de una foto (ADR 0075), si está habilitado. */
  photoImportHref: string | null;
  importHref: string;
  backHref: string;
  nextHref: string;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [warned, setWarned] = useState(false);
  const options = useMemo(() => typeOptions(productTypes), [productTypes]);
  // Queda elegido para el próximo: suelen cargarse varios del mismo tipo seguidos.
  const [categoryId, setCategoryId] = useState("");
  const untyped = options.length > 0 ? products.filter((p) => !p.categoryId).length : 0;
  const [state, formAction, pending] = useActionState(async (prev: FormState, data: FormData) => {
    const result = await add(prev, data);
    if (result.saved) {
      form.current?.reset();
      setPhoto(null);
      setWarned(false);
      form.current?.querySelector<HTMLInputElement>("#name")?.focus();
    }
    return result;
  }, initialFormState);
  const err = state.fieldErrors ?? {};

  const pickPhoto = async (file: File) => {
    setPhotoError(null);
    setPreparing(true);
    const light = await shrinkPhoto(file).catch(() => null);
    const problem = light ? await productPhotoError(light) : PHOTO_TOO_HEAVY;
    setPreparing(false);
    if (!light || problem) return setPhotoError(problem);
    setPhoto({ file: light, url: URL.createObjectURL(light) });
  };

  /** Un producto a medio cargar no se pierde sin avisar. */
  const unfinished = () => {
    const data = form.current ? new FormData(form.current) : null;
    return photo !== null || Boolean(String(data?.get("name") ?? "").trim());
  };

  return (
    <>
      {starterHref && products.length === 0 && unpriced === 0 && (
        <div className="grid justify-items-start gap-3 rounded-2xl border p-4 sm:p-5">
          <div className="grid gap-1">
            <h2 className="font-semibold">Empezá con el catálogo casi armado</h2>
            <p className="text-sm text-pretty text-muted-foreground">Elegí qué vendés y te proponemos los productos.</p>
          </div>
          <Link href={starterHref} className={buttonVariants({ size: "lg" })}>
            Armar mi catálogo
          </Link>
        </div>
      )}
      {unpriced > 0 && (
        <p className="rounded-xl bg-muted px-4 py-3 text-sm text-pretty">
          {unpriced === 1 ? "Hay 1 producto sin precio: todavía no se ve." : `Hay ${unpriced} productos sin precio: todavía no se ven.`}{" "}
          <Link href={catalogHref} className="font-medium underline underline-offset-4">
            Poner precios
          </Link>
        </p>
      )}
      <form
        ref={form}
        // onSubmit + startTransition: si algo falla, React no borra lo escrito.
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          if (photo) data.set("file", photo.file);
          data.set("categoryId", categoryId);
          startTransition(() => formAction(data));
        }}
        className="grid gap-4 rounded-2xl border p-4 sm:p-5"
      >
        {state.message && (
          <Alert variant="destructive">
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        )}
        <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <div className="grid content-start gap-1.5">
            <label className="relative flex aspect-[5/4] cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={preparing || pending}
                aria-label={photo ? "Cambiar foto del producto" : "Subir foto del producto"}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void pickPhoto(file);
                }}
              />
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- vista previa local
                <img src={photo.url} alt="" className="absolute inset-0 size-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-1 text-sm font-medium">
                  <ImagePlus className="size-6" aria-hidden />
                  {preparing ? "Preparando…" : "Foto"}
                </span>
              )}
            </label>
            {photoError && (
              <p role="alert" className="text-xs text-destructive">
                {photoError}
              </p>
            )}
          </div>
          <div className="grid content-start gap-4">
            <FormField id="name" label="Nombre" error={err.name}>
              <Input {...fieldA11y("name", err.name)} required minLength={2} maxLength={80} placeholder="Pizza muzzarella" autoComplete="off" />
            </FormField>
            <FormField id="price" label="Precio ($)" error={err.priceMinor}>
              <MoneyInput {...fieldA11y("price", err.priceMinor)} required placeholder="8500" />
            </FormField>
          </div>
        </div>
        {options.length > 0 && (
          <FormField
            id="categoryId"
            label="Tipo de producto"
            error={err.categoryId}
            hint="Con esto aparecés cuando alguien busca «Pizzas» o «Bebidas» en la app."
          >
            <ProductTypeCombobox
              id="categoryId"
              options={options}
              value={categoryId}
              onChange={setCategoryId}
              describedBy={err.categoryId ? "categoryId-error" : "categoryId-hint"}
            />
          </FormField>
        )}
        <Button type="submit" variant={products.length > 0 || starterHref ? "outline" : "default"} size="lg" disabled={pending || preparing} className="justify-self-start">
          {pending ? "Agregando…" : "Agregar producto"}
        </Button>
      </form>

      <p className="text-sm text-muted-foreground">
        ¿Tenés muchos?{" "}
        {starterHref && (products.length > 0 || unpriced > 0) && (
          <>
            <Link href={starterHref} className="font-medium text-foreground underline underline-offset-4">
              Que te propongamos más
            </Link>
            .{" "}
          </>
        )}
        {photoImportHref && (
          <>
            <Link href={photoImportHref} className="font-medium text-foreground underline underline-offset-4">
              Cargalos con una foto de tu carta
            </Link>{" "}
            o{" "}
          </>
        )}
        <Link href={importHref} className="font-medium text-foreground underline underline-offset-4">
          {photoImportHref ? "importá una planilla" : "Importá una planilla"}
        </Link>
        .
      </p>

      {products.length > 0 && (
        <section className="grid gap-2" aria-labelledby="setup-products">
          <h2 id="setup-products" className="text-sm font-medium" aria-live="polite">
            {products.length === 1 ? "1 producto cargado" : `${products.length} productos cargados`}
          </h2>
          {untyped > 0 && (
            <p className="text-sm text-muted-foreground">
              {untyped === 1 ? "Hay 1 sin tipo: elegilo" : `Hay ${untyped} sin tipo: elegilo`} para que aparezca en las búsquedas de la app.
            </p>
          )}
          <ul className="divide-y rounded-xl border">
            {products.map((p) => (
              <ProductRow key={p.id} product={p} options={options} remove={remove} setType={setType} />
            ))}
          </ul>
        </section>
      )}

      {warned && (
        <p role="alert" className="text-sm text-destructive">
          Te quedó un producto sin agregar. Tocá «Agregar producto», o seguí si no lo querés.
        </p>
      )}
      <SetupFooter backHref={backHref}>
        <Link
          href={nextHref}
          onClick={(e) => {
            if (warned || !unfinished()) return;
            e.preventDefault();
            setWarned(true);
          }}
          className={cn(buttonVariants({ size: "lg", variant: products.length > 0 ? "default" : "outline" }))}
        >
          {products.length > 0 ? "Continuar" : "Los cargo después"}
        </Link>
      </SetupFooter>
    </>
  );
}

function ProductRow({
  product: p,
  options,
  remove,
  setType,
}: {
  product: SetupProduct;
  options: TypeOption[];
  remove: (productId: string) => Promise<string | null>;
  setType: (productId: string, categoryId: string) => Promise<string | null>;
}) {
  const [busy, startChange] = useTransition();
  const [choosing, setChoosing] = useState(false);
  const typeName = options.find((o) => o.id === p.categoryId)?.name;
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="flex flex-wrap items-center gap-3 px-3 py-2 transition-opacity duration-200" style={{ opacity: busy ? 0.5 : 1 }}>
      <span className="flex h-10 w-12.5 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
        {p.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- ya viene optimizada (WebP) desde la API
          <img src={p.imageUrl} alt="" className="size-full object-cover" />
        ) : (
          <ImagePlus className="size-4" aria-hidden />
        )}
      </span>
      <span className="grid min-w-0 flex-1 text-sm">
        <span className="truncate font-medium">{p.name}</span>
        {error ? <span className="text-destructive">{error}</span> : <span className="truncate text-muted-foreground tabular-nums">{formatARS(p.priceMinor)}{typeName && ` · ${typeName}`}</span>}
      </span>
      {!p.categoryId && options.length > 0 && !choosing && (
        <Button type="button" variant="outline" size="sm" disabled={busy} aria-label={`Elegir tipo de ${p.name}`} onClick={() => setChoosing(true)}>
          Elegir tipo
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled={busy}
        aria-label={`Quitar ${p.name}`}
        onClick={() => startChange(async () => setError(await remove(p.id)))}
      >
        <Trash aria-hidden />
      </Button>
      {!p.categoryId && choosing && (
        <div className="basis-full pb-1">
          <label htmlFor={`type-${p.id}`} className="sr-only">
            Tipo de {p.name}
          </label>
          <ProductTypeCombobox
            id={`type-${p.id}`}
            options={options}
            value=""
            onChange={(id) => {
              if (id) startChange(async () => setError(await setType(p.id, id)));
            }}
          />
        </div>
      )}
    </li>
  );
}
