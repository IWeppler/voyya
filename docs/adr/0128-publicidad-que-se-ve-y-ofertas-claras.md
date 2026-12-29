# ADR 0128: Publicidad que se ve y ofertas claras

Estado: aceptado
Fecha: 2026-12-29

## Contexto

La auditoría de publicidad y promociones encontró que se podía cobrar publicidad que nadie veía, que algunas ofertas no mostraban sus condiciones y que el total podía subir al confirmar sin aviso.

## Decisión

**Publicidad**

- **Solo si el comercio aparece en la app.** Uno sin publicar, pausado por deuda, sin Mercado Pago cuando es obligatorio o sin sucursal activa en la ciudad no puede enviar, comprar ni pagar publicidad (`409 MERCHANT_HIDDEN`). El panel dice por qué.
- **El banner de una oferta sigue a la oferta.** Si está pausada, terminó, se agotó o no tiene productos disponibles, no se muestra. Vuelve solo si la oferta vuelve; el tiempo pago sigue corriendo y el panel lo avisa.
- **Cupo por momento.** Se cuentan los que coinciden a la vez, no todos los del período.
- **Pagó de más.** Si reenvía un banner con un paquete más barato, la diferencia va a favor en su liquidación al aprobarse.
- **Pago devuelto o desconocido.** La publicidad deja de mostrarse, lo que se había acreditado vuelve a deberse, se avisa al comercio y al admin, y el cobro sale de los ingresos.

**Promociones**

- **Condiciones siempre a la vista:** mínimo, tope y productos, en la app, en la web y en las vistas previas de los paneles. La franja de la imagen propia pasa del 40 % al 45 % del alto.
- **Total esperado.** El pedido manda el total que vio el cliente (`expectedTotalMinor`). Si ahora es más, `409 TOTAL_CHANGED` y se vuelve a confirmar; si es menos, entra. Las versiones viejas de la app no lo mandan y siguen igual.
- **Códigos repetidos.** El cupón de Voyya le gana al del comercio solo si está vigente y vale ahí. El comercio no puede crear un código que ya usa una promo activa de Voyya (`409 CODE_TAKEN`).
- **Ofertas sin productos disponibles:** no se muestran.
- **Monto fijo sin un mínimo mayor:** se permite, pero el formulario avisa que puede dejar pedidos gratis.

## Consecuencias

- La publicidad que ya estaba paga no se detiene ni se devuelve si después se pausa al comercio.
- Las imágenes de ofertas ya aprobadas se diseñaron con la franja del 40 %: conviene mirarlas.
- Falta un control contra pedidos falsos con promos que paga Voyya: hasta entonces, usarlas con cupo total y fecha de fin.
