# Prueba de Mercado Pago con plata real

Base real y credenciales productivas de la app de Voyya. Cada pago aprobado es un cobro de verdad: usar el
producto más barato, con retiro en el local, y devolverlo al terminar.

## Reglas

- **Todo del mismo modo.** Con `MP_TEST_MODE=false`, la clave pública es la productiva y cada comercio tiene que
  estar conectado en ese modo. Una conexión hecha en modo prueba guarda un token `TEST-` y sus cobros responden
  «Card Token not found»: se arregla desconectando y volviendo a conectar.
- **Tres cuentas distintas:** la de Voyya (dueña de la app, recibe la comisión), la del comercio (vende) y la de
  quien paga. No probar con la cuenta de Voyya como comercio ni pagar con la misma cuenta que vende.
- **Las tarjetas de prueba y los titulares `APRO` o `FUND` no sirven acá.**

## Preparación

1. Publicar la API con el checkout nuevo (`/pay/card-form`) y después usar la app de esta versión.
2. En el panel, «Mi comercio» del comercio de prueba: desconectar Mercado Pago y conectar la cuenta que va a
   vender, en una ventana de incógnito.

## Recorrido en el celular

| # | Qué hacer | Qué tiene que pasar |
|---|---|---|
| 1 | Pagar con tarjeta | Pedido pagado; el comercio lo recibe |
| 2 | Mirar ese pago en la cuenta del comercio | Figura la comisión de Voyya |
| 3 | Rechazar ese pedido desde el panel | Se devuelve la plata completa |
| 4 | Poner mal el código de seguridad y después bien | Se queda en el checkout y cobra el mismo pedido |
| 5 | Código mal y pasar a «Mercado Pago» | El pedido no se anula; al volver se cierra la pantalla de pago (ADR 0086) |

En el 4 y el 5, no insistir muchas veces con el código mal: el banco puede bloquear la tarjeta.
