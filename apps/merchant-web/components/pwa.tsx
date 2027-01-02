"use client";

import { Import as Download, X } from "reicon-react";
import { useEffect, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";

/** Chrome lo avisa una sola vez, a veces antes de que la tarjeta esté en pantalla: se guarda hasta usarlo. */
interface InstallEvent extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "pedilo.install";
const CHANGE = "pedilo:install";
let installEvent: InstallEvent | null = null;
const changed = () => window.dispatchEvent(new Event(CHANGE));

/** Registra el service worker (pantalla sin conexión y avisos) y guarda la invitación a instalar. */
export function PwaSetup() {
  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      installEvent = e as InstallEvent;
      changed();
    };
    const onInstalled = () => {
      installEvent = null;
      changed();
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return null;
}

type Invite = "none" | "button" | "ios";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE, onChange);
  return () => window.removeEventListener(CHANGE, onChange);
}

function readInvite(): Invite {
  const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (installed || !window.matchMedia("(pointer: coarse)").matches) return "none";
  if (installEvent) return "button";
  return /iPhone|iPad/.test(navigator.userAgent) ? "ios" : "none";
}

/** En el celular, invita a instalar el panel. Instalado, o si la cerró, no aparece más; en Avisos (`always`) queda a mano. */
export function InstallCard({ always = false }: { always?: boolean }) {
  const invite = useSyncExternalStore(subscribe, readInvite, () => "none" as const);
  const dismissed = useSyncExternalStore(subscribe, () => localStorage.getItem(DISMISSED_KEY) !== null, () => true);
  if (invite === "none" || (dismissed && !always)) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, "no");
    changed();
  };
  const install = async () => {
    const event = installEvent;
    installEvent = null; // sirve una sola vez
    await event?.prompt();
    changed();
  };

  return (
    <div className="flex items-center gap-3 rounded-xl border p-2 pl-4 text-sm">
      <div className="grid flex-1 gap-0.5">
        <p className="font-medium">Instalá el panel</p>
        <p className="text-muted-foreground">
          {invite === "ios" ? "Tocá Compartir y después «Agregar a inicio»." : "Se abre como una app y te avisa de cada pedido."}
        </p>
      </div>
      {invite === "button" && (
        <Button type="button" onClick={install}>
          <Download aria-hidden /> Instalar
        </Button>
      )}
      {!always && (
        <Button type="button" variant="ghost" size="icon" aria-label="No instalar" className="text-muted-foreground" onClick={dismiss}>
          <X aria-hidden />
        </Button>
      )}
    </div>
  );
}
