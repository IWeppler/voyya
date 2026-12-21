"use client";

import { type ReactNode, useEffect, useRef } from "react";

import { type Ad, firstView, trackAd } from "@/lib/ads";

/** Cuenta la vista cuando el aviso entra en pantalla y el toque al hacer clic. */
export function Tracked({ ad, className, children }: { ad: Ad; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { type, id } = ad;
  const surface = ad.type === "featured" ? ad.surface : undefined;

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const target = { type, id, surface } as Ad;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        if (firstView(target)) trackAd(target, "impression");
      },
      { threshold: 0.5 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [type, id, surface]);

  return (
    <div ref={box} className={className} onClickCapture={(e) => (e.target as Element).closest("a") && trackAd(ad, "click")}>
      {children}
    </div>
  );
}
