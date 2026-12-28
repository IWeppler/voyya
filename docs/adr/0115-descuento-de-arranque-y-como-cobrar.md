# ADR 0115: La encuesta de comercios: qué les falla, descuento de arranque y cómo cobrarles

Estado: aceptado
Fecha: 2026-12-23

Cambia del [ADR 0107](0107-encuesta-para-decidir-y-sumar.md) los lugares sin cuota y la pregunta de cuánto pagaría un comercio.

## Contexto

Todavía no está decidido cómo se les cobra a los comercios. Una cuota deja afuera a quien vende solo los fines de semana
y no crece con lo que vende el local. La encuesta prometía 3 meses sin cuota y les preguntaba a todos por un monto mensual.

## Decisión

- **Los primeros 5 comercios tienen grandes descuentos por un mes**, en lugar de 10 comercios con 3 meses sin cuota. El
  texto no nombra una cuota, así sirve para cualquier forma de cobro. El contador muestra los 5 lugares reales.
- **Primero se pregunta cómo preferirían pagar** y después cuánto, solo por la forma elegida: un porcentaje de cada venta
  (`commissionRate`), un monto fijo por venta (`saleFee`) o un monto fijo por mes (`monthlyFee`). A quien elige la mezcla o
  no sabe no se le pregunta un monto.
- La encuesta dice «catálogo» y no «menú»: también contestan comercios que no venden comida.

- **El dueño cuenta el problema antes de saber qué es Voyya:** dónde se ven sus precios y cuándo los actualizó, cuánto le
  preguntan, qué pasa con los mensajes cuando está a full, qué hace el cliente si tarda y cuántas ventas pierde así.
  Recién después hay una explicación corta de Voyya y la pregunta del precio.
- Para que sean 8 pantallas y no 10 se sacan: qué hace en el negocio, por dónde le piden, por qué no hace envíos, si le
  alcanza la gente para repartir, qué resolvería primero y qué lo haría dudar.

- **La última pregunta es si contamos con el comercio para el lanzamiento** (`launch`, 2026-12-28): sí, primero quiere
  verla o por ahora no. Va con un texto que lo tranquiliza: lo ayudamos con todo. Dice la fecha estimada, 4 de febrero de 2027: si cambia, hay que cambiarla ahí. Reemplaza a «¿Qué te gustaría hacer ahora?».

## Consecuencias

- Las respuestas anteriores a las preguntas que se sacaron quedan en la base, pero el admin ya no las muestra.
- A quien contestó antes de este cambio se le prometieron 3 meses sin cuota, y hay que cumplírselo. El admin ya no lo
  distingue: en Comercios, los 5 primeros llevan la etiqueta «Descuento por un mes».
- Falta definir de cuánto es el descuento. No se aplica solo.
- La API y el sitio se publican juntos: con uno solo actualizado, a algunos comercios les falla el envío de la encuesta.
- La cuota que hoy se puede cobrar desde el admin no cambia hasta decidir la forma de cobro.
