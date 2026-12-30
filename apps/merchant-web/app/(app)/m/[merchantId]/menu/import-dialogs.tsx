"use client";

import type { MenuPhotoStatus } from "@pedilo/api-client";
import { Loader as LoaderCircle } from "reicon-react";
import dynamic from "next/dynamic";
import { type ReactNode, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const loading = () => (
  <p role="status" className="flex items-center gap-2 py-6 text-muted-foreground">
    <LoaderCircle className="size-4 animate-spin" aria-hidden /> Abriendo…
  </p>
);
// Se bajan recién al abrir el modal: el catálogo se abre muchas más veces de las que se importa.
const ImportWizard = dynamic(() => import("./import/import-wizard").then((m) => m.ImportWizard), { loading });
const PhotoImport = dynamic(() => import("./photo-import/photo-import").then((m) => m.PhotoImport), { loading });

/** «Importar planilla» (ADR 0041) y «Cargar desde la carta» (ADR 0075), sin salir del catálogo. */
export function ImportButtons({ merchantId, photoStatus }: { merchantId: string; photoStatus: MenuPhotoStatus | null }) {
  return (
    <>
      {photoStatus?.available && (
        <ImportDialog label="Cargar desde la carta" description="Sacale fotos a tu carta y armamos los productos para que los revises.">
          {(slot) => <PhotoImport merchantId={merchantId} status={photoStatus} {...slot} />}
        </ImportDialog>
      )}
      <ImportDialog label="Importar planilla" description="Cargá o actualizá muchos productos de una vez.">
        {(slot) => <ImportWizard merchantId={merchantId} {...slot} />}
      </ImportDialog>
    </>
  );
}

export interface ImportSlot {
  /** Hay algo que se perdería al cerrar. */
  onDirty: (dirty: boolean) => void;
  /** Terminó: volver al catálogo. */
  onDone: () => void;
}

/** Tocar afuera no lo cierra, y si ya hay algo cargado pregunta antes: revisar una carta lleva varios minutos. */
function ImportDialog({
  label,
  description,
  children,
}: {
  label: string;
  description: string;
  children: (slot: ImportSlot) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const stay = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    setLeaving(false);
    setDirty(false);
  };
  return (
    <Dialog
      open={open}
      disablePointerDismissal
      onOpenChange={(next) => {
        if (next) setOpen(true);
        else if (dirty) {
          setLeaving(true);
          requestAnimationFrame(() => stay.current?.focus());
        } else close();
      }}
    >
      <DialogTrigger render={<Button type="button" variant="outline" />}>{label}</DialogTrigger>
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
