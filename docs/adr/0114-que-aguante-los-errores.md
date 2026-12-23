# ADR 0114: Pedidos, devoluciones y avisos cuando algo falla

Estado: aceptado
Fecha: 2026-12-22

## Contexto

Una auditoría antes de publicar en Google Play encontró fallas que aparecen con mala señal o cuando un servicio externo no responde.
Si se perdía la respuesta al confirmar un pedido, salir del carrito y volver a confirmar creaba otro.

## Decisión

- **Pedido repetido:** la clave de cada confirmación se guarda en el teléfono, por cuenta y comercio, hasta saber qué pasó. Si el pedido
  ya había entrado, la app abre ese y lo dice. Si ya terminó, pide confirmar de nuevo. Confirmar corta a los 20 segundos.
- **Cortes en pantalla:** el pedido y la carta ya cargados quedan a la vista aunque falle una actualización.
- **Devoluciones:** un límite pasajero de Mercado Pago (429) o una espera (408) se reintentan, hasta 8 veces en cerca de una hora y media.
  Una que quedó en proceso se consulta, no se vuelve a pedir, hasta 7 días. Si falla, avisa al admin, que la reintenta desde «En vivo».
  Si Mercado Pago la rechazó, el reintento usa una clave nueva; si no se sabe qué pasó, la misma, para no devolver dos veces.
- **Avisos push:** a los 15 minutos se le pregunta a Expo si llegaron. Un celular sin la app se olvida. Cualquier otro error va a los logs
  y al admin, como mucho una vez cada 12 horas.
- **IP real:** `TRUST_PROXY_HOPS = "2"`. Fly suma dos direcciones a `x-forwarded-for`: la del cliente y la suya.
- **Actualización obligatoria:** el admin fija en Web el build mínimo de Android de cada app. Los más viejos ven una pantalla con el link a
  la tienda. Si no se puede consultar, la app sigue. El repartidor con un envío en curso lo termina antes.

## Consecuencias

- Migración 0089: tabla `push_tickets` y dos columnas en `site_info`.
- La API se publica antes que el panel. Lo de las apps necesita builds nuevos.
- Un build sin esta pantalla no se puede obligar a actualizar: tiene que estar en el primero que se publique.
- En iPhone no hay build mínimo: la numeración es otra y se suma cuando se publique ahí.
