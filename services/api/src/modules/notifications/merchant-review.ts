import type { DbOrTx } from "../../db/client";
import { EmailKind, emailOutbox, type MerchantEmailData, NotificationAudience, NotificationKind, notificationOutbox } from "./schema";

/**
 * Avisos del alta de un comercio (ADR 0121). Se llaman dentro de la transacción del hecho. Van
 * aparte de `service.ts` porque ese archivo usa a `merchants`, que es quien llama a este.
 */

/** Un comercio espera revisión → aviso a los navegadores del admin. */
export async function notifyMerchantSubmitted(tx: DbOrTx, m: { merchantId: string; merchantName: string; resubmitted: boolean }): Promise<void> {
  await tx.insert(notificationOutbox).values({
    kind: NotificationKind.MERCHANT_SUBMITTED,
    audience: NotificationAudience.ADMIN,
    merchantId: m.merchantId,
    payload: {
      title: m.resubmitted ? "Un comercio corrigió sus datos" : "Comercio nuevo para revisar",
      body: `${m.merchantName} espera tu aprobación.`,
      url: `/merchants/${m.merchantId}`,
      tag: `admin-merchant-${m.merchantId}`,
    },
  });
}

/** Aprobado o rechazado → email a cada dueño y aviso a los navegadores del comercio. */
export async function notifyMerchantReviewed(tx: DbOrTx, ownerIds: string[], approved: boolean, data: MerchantEmailData): Promise<void> {
  if (ownerIds.length > 0) {
    const kind = approved ? EmailKind.MERCHANT_APPROVED : EmailKind.MERCHANT_REJECTED;
    await tx.insert(emailOutbox).values(ownerIds.map((userId) => ({ kind, userId, data })));
  }
  await tx.insert(notificationOutbox).values({
    kind: NotificationKind.MERCHANT_REVIEWED,
    audience: NotificationAudience.MERCHANT,
    merchantId: data.merchantId,
    payload: {
      title: approved ? "Tu comercio está aprobado" : "Tu comercio necesita una corrección",
      body: approved
        ? data.missingCard
          ? "Conectá Mercado Pago para aparecer en la app."
          : "Entrá al panel para empezar a recibir pedidos."
        : (data.reason ?? "Entrá al panel para ver qué falta."),
      url: approved ? `/m/${data.merchantId}${data.missingCard ? "/profile" : ""}` : `/alta/${data.merchantId}`,
      tag: `merchant-review-${data.merchantId}`,
    },
  });
}
