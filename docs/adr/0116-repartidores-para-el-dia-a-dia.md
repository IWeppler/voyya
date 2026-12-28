# ADR 0116: Repartidores: una pantalla para el día a día

Estado: aceptado
Fecha: 2026-12-23

## Contexto

«Repartidores» está en Operaciones, pero arrancaba con dos tarjetas de configuración y no mostraba ningún envío. Una
auditoría encontró además que:

- al pasar de un repartidor a otro, el formulario de pago conservaba el sentido (y a veces el monto) del anterior;
- con «Solo los míos» y nadie disponible, el pedido buscaba 10 minutos sin avisarle a nadie;
- cambiar la disponibilidad en la app del repartidor no actualizaba el panel;
- un teléfono escrito con 15 no encontraba al repartidor.

## Decisión

- **Orden de la página:** «Para resolver» (lo que no avanza solo), «En curso» y «Equipo y cuentas». Sale de los pedidos
  activos y usa las mismas acciones que el tablero. Las reglas están en `courier-desk` (domain).
- **Una fila por persona**, con lo que lleva, su saldo y cómo llamarla. De quien no es del equipo no se sabe si está
  disponible: dice «De Voyya».
- **Saldar en dos toques:** el monto y el sentido salen de la cuenta. Los movimientos y otros pagos se abren al costado,
  con el saldo que quedó después de cada uno. El panel no registra un pago sin sentido claro.
- **Quién reparte** (ADR 0101) queda en un botón que muestra la elección y se cambia ahí, sin «Guardar».
- **Solo el dueño** ve «Sumar», «Sacar» y el cambio de quién reparte; el resto del equipo ve la elección.
- **`teamUnavailable`** en el envío: la oferta es «Solo los míos» y nadie del equipo la puede tomar. El comercio elige
  ofrecerla a todos o llevarla. No se abre sola: respeta lo que eligió.
- **En vivo:** el pulso incluye quién del equipo está disponible, y el cambio avisa a los comercios de ese repartidor.
- **Teléfonos:** se comparan los 10 dígitos, sacando +54, 9, 0 y 15 (`argentinePhoneKeys`).

## Consecuencias

- El pulso hace una consulta chica más.
- Conviene publicar la API antes que el panel. Con la API anterior el panel anda, sin el aviso de equipo no disponible.
- Sigue sin asignarse a mano (ADR 0052).
