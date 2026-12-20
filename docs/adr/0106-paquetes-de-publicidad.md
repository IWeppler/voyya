# ADR 0106 — Publicidad por paquetes: qué, dónde y cuánto

- **Estado:** Aceptada
- **Fecha:** 2026-12-19
- **Relacionada con:** ADR 0048 (banners), ADR 0073 (destacados), ADR 0105 (publicidad ágil)

## Contexto

El comercio entraba a hacer publicidad y lo primero que se le pedía era una imagen. Nunca se le preguntaba qué quería
promocionar, y tocar el banner abría siempre el comercio. El precio era días × una tarifa: no se podía vender un día
suelto a un valor y una semana con descuento, y las duraciones estaban fijas en el código. El «Destacado» de la lista
existía, pero solo lo cargaba el admin.

## Decisión

### Qué se promociona

Un banner promociona el **comercio**, un **producto** o una **oferta** (`ad_banners.target`, `product_id`,
`promotion_id`). De ahí salen:

- **El nombre** (`title`), que antes era «Publicidad de …» en todos.
- **La imagen propuesta:** la foto del producto, la imagen de la oferta (o la de uno de sus productos) o la portada del
  comercio. La recorta la API con las mismas reglas que una imagen propia.
- **A dónde lleva el toque:** al producto, o al producto de una oferta que tiene uno solo. Si no se puede pedir, o en
  los demás casos, al comercio.

Una oferta no puede terminar antes que su publicidad. Se controla al guardar, al enviar y al cobrar.

### Cuánto sale

El precio depende de **dónde aparece y por cuánto tiempo**, no de qué promociona: el espacio que ocupa es el mismo. Cada
lugar (`BANNER`, `FEATURED`) tiene sus paquetes en `ad_packages`: duración en horas, precio y, como mucho, uno
recomendado. El admin los edita en Marketing → Publicidad. Un lugar sin paquetes no se ofrece.

- El ahorro que ve el comercio se calcula contra el precio por hora del paquete más corto.
- La migración crea 24 horas, 3 días y 7 días con la tarifa por día que ya había, y saca esas dos columnas.
- El precio se fija al enviar el banner o al comprar el destacado. Cambiar un paquete no toca lo anterior.

### Destacado comprado por el comercio

Se elige en el mismo flujo y se paga en el momento, porque no lleva imagen para revisar. Mientras espera el pago
(`featured_placements.status = 'AWAITING_PAYMENT'`) no se ve ni ocupa lugar. `ad_checkouts` cobra un banner o un
destacado. El admin lo sigue pudiendo cargar, y en ese caso va a la liquidación.

### Fechas y lugares

- Sin fecha elegida, empieza al publicarse. Las horas pagas se entregan enteras: si la revisión o el pago tardan, las
  fechas se corren. Por eso un banner aprobado ya no vence sin pagar.
- El cupo se controla también al enviar, antes de revisar y cobrar, y el mensaje dice cuándo se libera un lugar.

## Consecuencias

- La API nueva no acepta el formulario anterior (`endsAt`): hay que publicar el panel de comercios enseguida después.
- Las apps de clientes ya instaladas siguen abriendo el comercio: para abrir el producto hace falta una versión nueva.
- El tiempo corre aunque el comercio esté cerrado y la publicidad no se vea. Se avisa al elegir.
- Si se acredita un pago con el cupo ya lleno, sale igual: la plata entró.
