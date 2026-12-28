"use client";

import { BellRing, VolumeHigh as Volume2, VolumeX } from "reicon-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

/** Cada cuánto se consulta: el umbral es de 3 minutos, así que avisa a más tardar a los 3:15. */
const POLL_MS = 15_000;
const SOUND_KEY = "pedilo-admin-sound";

/**
 * Aviso del navbar (ADR 0060 y 0105): en rojo, los pedidos que el comercio no vio en 3 minutos; al
 * lado, todo lo que espera una decisión, con un link al inicio. Suena una vez cuando llega un pedido
 * en alerta o una publicidad para aprobar. El sonido se activa a mano (el navegador no deja sonar sin un toque previo) y queda recordado.
 */
export function LiveAlerts() {
  const [{ unseenOrders: alertCount, total }, setCounts] = useState({ unseenOrders: 0, total: 0 });
  const sound = useSyncExternalStore(subscribeSound, () => localStorage.getItem(SOUND_KEY) === "on", () => false);
  const previous = useRef({ unseenOrders: 0, ads: 0 });

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      try {
        const res = await fetch("/api/live-alerts", { cache: "no-store" });
        if (!res.ok || stopped) return;
        const next = (await res.json()) as { unseenOrders: number; ads: number; total: number };
        const isNew = next.unseenOrders > previous.current.unseenOrders || next.ads > previous.current.ads;
        if (isNew && localStorage.getItem(SOUND_KEY) === "on") beep();
        previous.current = next;
        setCounts(next);
      } catch {
        // Sin red: se reintenta en la próxima vuelta.
      }
    };
    void check();
    const id = setInterval(check, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, "");
    document.title = total > 0 ? `(${total}) ${base}` : base;
  }, [total]);

  const toggleSound = () => {
    localStorage.setItem(SOUND_KEY, sound ? "off" : "on");
    window.dispatchEvent(new Event(SOUND_KEY));
    if (!sound) beep();
  };

  return (
    <div className="flex items-center gap-1">
      {alertCount > 0 && (
        <Link
          href="/live"
          className="flex items-center gap-1.5 rounded-md bg-destructive px-2.5 py-1 text-xs font-semibold text-white"
        >
          <BellRing className="size-3.5" aria-hidden />
          {alertCount === 1 ? "1 pedido sin ver" : `${alertCount} pedidos sin ver`}
        </Link>
      )}
      {total > alertCount && (
        <Link href="/" className="rounded-md border px-2.5 py-1 text-xs font-semibold tabular-nums hover:bg-muted">
          {total - alertCount} <span className="max-sm:sr-only">por resolver</span>
        </Link>
      )}
      <button
        type="button"
        onClick={toggleSound}
        title={sound ? "Silenciar las alertas" : "Activar el sonido de las alertas"}
        aria-pressed={sound}
        className={cn(
          "flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground",
          sound && "text-foreground",
        )}
      >
        {sound ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
        <span className="sr-only">{sound ? "Silenciar las alertas" : "Activar el sonido de las alertas"}</span>
      </button>
    </div>
  );
}

/** Mientras la página «En vivo» está abierta, la recarga sola. */
export function LiveRefresh() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), POLL_MS);
    return () => clearInterval(id);
  }, [router, pathname]);
  return null;
}

function subscribeSound(onChange: () => void) {
  window.addEventListener(SOUND_KEY, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(SOUND_KEY, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Dos tonos cortos, sin archivo de audio. */
function beep() {
  try {
    const audio = new AudioContext();
    [880, 660].forEach((freq, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const start = audio.currentTime + i * 0.18;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.3, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      osc.connect(gain).connect(audio.destination);
      osc.start(start);
      osc.stop(start + 0.17);
    });
    setTimeout(() => void audio.close(), 600);
  } catch {
    // Navegador sin Web Audio: queda el aviso visual.
  }
}
