"use client";

import type { MerchantClaim as Claim } from "@pedilo/api-client";
import { CLAIM_REASON_LABELS, CLAIM_RESOLUTION_LABELS, formatARS } from "@pedilo/domain";
import { ChevronRight } from "reicon-react";
import Link from "next/link";

import { useShowMore } from "@/components/show-more";

/** Los que no piden nada del comercio, en una línea: qué fue y en qué quedó. */
export function ClaimRows({ merchantId, claims }: { merchantId: string; claims: Claim[] }) {
  const { shown, button } = useShowMore(claims.length);
  return (
    <div className="grid gap-2">
      <ul className="divide-y overflow-hidden rounded-xl border bg-card text-sm">
        {claims.slice(0, shown).map((c) => (
          <li key={c.id}>
            <Link href={`/m/${merchantId}/claims/${c.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
              <span className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-2">
                <span className="truncate">
                  <span className="font-mono font-medium">{c.orderCode}</span> · {CLAIM_REASON_LABELS[c.reason]}
                </span>
                <span className="truncate text-muted-foreground">{outcome(c)}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {button}
    </div>
  );
}

function outcome(c: Claim): string {
  const proposal = c.proposal && `${CLAIM_RESOLUTION_LABELS[c.proposal.type]}${c.proposal.amountMinor ? ` de ${formatARS(c.proposal.amountMinor)}` : ""}`;
  switch (c.status) {
    case "MERCHANT_REVIEW":
      return `Espera al cliente · ${proposal}`;
    case "PAYMENT_REFUND_PENDING":
      return "Mercado Pago está haciendo la devolución";
    case "ESCALATED":
      return c.sensitive ? "Lo revisa Voyya · salud o seguridad" : "Lo revisa Voyya";
    default:
      return c.refundedMinor ? `Devolviste ${formatARS(c.refundedMinor)}` : (proposal ?? c.resolutionNote ?? "Cerrado");
  }
}
