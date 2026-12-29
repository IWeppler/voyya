# ADR 0122: Pedidos por encargo

Estado: aceptado
Fecha: 2026-12-29

Completa los ADR [0011](0011-pedidos-programados-y-transferencia.md) y [0121](0121-alta-guiada-del-comercio.md).

## Contexto

Los programados estaban pensados para un local que cocina en el día. Quien trabaja por encargo (tortas, viandas, regalos)
necesita días de anticipación y un tope por día. La configuración eran dos casillas y un campo en minutos, con un máximo de
48 horas, y el alta no lo preguntaba.

## Decisión

- **Una sola pregunta: «¿Cómo recibís pedidos?»** En el momento, solo por encargo o las dos cosas. Es la misma en el alta y en
  «Local y entregas». En la base siguen siendo `scheduling_enabled` y `scheduled_only`.
- **La anticipación se elige de una lista, de 1 hora a 7 días,** y se pregunta solo si hay encargos. Al elegir «Solo por
  encargo» se proponen 24 horas.
- **La API rechaza una anticipación que no deja días para elegir.** Antes se podía guardar y el comercio quedaba sin franjas.
- **Máximo por día** (`day_capacity`), además del máximo cada media hora. Un día lleno se responde con `SLOT_FULL`, que las
  apps instaladas ya entienden.
- **El comercio responde lo antes posible.** El aviso sale al instante, como en cualquier pedido, y se repite a los 30 minutos,
  a las 2 y a las 6 horas si no respondió. De 22 a 8 no se repite: pasa a las 8.
- **Sin respuesta en 12 horas, se vence.** Antes podía esperar hasta media hora antes de la franja, con el cliente sin saber.
  Sigue valiendo ese límite si llega primero.
- **Recordatorio el día anterior,** a la misma hora, además del de una hora antes.
- **La app no promete minutos** en un comercio que trabaja solo por encargo: dice con cuánta anticipación hay que pedir.

## Consecuencias

- La anticipación es del comercio, no del producto: con «Las dos cosas», una torta de 72 horas y una factura del momento
  comparten la misma. Si hace falta, se agrega por producto.
- Un encargo hecho de noche puede vencer a la mañana siguiente si el comercio no mira los avisos.
- Si se pagó con tarjeta y vence, se devuelve como cualquier pedido vencido.
- La migración 0093 tiene que correr antes de publicar los paneles.
