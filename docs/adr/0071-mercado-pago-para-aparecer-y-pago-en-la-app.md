# 0071 — Mercado Pago para aparecer en la app y pago sin salir de ella

- **Estado:** Aceptada
- **Fecha:** 2026-12-11

## Contexto
- La app ofrecía primero el efectivo. La tarjeta aparecía solo si el comercio había conectado Mercado Pago (ADR 0021), y ninguno lo tenía.
- El formulario de pago se abría en el navegador del celular: se sentía como salir de la app.
- Queremos que pagar con tarjeta sea lo normal, sin obligar a cobrar solo online: el efectivo y la transferencia siguen siendo opciones del comercio.

## Decisión
- **Requisito para aparecer**, que el admin activa en «Comercios» (`merchant_listing_settings.require_card_payment`). Activado, un comercio aprobado sin Mercado Pago conectado no aparece en la app: ni en la lista, ni su página, ni como favorito, ni recibe pedidos.
  - Por defecto no se exige. Así el deploy no esconde a nadie y se activa cuando los comercios del piloto conectaron su cuenta.
  - El admin puede hacer una excepción por comercio (`merchants.card_payment_exempt`), por ejemplo mientras tramita su cuenta.
  - La regla vive en un solo lugar (`merchantListedCondition`), junto con la pausa por mora (ADR 0068).
  - El comercio aprobado sin Mercado Pago ve en «Mi comercio» que tiene que conectarlo para aparecer.
- **«¿Cómo querés pagar?» en el checkout:** una lista con «Mercado Pago» primero y elegido por defecto, después «Tarjeta de débito o crédito» (para la API las dos son el mismo medio; cambia qué muestra la pantalla de pago, con `?m=wallet|card`). Un pedido sin pagar permite «Elegir otro medio de pago»: se anula solo si sigue sin pagar (`onlyIfUnpaid`) y el checkout vuelve como estaba (antes eran tarjetas que se deslizaban). El checkout tiene dos pasos: el pedido y la entrega («Ir a pagar»), y después el pago. Después van efectivo y transferencia, si el comercio los acepta. Con tarjeta, el botón final dice «Pagar»; con la cuenta de Mercado Pago, «Continuar en Mercado Pago», porque el pago se termina allá.
- **La tarjeta se carga antes de «Pagar».** `/pay/card-form` (Card Payment Brick) solo devuelve un token de un solo uso, que la app guarda en memoria; no crea ni cobra nada. Al tocar «Pagar» la app crea el pedido y lo cobra con ese token, sin otra pantalla. Si la tarjeta es rechazada, se queda en el checkout y el reintento cobra el mismo pedido (si cambió algo, se anula y se hace otro). La página `/pay/{orderId}` sigue para la cuenta de Mercado Pago y para retomar un pedido sin pagar.
  - Si el comercio no puede cobrar online (sin conexión con Mercado Pago), también se queda en el checkout y propone otro medio: la API lo avisa antes de cobrar.
  - Si después del rechazo elige la cuenta de Mercado Pago, se paga ese mismo pedido: salir del checkout no lo anula.
  - Si el formulario no carga, la página lo dice y deja reintentar.
  - Si el pedido rechazado venció mientras se cargaba otra tarjeta, se hace uno nuevo y se cobra con esa.
  - Estas reglas están en `checkout-payment` (app de clientes), con sus tests; `cart.tsx` es la pantalla.
  - Con la cuenta de Mercado Pago no se puede sin Wallet Connect, que requiere habilitación comercial y no documenta cobros repartidos.
  - El SDK nativo (Kotlin y Swift) queda para después: necesita un módulo propio y la API de Orders, sin reparto documentado.
- **Pago dentro de la app:** la misma página de la API (Card Payment Brick) se abre en una pantalla de la app con un WebView, en vez del navegador.
  - La vuelta a `pedilo://order/{id}` cierra la pantalla. Los enlaces a la app de Mercado Pago se abren afuera.
  - En la web se sigue abriendo en una ventana aparte.
- **Sigue igual:** el cobro es split 1:1 con el token del comercio (ADR 0021).
- **Queda para decidir:** guardar la tarjeta del cliente. Con split, una tarjeta guardada pertenece a la cuenta que la guardó, así que serviría por comercio y no en toda la app. Guardarla una sola vez requiere cobrar con la cuenta de Pedilo y liquidar a los comercios, y eso hay que verlo con el contador.

## Consecuencias
- Migración `0063`: tabla `merchant_listing_settings` y columna `merchants.card_payment_exempt`.
- Con el requisito activo, los comercios de la demo en staging desaparecen salvo que tengan Mercado Pago o una excepción.
- La app suma `react-native-webview`: el pago dentro de la app necesita un build nuevo. Expo Go ya lo trae.
