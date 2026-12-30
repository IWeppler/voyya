import * as Sentry from "@sentry/nextjs";

/**
 * Sentry en el navegador (ADR 0061). Sin `NEXT_PUBLIC_SENTRY_DSN` no hace nada.
 * Session Replay tapa todo el texto y las imágenes: el admin muestra datos de clientes, comercios
 * y repartidores (Ley 25.326).
 */
const environment = process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV;

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment,
  // Local, todas las trazas; en producción, una de cada diez.
  tracesSampleRate: environment === "production" ? 0.1 : 1.0,
  // El admin lo usan pocas personas: replay solo de las sesiones con un error.
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 1.0,
  dataCollection: { userInfo: false },
});

/**
 * El grabador pesa decenas de KB y no hace falta para mostrar la pantalla: se suma cuando la página
 * terminó de cargar. Un error de antes llega igual a Sentry, sin grabación.
 */
function startReplay() {
  void import("@/lib/sentry-replay")
    .then(({ replayIntegration }) => Sentry.addIntegration(replayIntegration({ maskAllText: true, maskAllInputs: true, blockAllMedia: true })))
    .catch(() => undefined);
}
if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  if (document.readyState === "complete") startReplay();
  else window.addEventListener("load", startReplay, { once: true });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
