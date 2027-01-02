# ADR 0143: Que no se venza un pedido sin que el comercio se entere

Estado: aceptado
Fecha: 2027-01-02

Cambia los plazos de los ADR [0008](0008-avisos-comercio-y-vencimientos.md) y [0122](0122-pedidos-por-encargo.md).

## Contexto

Los comercios de una ciudad chica reciben pocos pedidos y no están mirando el celular. Con un pedido del momento sonaba un
solo aviso y a los 15 minutos vencía. Un encargo vencía a las 12 horas aunque fuera para tres días después: hecho a la noche,
se caía a la mañana siguiente, a veces antes de que el local abriera. Y al comercio nadie le decía que lo había perdido.

## Decisión

- **Del momento: 30 minutos para responder.** Se insiste cada 2 minutos hasta que responde, con cuánto queda. Sin señal, al
  volver llega solo el último aviso. El cliente puede cancelar mientras tanto.
- **El cliente ve «Pedido enviado» hasta que el comercio lo acepta**, y recién ahí «Confirmado». Antes decía confirmado desde
  que llegaba.
- **Encargos: 12 horas, o más si el local estuvo cerrado.** No vencen antes de que haya estado abierto 2 horas, contando el
  horario y los cierres, con un máximo de 48. El tope sigue siendo media hora antes de la franja.
- **Dos avisos más en los encargos:** al abrir, si entró con el local cerrado, y una hora antes de vencer. De 22 a 8 no suena,
  salvo que el local esté abierto.
- **Si se vence, el comercio recibe un aviso** con el importe y la idea de pausar si no puede atender.
- **En Pedidos se ve si este dispositivo no puede avisar** con el panel cerrado. Se cierra, y vuelve al abrir el panel de nuevo.
- **«Visto» no alcanza.** Apaga la alarma del panel, pero vuelve a sonar cuando quedan 10 minutos para responder. En Pedidos va
  primero el que vence antes.
- **El aviso espera hasta el plazo del pedido** si el celular está apagado o sin señal. Antes se descartaba a la hora.

## Consecuencias

- Un cliente puede esperar hasta 30 minutos por una respuesta, y un encargo de un sábado a la noche hasta el lunes.
- Todo depende de las notificaciones del celular. Falta un segundo canal (WhatsApp, cuando Meta habilite el número).
- El admin sigue recibiendo la alerta a los 3 minutos si nadie vio el pedido.
