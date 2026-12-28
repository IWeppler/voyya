"use client";

import type { City } from "@pedilo/api-client";
import { formatPoint, type MapPoint, parsePoint } from "@pedilo/web-utils";
import { Loader as LoaderCircle, Gps as LocateFixed, Pin as MapPin, Search } from "reicon-react";
import dynamic from "next/dynamic";
import { type Ref, useImperativeHandle, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { findAddress } from "@/lib/address-actions";

import type { MapView } from "./map-canvas";

const MapCanvas = dynamic(() => import("./map-canvas"), { ssr: false, loading: () => <div className="size-full animate-pulse bg-muted motion-reduce:animate-none" /> });

/** Se distingue una casa de la de al lado. */
const DOOR_ZOOM = 18;
const STREET_ZOOM = 17;
const TOWN_ZOOM = 15;
const ZOOM = { exact: DOOR_ZOOM, street: STREET_ZOOM, city: TOWN_ZOOM };

export interface LocationPickerHandle {
  /** Otra ciudad: el pin que había ya no sirve. */
  cityChanged: (cityId: string) => void;
  /** Terminó de escribir la dirección. */
  addressChanged: () => void;
}

/**
 * Dónde está el local, en un mapa (ADR 0081). El pin queda fijo en el centro y se mueve el mapa, como
 * en la app de clientes. Sigue a la ciudad y la dirección escritas mientras nadie haya puesto el pin; si solo se encontró la calle o el pueblo,
 * no se da por marcado hasta que la persona lo mueve. Viaja en `coords`, que también se puede escribir.
 */
export function LocationPicker({ ref, cities, saved, initial, error }: { ref?: Ref<LocationPickerHandle>; cities: City[]; saved: string; initial: string; error?: string | undefined }) {
  const root = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState(initial);
  const [view, setView] = useState<MapView | null>(() => {
    const p = parsePoint(initial);
    return p ? { center: p, zoom: DOOR_ZOOM } : null;
  });
  /** Moviendo el pin: guarda lo que había, para poder cancelar. */
  const [editing, setEditing] = useState<{ before: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [searching, startSearch] = useTransition();
  const [locating, setLocating] = useState(false);

  /** El pin lo puso la persona (o ya estaba guardado): la dirección no lo mueve. */
  const placed = useRef(Boolean(parsePoint(initial)));
  /** Lo último que se buscó, para no repetirlo, y el turno: una respuesta vieja no pisa a una nueva. */
  const searched = useRef("");
  const turn = useRef(0);

  const point = parsePoint(coords) ?? null;
  const unsaved = point !== null && formatPoint(point) !== saved;

  const goTo = (p: MapPoint, zoom: number, marked: boolean) => {
    setView({ center: p, zoom });
    if (marked) setCoords(formatPoint(p));
  };

  const search = (cityId?: string) => {
    const form = root.current?.closest("form");
    const data = form ? new FormData(form) : null;
    const address = String(data?.get("addressLine") ?? "").trim();
    const wanted = cityId ?? data?.get("cityId");
    const city = cities.find((c) => c.id === wanted);
    const mine = ++turn.current;
    searched.current = address;
    setEditing((e) => e ?? { before: coords });
    startSearch(async () => {
      const found = city ? await findAddress(address, city.slug, city.name).catch(() => null) : null;
      if (mine !== turn.current) return;
      if (found) goTo(found.point, ZOOM[found.kind], found.kind === "exact");
      setNotice(
        found?.kind === "exact"
          ? "Encontramos tu dirección. Si el pin no quedó justo en la puerta, mové el mapa."
          : found?.kind === "street"
            ? "Encontramos la calle, pero no la altura. Mové el mapa hasta que el pin quede en tu puerta."
            : found
              ? `Este es el centro de ${city!.name}. Mové el mapa hasta que el pin quede en tu puerta.`
              : // Sin saber dónde es, no se muestra un mapa de cualquier lado.
                "El buscador no respondió. Probá de nuevo o, si estás en el local, tocá «Estoy en el local».",
      );
    });
  };

  useImperativeHandle(ref, () => ({
    cityChanged: (cityId) => {
      placed.current = false;
      setCoords("");
      setView(null);
      search(cityId);
    },
    addressChanged: () => {
      const address = root.current?.closest("form")?.querySelector<HTMLInputElement>("[name=addressLine]")?.value.trim() ?? "";
      if (!placed.current && address.length >= 3 && address !== searched.current) search();
    },
  }));

  const locateMe = () => {
    const fail = () => {
      setLocating(false);
      setNotice("No pudimos obtener tu ubicación. Revisá el permiso del navegador, o mové el mapa.");
    };
    if (!navigator.geolocation) return fail();
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        placed.current = true;
        turn.current++;
        goTo({ lat: pos.coords.latitude, lng: pos.coords.longitude }, DOOR_ZOOM, true);
        setNotice("Te ubicamos. Si el pin no quedó justo en la puerta, mové el mapa.");
      },
      fail,
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const cancel = () => {
    const before = parsePoint(editing!.before) ?? null;
    placed.current = before !== null;
    turn.current++;
    setCoords(editing!.before);
    setView(before ? { center: before, zoom: DOOR_ZOOM } : null);
    setEditing(null);
    setNotice(null);
  };

  const type = (raw: string) => {
    setCoords(raw);
    const p = parsePoint(raw);
    placed.current = Boolean(p);
    turn.current++;
    if (p) setView({ center: p, zoom: DOOR_ZOOM });
    else if (p === null && !editing) setView(null);
  };

  return (
    <div ref={root} role="group" aria-labelledby="coords-title" className="grid gap-2">
      <p id="coords-title" className="text-sm leading-none font-medium">
        Ubicación en el mapa (opcional)
      </p>

      {view && (
        <div className="relative isolate h-72 overflow-hidden rounded-lg border">
          <MapCanvas view={view} interactive={editing !== null} onMove={(p) => {
              placed.current = true;
              turn.current++;
              setCoords(formatPoint(p));
            }} onFail={() => setFailed(true)} />
          {/* La punta marca el centro del mapa. */}
          <MapPin
            className="pointer-events-none absolute bottom-1/2 left-1/2 z-[1000] size-10 -translate-x-1/2 translate-y-[3px] text-primary drop-shadow-md"
            weight="Filled"
            aria-hidden
          />
        </div>
      )}

      {editing ? (
        <>
          <p role="status" className="text-sm text-muted-foreground">
            {searching ? "Buscando tu dirección…" : notice ?? "Mové el mapa hasta que el pin quede en tu puerta."}
          </p>
          {failed && <p className="text-sm text-destructive">No se pudo cargar una parte del mapa. Si no lo ves, pegá las coordenadas acá abajo.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={!point || searching} onClick={() => setEditing(null)}>
              Listo
            </Button>
            <Button type="button" variant="outline" disabled={searching} onClick={() => search()}>
              {searching ? <LoaderCircle className="animate-spin" aria-hidden /> : <Search aria-hidden />}
              Buscar mi dirección
            </Button>
            <Button type="button" variant="outline" disabled={locating} onClick={locateMe}>
              {locating ? <LoaderCircle className="animate-spin" aria-hidden /> : <LocateFixed aria-hidden />}
              Estoy en el local
            </Button>
            <Button type="button" variant="ghost" onClick={cancel}>
              Cancelar
            </Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setNotice(null);
              if (point) setEditing({ before: coords });
              else search();
            }}
          >
            <MapPin aria-hidden />
            {point ? "Mover el pin" : "Marcar en el mapa"}
          </Button>
          <p className="min-w-0 flex-1 basis-48 text-sm text-muted-foreground">
            {unsaved ? "Guardá los cambios para que quede esta ubicación." : "Hace falta para cobrar el envío por distancia."}
          </p>
        </div>
      )}

      <details open={error ? true : undefined} className="text-sm">
        <summary className="w-fit cursor-pointer text-muted-foreground select-none hover:text-foreground pointer-coarse:py-2">
          Pegar coordenadas de Google Maps
        </summary>
        <div className="grid gap-1.5 pt-2">
          <Label htmlFor="coords" className="sr-only">
            Latitud y longitud
          </Label>
          <Input
            id="coords"
            name="coords"
            value={coords}
            onChange={(e) => type(e.target.value)}
            placeholder="-29.230512, -61.769834"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "coords-error" : "coords-hint"}
          />
          {error ? (
            <p id="coords-error" role="alert" className="text-xs text-destructive">
              {error}
            </p>
          ) : (
            <p id="coords-hint" className="text-xs text-muted-foreground">
              Latitud y longitud, separadas por coma. Dejalo vacío para quitar la ubicación.
            </p>
          )}
        </div>
      </details>
    </div>
  );
}
