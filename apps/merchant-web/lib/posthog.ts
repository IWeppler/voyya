import type { PostHog } from "posthog-js";

/**
 * PostHog cargado aparte: pesa más de 100 KB y ninguna pantalla lo necesita para mostrarse. Lo que se
 * llama antes de que termine de bajar espera y corre en el mismo orden. Sin clave no se descarga.
 * Importar siempre desde acá: un `import` directo de `posthog-js` lo devuelve a todas las páginas.
 */
const enabled = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY || process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN);
let sdk: Promise<PostHog> | null = null;

/** Si no se pudo bajar (sin señal, bloqueador), se pierde la medición y nada más. */
async function run(action: (posthog: PostHog) => void): Promise<void> {
  if (!enabled || typeof window === "undefined") return;
  try {
    sdk ??= import("posthog-js").then((m) => m.default);
    action(await sdk);
  } catch {
    // Es una métrica: no se muestra ni se reintenta.
  }
}

export const posthog = {
  init: (...args: Parameters<PostHog["init"]>) => run((p) => void p.init(...args)),
  capture: (...args: Parameters<PostHog["capture"]>) => run((p) => void p.capture(...args)),
  captureException: (...args: Parameters<PostHog["captureException"]>) => run((p) => void p.captureException(...args)),
  identify: (...args: Parameters<PostHog["identify"]>) => run((p) => p.identify(...args)),
  reset: () => run((p) => p.reset()),
  optIn: () => run((p) => p.opt_in_capturing({ captureEventName: false })),
  optOut: () => run((p) => p.opt_out_capturing()),
};
