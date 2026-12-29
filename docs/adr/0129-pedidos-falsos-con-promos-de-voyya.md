# ADR 0129: Pedidos falsos con promos que paga Voyya

Estado: aceptado
Fecha: 2026-12-29

## Contexto

Las promos de Voyya se le acreditan al comercio cuando completa el pedido (ADR 0047). Un comercio podía pedirse a sí mismo, marcarlo como entregado y quedarse con el crédito.

## Decisión

**No se da la promo al propio comercio.** Ni automática ni con cupón, si quien pide es del equipo o usa un teléfono del comercio, de una sucursal o de alguien del equipo.

**El crédito espera la decisión del admin** (`HELD`) si el pedido completado tiene alguna señal:

- el cliente es del comercio (por ejemplo, se sumó al equipo después de pedir);
- se completó en menos de 3 minutos (retiro) o 10 (envío);
- otra cuenta con el mismo teléfono o la misma dirección usó una promo de Voyya en ese comercio en los últimos 30 días;
- el comercio ya tuvo 15 créditos automáticos en 7 días por pedidos sin tarjeta. Los que aprueba el admin no cuentan.

Los valores están en `PLATFORM_CREDIT`. El cliente no se entera y su descuento no cambia.

- **Admin:** los ve en «Promos de Voyya» y en el inicio, agrupados por comercio. Acredita o rechaza uno o todos; rechazar pide un motivo. Queda en la auditoría.
- **Comercio:** en su cuenta ve cuánto hay en revisión y lo rechazado con el motivo, pero no las señales.

## Consecuencias

- Una señal no es una prueba: una familia comparte dirección y un kiosco entrega rápido. Por eso nada se rechaza solo.
- Mientras espera, el crédito no descuenta de la liquidación semanal: conviene revisarlos antes del lunes a las 8.
- No detecta a quien usa teléfonos y direcciones distintos y pocos pedidos: el límite semanal acota cuánto puede sacar sin que nadie lo mire.
- Con tarjeta no hay límite semanal, pero sí el resto de las señales.
