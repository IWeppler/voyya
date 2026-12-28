# ADR 0118: Entregado no es cobrado

Estado: aceptado
Fecha: 2026-12-23

## Contexto

Una auditoría del flujo de pedidos en efectivo encontró que:

- al entregar, el pedido se iba a «Finalizados» aunque el repartidor todavía tuviera la plata. El aviso «entregado sin
  cobrar» solo se veía ahí, y esa lista trae los últimos 50: después de eso, se perdía;
- había dos registros sin relación. «El repartidor rindió» marcaba el pedido, pero en su cuenta seguía debiendo; «Recibí»
  en Repartidores bajaba la deuda, pero el pedido seguía sin cobrar;
- no había forma de decir que el repartidor se quedó con lo que se le paga por el envío, o que faltó plata;
- «Lo llevo yo» le sacaba el envío a alguien que ya estaba yendo a buscarlo.

## Decisión

- **«Por cobrar»**, fijado arriba de «Finalizados» y como filtro: lo entregado o retirado cuya plata el comercio no
  recibió (`scope=unpaid`), sin importar cuándo fue. Al recibirla pasa con el resto de los terminados. La pestaña
  «Finalizados» muestra cuántos son, también desde «En curso». Se probó como lista arriba del tablero y como quinta
  columna, y se descartó: el tablero es para lo que todavía hay que preparar o entregar.
- **«Finalizados» por páginas** de 12, con todo el historial (`GET /orders/finished`), en vez de los últimos 50 juntos.
- **Una entrega por persona:** el repartidor vuelve con la plata de todos sus pedidos. «Recibí» en cualquiera de sus
  tarjetas los junta, y se puede sacar el que no trajo.
- **Tres respuestas:** todo, «se quedó con sus envíos» u otro monto. El pedido queda cobrado siempre (el cliente pagó) y
  la diferencia queda en la cuenta entre los dos (`POST /orders/cash-received`).
- **Un solo registro:** confirmar el cobro de un pedido anota el efectivo en la cuenta del repartidor; saldar la cuenta en
  Repartidores cobra sus pedidos. Un pago parcial no, porque no se sabe de qué pedido es.
- **La plata se anota una sola vez:** registrar un pago manda el saldo que se veía (`expectedBalanceMinor`). Si la cuenta ya
  cambió (otra persona, o un reintento después de un corte), no se registra y se avisa. Los movimientos de una misma
  cuenta van de a uno.
- **Nada de cobrar antes de la entrega:** con el efectivo a cargo de un repartidor, la API rechaza confirmarlo
  (`COURIER_COLLECTS`). Si no, él quedaba debiendo una plata que ya no figuraba en «Por cobrar».
- **Con alguien yendo, el envío no se cambia:** la API rechaza sacárselo (`COURIER_ASSIGNED`). Si no puede venir, lo suelta
  desde su app.
- **Si no viene, a los 10 minutos el comercio puede buscar otro** (`POST /deliveries/{id}/release`). Cuenta desde que el
  pedido está listo y alguien lo tomó, lo último que pase: con la comida en el horno la demora no es del repartidor. Se le
  avisa, no se le vuelve a ofrecer y no le cuenta como cancelación. No es automático: puede estar en la puerta.
- Cancelar el pedido entero, dentro del plazo de siempre, sí cancela el envío.

## Consecuencias

- La API se publica antes que el panel: el panel nuevo pide `scope=unpaid`.
- Los pedidos viejos sin marcar como cobrados aparecen todos en «Por cobrar». Si esa plata ya se había arreglado en
  Repartidores, se registran con «Otro monto» en 0 para no contarla dos veces.
- Pendiente: el pedido que no se pudo entregar pasa a «Finalizados» sin registrar si la mercadería volvió.
