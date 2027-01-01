import "leaflet/dist/leaflet.css";

import type { LatLng } from "@pedilo/domain";
import type { Map as LeafletMap } from "leaflet";
import { useEffect, useRef } from "react";

/** Se puede cambiar de proveedor sin tocar el código (lo pide la política de OpenStreetMap). */
const TILES = process.env.EXPO_PUBLIC_MAP_TILES_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

export interface WebMapView {
  center: LatLng;
  zoom: number;
}

/**
 * Mapa de OpenStreetMap para el navegador, igual que el del panel (ADR 0081). `view` lo lleva a un lugar
 * cada vez que cambia. Sin `onMove` queda quieto. Leaflet se baja recién al mostrar uno.
 */
export function WebMap({ view, onMove, onFail }: { view: WebMapView; onMove?: (view: WebMapView) => void; onFail?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const latest = useRef({ view, onMove, onFail });
  useEffect(() => {
    latest.current = { view, onMove, onFail };
  });
  const interactive = onMove !== undefined;

  useEffect(() => {
    let closed = false;
    let resize: ResizeObserver | undefined;
    void import("leaflet")
      .then(({ default: L }) => {
        if (closed || !box.current) return;
        // Acercar siempre hacia el centro: ahí está el pin y no se tiene que correr.
        const center = interactive ? "center" : false;
        const m = L.map(box.current, {
          zoomControl: false, dragging: interactive, keyboard: interactive, boxZoom: false, scrollWheelZoom: center, touchZoom: center, doubleClickZoom: center,
        });
        map.current = m;
        m.attributionControl.setPrefix(false);
        if (interactive) L.control.zoom({ position: "bottomright", zoomInTitle: "Acercar", zoomOutTitle: "Alejar" }).addTo(m);
        let loaded = false;
        L.tileLayer(TILES, {
          maxZoom: 19,
          attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
        })
          .on("tileload", () => (loaded = true))
          // Un pedazo que falta no importa; si no llegó ninguno, no hay mapa.
          .on("tileerror", () => !loaded && latest.current.onFail?.())
          .addTo(m);
        m.setView(latest.current.view.center, latest.current.view.zoom, { animate: false });
        m.on("moveend", () => {
          const { lat, lng } = m.getCenter();
          latest.current.onMove?.({ center: { lat, lng }, zoom: m.getZoom() });
        });
        resize = new ResizeObserver(() => m.invalidateSize({ pan: false }));
        resize.observe(box.current);
      })
      .catch(() => !closed && latest.current.onFail?.());
    return () => {
      closed = true;
      resize?.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    map.current?.setView(view.center, view.zoom, { animate: false });
  }, [view]);

  return (
    <div
      ref={box}
      role={interactive ? "group" : undefined}
      aria-label={interactive ? "Mapa: movelo con las flechas hasta que el pin quede en tu puerta" : undefined}
      aria-hidden={!interactive}
      // `isolation`: Leaflet usa z-index altos, que si no taparían el pin.
      style={{ position: "absolute", inset: 0, isolation: "isolate" }}
    />
  );
}
