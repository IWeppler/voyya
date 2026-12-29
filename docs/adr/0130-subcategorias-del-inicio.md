# 0130 — Subcategorías dentro de cada categoría del inicio

- **Estado:** Aceptada
- **Fecha:** 2026-12-29
- **Completa:** ADR 0073 (los tipos de comida habían salido del inicio).

## Contexto

El inicio filtra por tipo de local: Comida, Postres, Panadería, Kiosco, Bebidas y Súper. El catálogo ya tenía un segundo
nivel (Pizzas, Empanadas, Sushi…) que el comercio elige al cargar cada producto, pero la app no lo mostraba.

## Decisión

- Al elegir una categoría aparece debajo una fila con sus subcategorías. Tocar una filtra la lista; tocarla de nuevo la suelta.
- Son los tipos de producto del grupo que corresponde: Comida → Comidas, Panadería → Dulce y café, y así. Se administran
  donde ya estaban, en Categorías del admin. «Postres» usa los mismos tipos que su colección en la API.
- Solo aparecen las que hoy vende alguien de esa lista, y la fila se muestra con dos o más.
- La lista de comercios de la ciudad suma `productCategoryIds` (productos activos y disponibles). La app filtra con eso,
  sin otra consulta por cada toque.

## Consecuencias

- La API se publica antes que la app. Contra una API anterior, la fila no aparece y el resto funciona igual.
- Un producto sin tipo cargado no suma a ninguna subcategoría.
- Un tipo de local nuevo necesita su grupo en `apps/customer-mobile/src/lib/subcategories.ts`.
