import { CreditCard } from "reicon-react";

import { PaymentIcon, paymentRowClass } from "@/components/payment-method-row";
import { SubmitButton } from "@/components/submit-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

interface Connection {
  available: boolean;
  connected: boolean;
  status: "CONNECTED" | "NEEDS_REAUTH" | null;
  liveMode: boolean | null;
  connectedAt: string | null;
}

/**
 * Cobro con tarjeta (ADR 0021): el comercio conecta su cuenta de Mercado Pago. La plata entra a su
 * cuenta y Mercado Pago le descuenta en el momento la tarifa de servicio que pagó el cliente (ADR 0066).
 */
export function MercadoPagoRow({
  connection,
  result,
  connect,
  disconnect,
}: {
  connection: Connection;
  result: string | undefined;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
}) {
  return (
    <div className="grid gap-3">
      {result === "error" && (
        <Alert variant="destructive">
          <AlertDescription>No se pudo conectar. Probá de nuevo: el link vence a los 10 minutos.</AlertDescription>
        </Alert>
      )}
      {result === "busy" && (
        <Alert>
          <AlertDescription>
            Tenés pedidos en curso o devoluciones con Mercado Pago. Vas a poder desconectar o cambiar la cuenta cuando terminen.
          </AlertDescription>
        </Alert>
      )}
      {connection.status === "NEEDS_REAUTH" && (
        <Alert variant="destructive">
          <AlertDescription>La conexión venció: conectá tu cuenta otra vez para seguir cobrando con tarjeta.</AlertDescription>
        </Alert>
      )}
      <div className="rounded-lg border">
        <div className={`${paymentRowClass} flex-wrap`}>
          <PaymentIcon>
            <CreditCard />
          </PaymentIcon>
          <div className="min-w-0 flex-1 basis-40">
            <p className="flex items-center gap-2">
              Tarjeta
              {connection.connected && <Badge>Conectado{connection.liveMode === false ? " · prueba" : ""}</Badge>}
            </p>
            <p className="text-xs font-normal text-muted-foreground">
              {connection.available ? "Con tu cuenta de Mercado Pago" : "Todavía no está habilitado en Voyya"}
            </p>
          </div>
          {connection.available &&
            (connection.connected ? (
              <form action={disconnect}>
                <SubmitButton variant="ghost" size="sm" pendingText="Desconectando…">
                  Desconectar
                </SubmitButton>
              </form>
            ) : (
              <form action={connect}>
                <SubmitButton size="sm" pendingText="Abriendo…">
                  Conectar
                </SubmitButton>
              </form>
            ))}
        </div>
      </div>
    </div>
  );
}
