# ADR 0123: Requisitos de las tiendas

Estado: aceptado
Fecha: 2026-12-29

Completa los ADR [0036](0036-eliminar-cuenta-del-cliente.md), [0078](0078-ubicacion-sin-permiso-permanente-y-privacidad.md) y [0112](0112-denunciar-y-bloquear-en-el-chat.md).

## Contexto

Antes de mandar las apps a Google Play y App Store se revisaron sus reglas. Faltaban términos de uso, nada impedía cargar
tabaco, el permiso de fotos no contaba todos los usos y borrar la cuenta no revocaba el acceso de Apple.

## Decisión

- **Términos de uso en `/terminos`** del panel de comercios, para clientes, comercios y repartidores. Se aceptan al ingresar
  (clientes y comercios) o al mandar el registro (repartidores), y quedan a mano en la cuenta.
- **Tabaco, vapeadores y nicotina no se venden.** Lo controla la API por nombre, variantes, opciones y sección: al crear, editar,
  duplicar, restaurar e importar. Lo que ya estuviera cargado se puede eliminar.
- **Al eliminar la cuenta se revoca el ingreso con Apple.** La app vuelve a pedir la confirmación de Apple y manda un código de un
  solo uso; la API lo canjea y lo revoca. No se guarda ningún token de Apple. Si Apple falla, la cuenta se elimina igual.
- **El permiso de fotos dice los dos usos:** reclamos y comprobantes de transferencia.

## Consecuencias

- El control de tabaco es por palabras: una marca que no está en la lista pasa. La lista está en `prohibited-products.ts`.
- Para revocar hacen falta `APPLE_TEAM_ID`, `APPLE_KEY_ID` y `APPLE_PRIVATE_KEY` en la API. Sin ellas, no se revoca.
- Los términos los tiene que revisar un abogado antes de abrir al público.
- `/terminos` tiene que estar publicada antes de repartir una versión de las apps que la enlace.
