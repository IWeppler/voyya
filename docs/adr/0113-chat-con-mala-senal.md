# ADR 0113: El chat con mala señal

Estado: aceptado
Fecha: 2026-12-22

## Contexto

En una prueba local, el chat (ADR 0058 y 0059) entregó todos los mensajes. Las fallas aparecían con cortes: un reintento
duplicaba el mensaje, un mensaje podía quedar como leído sin que nadie lo viera, y un corte corto tapaba la conversación. Además,
tocar el aviso de un mensaje no abría el chat en la app de clientes.

## Decisión

- **Reintentos:** la app manda una clave por mensaje (`clientKey`). Repetir el mismo texto dentro de los dos minutos, si no hubo
  respuesta, usa la misma clave y la API no lo guarda ni lo avisa otra vez. Es opcional: las versiones viejas siguen andando.
- **Leído:** se marca hasta el último mensaje devuelto, no hasta la hora de la consulta. Los mensajes de una conversación se
  guardan de a uno, con horas siempre crecientes.
- **Cortes:** al reconectarse el canal en vivo, las apps vuelven a pedir el chat. Con mensajes ya cargados, un error de red no los
  tapa ni borra lo que se está escribiendo.
- **Tiempo límite:** la app de clientes corta a los 20 segundos las lecturas y el chat. Confirmar un pedido quedó sin límite hasta el ADR 0114.
- **Avisos:** la app de clientes abre la conversación que trae el aviso.

## Consecuencias

- Columna `client_key` en `order_messages` (migración 0088).
- Lo de las apps necesita builds nuevos. La API se publica antes.
- Sigue sin haber una cola: un mensaje escrito sin señal no sale solo, hay que tocar «Enviar» de nuevo.
