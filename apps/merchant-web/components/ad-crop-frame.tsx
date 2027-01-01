"use client";

import { AD_IMAGE } from "@pedilo/domain";
import { type PointerEvent, useRef } from "react";

import { cn } from "@/lib/utils";

export interface Focus {
  x: number;
  y: number;
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/**
 * El recorte de la foto del banner (ADR 0140): se arrastra la imagen para encuadrarla. La barra de abajo hace lo mismo
 * con el teclado. Solo se mueve en el eje que sobra.
 */
export function AdCropFrame({ url, size, focus, onFocus }: { url: string; size: { width: number; height: number } | null; focus: Focus; onFocus: (f: Focus) => void }) {
  const drag = useRef<{ pointer: number; at: number; from: number; overflow: number } | null>(null);
  const ratio = size ? size.width / size.height : AD_IMAGE.aspect;
  const wide = ratio > AD_IMAGE.aspect;
  // Una imagen que ya tiene esa forma no tiene nada que mover.
  const movable = size !== null && Math.abs(ratio - AD_IMAGE.aspect) > 0.02;

  const down = (e: PointerEvent<HTMLDivElement>) => {
    // Un segundo dedo no toma el arrastre.
    if (!movable || drag.current || e.button !== 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    const overflow = wide ? box.height * ratio - box.width : box.width / ratio - box.height;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointer: e.pointerId, at: wide ? e.clientX : e.clientY, from: wide ? focus.x : focus.y, overflow };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    const next = clamp(d.from - (((wide ? e.clientX : e.clientY) - d.at) / d.overflow) * 100);
    onFocus(wide ? { ...focus, x: next } : { ...focus, y: next });
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointer === e.pointerId) drag.current = null;
  };

  return (
    <div className="grid gap-2">
      <div
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className={cn(
          "relative aspect-[6/5] w-full overflow-hidden rounded-xl border bg-muted select-none",
          movable && "cursor-grab active:cursor-grabbing",
          // A lo ancho, la página se puede seguir desplazando con el dedo.
          movable && (wide ? "touch-pan-y" : "touch-none"),
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- vista previa (blob: o imagen de la API) */}
        <img src={url} alt="La foto del banner" draggable={false} className="size-full object-cover" style={{ objectPosition: `${focus.x}% ${focus.y}%` }} />
      </div>
      {movable && (
        <label className="grid gap-1.5 text-sm text-muted-foreground">
          Arrastrá la imagen para encuadrarla, o usá la barra.
          <input
            type="range"
            min={0}
            max={100}
            aria-label={wide ? "Encuadre a los costados" : "Encuadre hacia arriba o abajo"}
            value={Math.round(wide ? focus.x : focus.y)}
            onChange={(e) => onFocus(wide ? { ...focus, x: Number(e.target.value) } : { ...focus, y: Number(e.target.value) })}
            className="accent-primary"
          />
        </label>
      )}
    </div>
  );
}
