# ADR 0111: Ingreso con contraseña en la app del repartidor

Estado: aceptado
Fecha: 2026-12-22

## Contexto

A la app del repartidor solo se entraba con un código por email (ADR 0015). Los revisores de Google Play y App Store no
pueden leer ese email, así que no podían probar la app.

## Decisión

- El ingreso suma «Tengo contraseña», como la app de clientes. Usa la contraseña de Supabase Auth.
- No crea cuentas ni permite elegir una contraseña: solo entra quien ya tiene una. El código sigue siendo lo principal.
- No hay código fijo ni excepción en la API: la cuenta del revisor es una cuenta común, aprobada desde el admin.

## Consecuencias

- Las cuentas de los revisores se crean a mano en Supabase. Los pasos están en
  [datos-para-las-tiendas.md](../datos-para-las-tiendas.md).
- Quien tenga contraseña de la app de clientes también puede usarla acá: es la misma cuenta.
