import type { ReactNode } from "react";

/** Bloque de una página de «Mi comercio»: título, contenido y una línea que lo separa del anterior. Sin tarjeta. */
export function SettingsSection({
  id,
  title,
  description,
  action,
  children,
}: {
  id?: string;
  title?: string;
  description?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section id={id} className="grid scroll-mt-20 grid-cols-1 gap-4 text-sm [section+&]:border-t [section+&]:pt-8">
      {(title || action) && (
        <div className="flex items-start justify-between gap-3">
          <div className="grid gap-1">
            {title && <h2 className="text-base leading-snug font-semibold">{title}</h2>}
            {description && <p className="max-w-prose text-muted-foreground">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
