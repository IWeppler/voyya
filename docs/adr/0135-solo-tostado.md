# ADR 0135 — La primera versión es solo para Tostado

- **Estado:** Aceptada
- **Fecha:** 2026-12-31

## Contexto

Voyya abre en Tostado, Santa Fe. Elegir ciudad era un paso de más para el cliente, y nombrar otras localidades confundía.

## Decisión

- La app de clientes usa Tostado fijo (`src/lib/city.ts`): no hay pantalla ni opción para elegir ciudad.
- Los formularios de la web no preguntan la localidad.
- En los paneles, la ciudad se elige solo si hay más de una activa.
- El contacto público es siempre soporte@voyya.ar.
- La base y la API siguen guardando la ciudad de cada sucursal. Las pruebas usan otra para comprobar que no se mezclan.

## Consecuencias

Para abrir en otra localidad hay que activarla en el admin y volver a sumar la elección de ciudad en la app y en la web.
