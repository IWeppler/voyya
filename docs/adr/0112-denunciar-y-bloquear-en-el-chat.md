# ADR 0112: Denunciar y bloquear en el chat

Estado: aceptado
Fecha: 2026-12-22

## Contexto

Google Play pide que las apps donde las personas se escriben permitan denunciar y bloquear desde la app. El chat del pedido
(ADR 0058) no tenía ninguna de las dos.

## Decisión

- **Dónde:** los tres puntos del chat, en la app del cliente (con el comercio y con el repartidor) y en la del repartidor.
- **Bloquear** corta la conversación para los dos (409 `CHAT_BLOCKED`), también en otros pedidos entre las mismas partes. El
  pedido sigue igual. Lo deshace solo quien bloqueó.
- **Denunciar** pide un motivo y un texto opcional. Queda una denuncia abierta por parte y conversación. La otra parte no se
  entera.
- **Admin → Denuncias:** muestra la conversación y se resuelve con una nota interna. Suspender se hace en Repartidores o
  Comercios, como siempre.
- **Baja de cuenta:** se borran los mensajes, los bloqueos y el texto de la denuncia. Queda el motivo.

## Consecuencias

- Tablas `chat_blocks` y `chat_reports` (migración 0087).
- El comercio todavía no puede denunciar ni bloquear desde su panel.
- El admin no recibe un aviso cuando entra una denuncia: hay que mirar la sección.
- Hacen falta builds nuevos. La API se publica antes que las apps.
