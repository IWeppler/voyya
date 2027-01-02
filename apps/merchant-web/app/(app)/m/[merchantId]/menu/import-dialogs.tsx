"use client";

import type { MenuPhotoStatus } from "@pedilo/api-client";
import { ChevronDown, Loader as LoaderCircle } from "reicon-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type ReactNode, useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const loading = () => (
  <p role="status" className="flex items-center gap-2 py-6 text-muted-foreground">
    <LoaderCircle className="size-4 animate-spin" aria-hidden /> Abriendo…
  </p>
);
// Se bajan recién al abrir el modal: el catálogo se abre muchas más veces de las que se importa.
const ImportWizard = dynamic(() => import("./import/import-wizard").then((m) => m.ImportWizard), { loading });
const PhotoImport = dynamic(() => import("./photo-import/photo-import").then((m) => m.PhotoImport), { loading });

/**
 * «Armar mi catálogo» (ADR 0133), «Cargar desde la carta» (ADR 0075) e «Importar planilla» (ADR 0041),
 * sin salir del catálogo. En el celular no entran en un renglón: van en un solo menú.
 */
export function ImportButtons({ merchantId, photoStatus, starter }: { merchantId: string; photoStatus: MenuPhotoStatus | null; starter: boolean }) {
  const [dialog, setDialog] = useState<"photo" | "sheet" | null>(null);
  const [menu, setMenu] = useState(false);
  const starterHref = `/m/${merchantId}/menu/starter`;
  const close = () => setDialog(null);
  const pick = (which: "photo" | "sheet") => {
    setMenu(false);
    setDialog(which);
  };
  const item = "flex min-h-11 w-full items-center rounded-md px-3 text-left text-base hover:bg-muted";
  return (
    <>
      <div className="flex flex-wrap gap-2 max-sm:hidden">
        {starter && (
          <Link href={starterHref} className={buttonVariants({ variant: "outline" })}>
            Armar mi catálogo
          </Link>
        )}
        {photoStatus?.available && (
          <Button type="button" variant="outline" onClick={() => pick("photo")}>
            {PHOTO}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => pick("sheet")}>
          {SHEET}
        </Button>
      </div>
      <Popover open={menu} onOpenChange={setMenu}>
        <PopoverTrigger render={<Button type="button" variant="outline" className="flex-1 sm:hidden" />}>
          Cargar varios <ChevronDown aria-hidden />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-64 gap-0 p-1">
          {starter && (
            <Link href={starterHref} className={item}>
              Armar mi catálogo
            </Link>
          )}
          {photoStatus?.available && (
            <button type="button" className={item} onClick={() => pick("photo")}>
              {PHOTO}
            </button>
          )}
          <button type="button" className={item} onClick={() => pick("sheet")}>
            {SHEET}
          </button>
        </PopoverContent>
      </Popover>
      {photoStatus?.available && (
        <ImportDialog label={PHOTO} open={dialog === "photo"} onClose={close} description="Sacale fotos a tu carta y armamos los productos para que los revises.">
          {(slot) => <PhotoImport merchantId={merchantId} status={photoStatus} {...slot} />}
        </ImportDialog>
      )}
      <ImportDialog label={SHEET} open={dialog === "sheet"} onClose={close} description="Cargá o actualizá muchos productos de una vez.">
        {(slot) => <ImportWizard merchantId={merchantId} {...slot} />}
      </ImportDialog>
    </>
  );
}

const PHOTO = "Cargar desde la carta";
const SHEET = "Importar planilla";

export interface ImportSlot {
  /** Hay algo que se perdería al cerrar. */
  onDirty: (dirty: boolean) => void;
  /** Terminó: volver al catálogo. */
  onDone: () => void;
}

/** Tocar afuera no lo cierra, y si ya hay algo cargado pregunta antes: revisar una carta lleva varios minutos. */
function ImportDialog({
  label,
  open,
  onClose,
  description,
  children,
}: {
  label: string;
  open: boolean;
  onClose: () => void;
  description: string;
  children: (slot: ImportSlot) => ReactNode;
}) {
  const [leaving, setLeaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const stay = useRef<HTMLButtonElement>(null);
  const close = () => {
    onClose();
    setLeaving(false);
    setDirty(false);
  };
  return (
    <Dialog
      open={open}
      disablePointerDismissal
      onOpenChange={(next) => {
        if (next) return;
        if (dirty) {
          setLeaving(true);
          requestAnimationFrame(() => stay.current?.focus());
        } else close();
      }}
    >
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {leaving && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-b bg-muted px-5 py-3">
            <p className="font-medium">Si cerrás ahora, se pierde lo que no terminaste de cargar.</p>
            <div className="flex gap-2">
              <Button ref={stay} type="button" size="sm" variant="outline" onClick={() => setLeaving(false)}>
                Seguir acá
              </Button>
              <Button type="button" size="sm" variant="destructive" onClick={close}>
                Cerrar igual
              </Button>
            </div>
          </div>
        )}
        {/* Los pasos son tarjetas en la página; acá el modal ya es el marco. */}
        <DialogBody className="gap-6 **:data-[slot=card]:gap-3 **:data-[slot=card]:overflow-visible **:data-[slot=card]:rounded-none **:data-[slot=card]:py-0 **:data-[slot=card]:ring-0 **:data-[slot=card-content]:px-0 **:data-[slot=card-header]:px-0">
          {children({ onDirty: setDirty, onDone: close })}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
