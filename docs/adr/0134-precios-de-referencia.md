# 0134 — Precios de referencia de Precios Claros

- **Estado:** Aceptada
- **Fecha:** 2026-12-30

## Contexto
Un kiosco carga mil productos de una vez (ADR 0133), pero sin precio no se venden y ponerlos uno por uno
lleva horas. El catálogo maestro no guarda precios, a propósito.

## Opciones consideradas
- Leer los precios de las webs de los supermercados: no hay permiso y se rompe seguido.
- El promedio de otros comercios de Voyya: les muestra a unos los precios de otros.
- Precios Claros (SEPA): base oficial y diaria, con código de barras, licencia CC BY 4.0.

## Decisión
- `npm run prices:update -w @pedilo/api` baja el archivo del día (~330 MB, 12 millones de filas) y
  reemplaza la tabla `reference_prices`. Se corre en una computadora: la máquina de la API no tiene memoria
  para eso.
- Por producto: el precio más común de cada empresa y la mediana entre las que coinciden (±50 %). Sin dos
  empresas que coincidan no hay referencia, porque algunas informan precios viejos. Quedan unos 18.000. Se
  redondea a $10, y desde $1000 a $50.
- A los 45 días dejan de usarse.
- «Armar mi catálogo» pone primero los productos que tienen referencia y completa el precio, editable. Se
  cita la fuente y la fecha, como pide la licencia. El buscador también completa el precio.
- `POST /v1/merchants/:id/menu/reference-prices` se lo pone a los ya cargados sin precio.
- Las fotos las baja un worker (`catalog_photo_queue`), solo de productos a la venta: cientos de fotos no
  pueden depender de una página abierta. La que suba el comercio siempre gana.
- «Armar mi catálogo» pasa a ser una página, no un modal: una grilla por sección donde se toca (o se
  arrastra con el mouse) para poner y sacar, con filtro por marca. En un kiosco arranca elegido lo que tiene
  precio de referencia; el resto suele estar discontinuado y va aparte, sin elegir.

## Consecuencias
- Un kiosco puede salir a vender el mismo día. Es precio de supermercado: suele quedar por debajo del de un
  kiosco, así que el comercio tiene que revisarlo.
- Hay que correr el comando una vez por semana, o automatizarlo.
