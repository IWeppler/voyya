# ADR 0117: Reclamos: resolverlos en el momento, con avisos

Estado: aceptado
Fecha: 2026-12-23

## Contexto

Un reclamo tiene 24 h para que el comercio proponga una solución (ADR 0019), pero la página arrancaba con métricas, la
lista no decía qué hacer y para responder había que entrar a cada uno, sin ver qué se había pedido ni cómo llamar al
cliente. Salía un push, pero el panel abierto no mostraba nada: el pulso no incluía los reclamos.

## Decisión

- **Bandeja:** «Para resolver» (por vencimiento), «Esperando a otros», «Terminados» y, al final, los números.
- **Se resuelve en la tarjeta:** lo que pasó, el pedido con precios, llamar o WhatsApp, la solución y los mensajes. La
  salida más común según el motivo va primera; en «Devolver una parte», tocar un producto pone el monto.
- **Qué espera al comercio** lo decide `claimTodo` (domain): responder, volver a proponer, devolver o contestar un mensaje.
- **Avisos en el panel:** los reclamos viajan en el pulso (`claims`). Suenan una vez por novedad, con otro sonido que el de
  los pedidos, y se ven en un aviso arriba, en la campana y en el menú. Entrar a Reclamos los da por vistos; el número
  del menú queda hasta resolverlos. Respetan el tema «Reclamos» de cada dispositivo (ADR 0070).
- **Recordatorio** por push 3 h antes de que venza el plazo (`CLAIM_DUE`). Se descarta si ya propuso o pasó a Voyya.
- **Reclamos pasa a Operaciones** en el menú.
- **Calificaciones por página:** clientes y retiro, lado a lado, cada una con la suya. El retiro sigue anónimo (ADR 0044).

## Consecuencias

- El comercio recibe con el reclamo el teléfono y los productos, que ya veía en el pedido. El cliente y el admin, no.
- El pulso hace hasta tres consultas chicas más.
- Hay que publicar la API antes que el panel: las tarjetas necesitan el pedido que viene con el reclamo.
