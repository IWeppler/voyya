"use client";

import { SETUP_SLUGS, SETUP_TITLES, isSetupSlug, type SetupSlug } from "@pedilo/web-utils";
import { Check } from "reicon-react";
import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";

import { cn } from "@/lib/utils";

/** El avance dentro del alta: el paso sale de la URL. */
export function SetupProgress({ merchantId, done }: { merchantId: string; done: SetupSlug[] }) {
  const segment = useSelectedLayoutSegment();
  return <SetupSteps current={segment && isSetupSlug(segment) ? segment : "negocio"} done={done} base={`/alta/${merchantId}`} />;
}

/**
 * «Paso 3 de 8» y una barra; en pantallas grandes, también la lista de pasos. Sin `base`
 * (todavía no hay comercio) los pasos no llevan a ningún lado.
 */
export function SetupSteps({ current, done, base }: { current: SetupSlug; done: SetupSlug[]; base?: string }) {
  const index = SETUP_SLUGS.indexOf(current);
  const total = SETUP_SLUGS.length;

  return (
    <>
      <div className="grid gap-2 lg:mb-6">
        {/* Un tramo por paso, del amarillo al naranja: la misma barra de la encuesta (apps/site). */}
        <div
          className="flex gap-1"
          role="progressbar"
          aria-label="Avance"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={index + 1}
          aria-valuetext={`Paso ${index + 1} de ${total}`}
        >
          {SETUP_SLUGS.map((slug, i) => (
            <span key={slug} className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <span
                className={cn(
                  "block size-full rounded-full transition-transform duration-350 ease-[cubic-bezier(0.3,0.8,0.3,1)] motion-reduce:transition-none",
                  i > index && "-translate-x-[110%]",
                )}
                style={{ background: `color-mix(in oklab, #ffb733, #ff5a2b ${(i / (total - 1)) * 100}%)` }}
              />
            </span>
          ))}
        </div>
        <p className="text-sm text-muted-foreground tabular-nums" aria-hidden>
          Paso {index + 1} de {total}
          <span className="lg:hidden">
            {" "}
            · <span className="font-medium text-foreground">{SETUP_TITLES[current]}</span>
          </span>
        </p>
      </div>

      <nav aria-label="Pasos del alta" className="hidden lg:block">
        <ol className="grid gap-0.5">
          {SETUP_SLUGS.map((slug, i) => {
            const isCurrent = slug === current;
            const isDone = done.includes(slug);
            const content = (
              <>
                <span
                  aria-hidden
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors duration-200",
                    isDone
                      ? "bg-emerald-600 text-white"
                      : isCurrent
                        ? "bg-foreground text-background"
                        : "border text-muted-foreground",
                  )}
                >
                  {isDone ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span className={isCurrent ? "font-medium" : "text-muted-foreground"}>{SETUP_TITLES[slug]}</span>
                {isDone && <span className="sr-only">(listo)</span>}
              </>
            );
            const row = cn("flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm", isCurrent && "bg-muted");
            return (
              <li key={slug}>
                {base ? (
                  <Link
                    href={`${base}/${slug}`}
                    aria-current={isCurrent ? "step" : undefined}
                    className={cn(row, "transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none")}
                  >
                    {content}
                  </Link>
                ) : (
                  <span className={row} aria-current={isCurrent ? "step" : undefined}>
                    {content}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
