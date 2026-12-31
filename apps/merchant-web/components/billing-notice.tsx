import { formatARS } from "@pedilo/domain";
import { formatDay } from "@pedilo/web-utils";
import Link from "next/link";

import { getMerchantDebt } from "@/lib/api";
import { cn } from "@/lib/utils";

/**
 * Mora del comercio (ADR 0068): una franja de lado a lado, fija debajo del navbar en todas las páginas
 * del panel, siempre en rojo. Aviso desde el día 1, advertencia desde el día 5 y, desde el día 10, que
 * el comercio no aparece en la app. Mide siempre lo mismo (`--strip` en el layout): lo que queda fijo
 * más abajo se corre esa altura.
 */
export async function BillingNotice({ merchantId }: { merchantId: string }) {
  const debt = await getMerchantDebt(merchantId).catch(() => null);
  if (!debt || debt.stage === "CURRENT") return null;
  const paused = Boolean(debt.pausedAt);
  const amount = formatARS(debt.totalMinor);
  const [title, detail] = paused
    ? ["Tu comercio no aparece en la app", `Tenés ${amount} pendientes. Cuando lo pagues, vuelve a aparecer solo.`]
    : [
        "Tenés un pago pendiente",
        debt.stage === "WARNING" && debt.pauseAt ? `Son ${amount}. Si no lo pagás, el ${formatDay(debt.pauseAt)} tu comercio deja de aparecer en la app.` : `Son ${amount}.`,
      ];
  return (
    <div
      role="alert"
      data-strip
      className={cn(
        "sticky top-14 z-20 flex h-11 items-center justify-center gap-x-2 px-4 text-sm md:px-8",
        paused ? "bg-destructive text-white" : "bg-[color-mix(in_oklch,var(--destructive)_12%,var(--background))] text-destructive",
      )}
    >
      <p className="min-w-0 truncate">
        <span className="font-semibold">{title}</span>
        <span className="max-lg:sr-only"> · {detail}</span>
      </p>
      <Link href={`/m/${merchantId}/billing`} className="flex h-full shrink-0 items-center px-1 font-semibold underline underline-offset-4">
        Pagar ahora
      </Link>
    </div>
  );
}
