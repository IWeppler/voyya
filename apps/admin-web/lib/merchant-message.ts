import { MERCHANT_PANEL_URL } from "./site";

interface Decided {
  id: string;
  displayName: string;
  status: string;
  rejectionReason: string | null;
  payment: { acceptsCard: boolean; cardExempt: boolean };
}

/** WhatsApp para contarle al comercio cómo le fue (ADR 0121). null si no hay nada que contar. */
export function decisionMessage(m: Decided, requireCardPayment: boolean): string | null {
  if (m.status === "APPROVED") {
    const missingCard = requireCardPayment && !m.payment.acceptsCard && !m.payment.cardExempt;
    return missingCard
      ? `¡Hola! Te escribimos de Voyya: ${m.displayName} ya está aprobado. Falta un paso para aparecer en la app: conectar tu cuenta de Mercado Pago. Lo hacés acá: ${MERCHANT_PANEL_URL}/m/${m.id}/profile`
      : `¡Hola! Te escribimos de Voyya: ${m.displayName} ya está aprobado. Entrá al panel para empezar a recibir pedidos: ${MERCHANT_PANEL_URL}/m/${m.id}`;
  }
  if (m.status === "REJECTED") {
    return `¡Hola! Te escribimos de Voyya. Revisamos ${m.displayName} y hay algo para corregir antes de aprobarlo: ${m.rejectionReason ?? "revisá tus datos"}\n\nCorregilo y envialo de nuevo acá: ${MERCHANT_PANEL_URL}/alta/${m.id}`;
  }
  return null;
}
