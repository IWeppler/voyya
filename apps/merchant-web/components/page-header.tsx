"use client";

import { ArrowLeft } from "reicon-react";
import Link from "next/link";
import { type ReactNode, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { buttonVariants } from "@/components/ui/button";

/** Id del lugar en el navbar del panel donde va el título de cada página. */
export const NAVBAR_TITLE_ID = "navbar-title";

/**
 * Encabezado de página. Dentro del panel de un comercio el título va al lado izquierdo del
 * navbar (por portal); en el contenido quedan solo la descripción y las acciones. En páginas sin
 * navbar (lista de comercios, alta) el título se muestra en el contenido como siempre.
 */
export function PageHeader({
  title,
  description,
  back,
  actions,
}: {
  title: string;
  description?: ReactNode;
  /** Botón para volver, a la izquierda y arriba de la descripción. */
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  // El lugar del navbar existe solo en el navegador; en el servidor se renderiza sin él.
  const slot = useSyncExternalStore(noopSubscribe, () => document.getElementById(NAVBAR_TITLE_ID), () => null);

  // Dentro del panel (main con data-panel) el título va al navbar: antes de hidratar queda oculto
  // a la vista para que no salte del contenido al navbar.
  const heading = (
    <h1 className="truncate text-xl font-semibold tracking-tight group-data-[panel=true]/panel:sr-only">{title}</h1>
  );
  const inNavbar = slot !== null;

  return (
    <>
      {inNavbar &&
        createPortal(<h1 className="truncate text-base font-semibold tracking-tight">{title}</h1>, slot)}
      {(!inNavbar || description || back || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid justify-items-start gap-1">
            {back && (
              <Link href={back.href} className={buttonVariants({ variant: "outline", className: "mb-2" })}>
                <ArrowLeft aria-hidden /> {back.label}
              </Link>
            )}
            {!inNavbar && heading}
            {description && <div className="text-sm text-muted-foreground">{description}</div>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 max-sm:w-full">{actions}</div>}
        </div>
      )}
    </>
  );
}

const noopSubscribe = () => () => {};
