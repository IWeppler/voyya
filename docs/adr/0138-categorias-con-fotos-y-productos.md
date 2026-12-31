# 0138 — Las categorías del inicio muestran fotos, ofertas y productos

- **Estado:** Aceptada
- **Fecha:** 2026-12-31
- **Completa:** ADR 0130 (subcategorías) y 0137 (la app en la web).

## Contexto

Al elegir una categoría se veía una fila de botones, el título, otra fila de botones y la lista de comercios. Las dos
filas se confundían, y para llegar a un plato había que entrar a cada comercio.

## Decisión

- El orden es: título con cuántos comercios hay abiertos, subcategorías con foto, ofertas, productos y, al final, los
  comercios con sus filtros pegados al título de la lista.
- La foto de cada subcategoría es la de un producto que se vende hoy, de un comercio abierto si hay. Sin ninguna, va la
  ilustración o el emoji.
- Los productos se reparten entre comercios, primero los abiertos y con foto. «En oferta» aparece con tres o más; con
  menos, van primeros entre los productos. El precio rebajado se muestra solo si no depende del total del pedido.
- `product-index` suma `categoryId`. La app lo pide recién al buscar o al elegir una categoría.

## Consecuencias

- La API se publica antes que la app. Contra una API anterior se ven los emojis y solo los comercios.
- Las fotos dependen de lo que carga cada comercio: una mala foto se ve también en la subcategoría.
- Un producto sin tipo cargado no aparece en ninguna categoría.
