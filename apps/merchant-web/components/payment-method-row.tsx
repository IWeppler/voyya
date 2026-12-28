/** Fila de un medio de pago: ícono, nombre y, a la derecha, su control. */
export const paymentRowClass = "flex min-h-14 items-center gap-3 px-4 py-2 text-sm font-medium";

export function PaymentIcon({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground [&>svg]:size-4.5">
      {children}
    </span>
  );
}
