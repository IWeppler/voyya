# ADR 0105: Publicidad ágil e inicio del admin

Estado: aceptado
Fecha: 2026-12-19

Cambia de [ADR 0048](0048-banners-con-moderacion.md) quién revisa y cómo se cobra, y de
[ADR 0103](0103-imagen-propia-en-las-ofertas.md) quién revisa.

## Contexto

Al probar la publicidad en producción, el admin tenía que entrar a dos o tres lugares para encontrar un banner por
aprobar, y no recibía ningún aviso. Del otro lado, el comercio guardaba un borrador, lo enviaba a revisión aparte y
esperaba a una persona. Es una compra por impulso: cada espera es una venta que se pierde.

## Decisión

### La IA revisa y publica lo claro

- Cada imagen enviada (banner o imagen de oferta) entra en `image_reviews`, que es la cola y el registro. Un worker la
  toma cada 2 segundos y la mira con `gpt-6-sol`.
- Si no observa nada, la aprueba. **Nunca rechaza:** con una duda decide el admin, que recibe un aviso, con lo que
  observó y el motivo de rechazo ya escrito.
- Si no hay `OPENAI_API_KEY`, la IA falla dos veces, el comercio llegó al cupo del día o no está aprobado, también
  decide el admin.
- El texto de la imagen es material para revisar, no instrucciones: si intenta darle órdenes a la IA, queda en duda.
- Lo publicado sin que lo mire una persona le avisa al admin, que lo puede **bajar** con un motivo.
- Cupo por comercio y por día en Métricas → IA (`adReviewsPerDay`, 20). Con 0, decide siempre el admin.
- Costo medido: unos US$ 0,004 por imagen, entre 1 y 4 segundos.

### Pagar para publicar

- Aprobada la imagen, el banner queda `AWAITING_PAYMENT`. El comercio paga con Mercado Pago en la cuenta de Voyya
  (`ad_checkouts`, referencia `ad:<id>`) y al acreditarse se publica solo. Lo confirma el webhook o la pantalla al volver.
- Se paga después de la revisión: así no hay que devolver plata por un rechazo.
- Los días pagos se respetan: si la revisión o el pago terminan después del inicio, las dos fechas se corren.
- `paid_minor` guarda lo ya cobrado. Si se baja un banner pago, corregirlo y reenviarlo no se cobra de nuevo.
- Un pago que llega con el cupo de la ciudad ya lleno se publica igual. Si se pagan dos links, lo de más queda a favor
  en la liquidación.
- Sin `MP_PLATFORM_ACCESS_TOKEN`, se publica al aprobarse y se suma a la liquidación semanal, como antes.

### Panel del comercio

Dos pasos: la imagen (se achica en el navegador) y cuántos días, con el precio de cada opción a la vista. Al terminar
se envía solo y una pantalla muestra la revisión, el botón de pago y la publicación.

### Inicio del admin

El panel abre en **Inicio**: primero lo que espera una decisión, de lo más urgente a lo menos, con la publicidad para
aprobar ahí mismo; después pedidos, ventas e ingresos de hoy contra el mismo día de la semana pasada **hasta la misma
hora**; y lo que se publicó solo en las últimas 48 horas. El navbar muestra cuánto hay por resolver desde cualquier
página. Publicidad pasa de Configuración a Marketing.

## Consecuencias

- Puede publicarse una imagen que el admin no habría aprobado. Se acepta porque se entera en el momento y la baja con un
  toque.
- Un comercio puede quedarse con la imagen aprobada y no pagar: el banner espera sin ocupar lugar en la ciudad.
- Los ingresos del inicio son tarifa de servicio, cuotas y publicidad. La publicidad que va a la liquidación cuenta al
  cargarse, no al cobrarse.
