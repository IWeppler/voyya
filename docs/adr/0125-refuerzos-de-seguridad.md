# ADR 0125: Refuerzos de seguridad

Estado: aceptado
Fecha: 2026-12-29

## Contexto

Una auditoría de seguridad y datos no encontró accesos abiertos, pero sí cinco puntos para reforzar.

## Decisión

- **PIN de entrega:** los intentos se cuentan con el envío bloqueado. Mandar muchos a la vez no saltea el máximo de 5.
- **Comercios sin aprobar:** hasta 3 por persona. El cupo diario de lecturas con IA es por comercio.
- **Paneles:** no se pueden mostrar dentro de otra página.
- **Avisos del navegador:** solo se aceptan direcciones de Google, Mozilla, Apple y Microsoft.
- **Cuenta eliminada:** se borra lo que el cliente escribió en sus reclamos. Si hay uno abierto, cuando se cierra.

## Consecuencias

- Sin migración.
- Un navegador con otro servicio de avisos no puede activarlos hasta sumarlo a la lista.
- Una persona con varias cuentas puede pasar el límite de comercios: no hay un tope global de gasto en IA.
