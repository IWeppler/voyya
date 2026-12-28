import type { AdminMerchantDetail } from "@pedilo/api-client";
import { toArgentineMobile } from "@pedilo/domain";

import { ContactButton } from "@/components/contacts/contact-button";
import { decisionMessage } from "@/lib/merchant-message";

/** Pasado este tiempo ya se le avisó, o ya entró. */
const FRESH_MS = 48 * 60 * 60 * 1000;
const isFresh = (at: string | null) => at !== null && Date.now() - Date.parse(at) < FRESH_MS;

/** Recién aprobado o rechazado: el mensaje ya escrito, para revisarlo y mandarlo por WhatsApp. */
export function DecisionNotice({ merchant, requireCardPayment }: { merchant: AdminMerchantDetail; requireCardPayment: boolean }) {
  const message = isFresh(merchant.reviewedAt) ? decisionMessage(merchant, requireCardPayment) : null;
  if (!message) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border p-4 text-sm">
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-medium">
          {merchant.displayName} {merchant.status === "APPROVED" ? "quedó aprobado" : "quedó para corregir"}
        </p>
        <p className="text-muted-foreground">Avisale: el mensaje ya está escrito, lo revisás antes de mandarlo.</p>
      </div>
      <ContactButton
        name={merchant.displayName}
        phone={toArgentineMobile(merchant.contactPhone)}
        email={merchant.contactEmail ?? merchant.owner?.email ?? null}
        message={message}
      />
    </div>
  );
}
