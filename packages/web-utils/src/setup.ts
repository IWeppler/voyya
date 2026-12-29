/**
 * Alta guiada del comercio (ADR 0121): qué pasos hay, en qué orden y cuáles ya están. Los marca lo
 * que el comercio cargó, no por dónde pasó: así se puede dejar y retomar desde otro dispositivo.
 */

export const SETUP_SLUGS = ["negocio", "fotos", "local", "entregas", "horario", "productos", "cobros", "revisar"] as const;
export type SetupSlug = (typeof SETUP_SLUGS)[number];

export const SETUP_TITLES: Record<SetupSlug, string> = {
  negocio: "Tu negocio",
  fotos: "Logo y portada",
  local: "Dirección",
  entregas: "Pedidos y entregas",
  horario: "Horario",
  productos: "Productos",
  cobros: "Cobros",
  revisar: "Revisar y enviar",
};

export interface SetupFacts {
  logo: boolean;
  cover: boolean;
  location: {
    active: boolean;
    acceptsPickup: boolean;
    acceptsDelivery: boolean;
    activeZones: number;
    hours: number;
  } | null;
  availableProducts: number;
  /** Mercado Pago conectado, o que no le hace falta. */
  paymentsReady: boolean;
}

export interface SetupStep {
  slug: Exclude<SetupSlug, "revisar">;
  title: string;
  done: boolean;
  /** Sin esto no se puede enviar a revisión. Tiene que coincidir con `onboardingProblems` (@pedilo/domain). */
  required: boolean;
}

export function setupSteps(facts: SetupFacts): SetupStep[] {
  const location = facts.location?.active ? facts.location : null;
  const step = (slug: SetupStep["slug"], done: boolean, required = true): SetupStep => ({
    slug,
    title: SETUP_TITLES[slug],
    done,
    required,
  });
  return [
    step("negocio", true),
    step("fotos", facts.logo && facts.cover, false),
    step("local", location !== null),
    step("entregas", location !== null && location.acceptsDelivery && location.activeZones > 0),
    step("horario", location !== null && location.hours > 0),
    step("productos", facts.availableProducts > 0),
    step("cobros", facts.paymentsReady, false),
  ];
}

/** Dónde seguir: el paso después del último hecho. Lo salteado se ve en la revisión final. */
export function resumeSlug(steps: readonly SetupStep[]): SetupSlug {
  const last = steps.filter((s) => s.done).at(-1);
  return last ? slugAfter(last.slug) : "negocio";
}

export function slugAfter(slug: SetupSlug): SetupSlug {
  return SETUP_SLUGS[SETUP_SLUGS.indexOf(slug) + 1] ?? "revisar";
}

export function slugBefore(slug: SetupSlug): SetupSlug | null {
  return SETUP_SLUGS[SETUP_SLUGS.indexOf(slug) - 1] ?? null;
}

export function isSetupSlug(value: string): value is SetupSlug {
  return (SETUP_SLUGS as readonly string[]).includes(value);
}
