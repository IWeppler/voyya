# 0133 — Armar el catálogo inicial con propuestas

- **Estado:** Aceptada
- **Fecha:** 2026-12-30

## Contexto
Cargar el catálogo es lo que más frena a un comercio nuevo. La foto de la carta (ADR 0075) y la planilla
(ADR 0041) sirven si ya las tiene. El buscador del catálogo maestro (ADR 0042) aparecía igual para todos,
aunque son productos de supermercado: a un restaurante solo le sirven las bebidas.

## Opciones consideradas
- Plantillas fijas por rubro: gratis, pero hay que mantenerlas y no se adaptan a lo que cuenta el comercio.
- Que la IA proponga todo, también lo envasado: inventa productos, marcas y tamaños.
- IA para lo que se cocina y catálogo maestro para lo envasado.

## Decisión
- `GET /v1/merchants/:id/menu/starter` dice qué ofrecer según la categoría de comisión: a kioscos y
  súper, grupos del catálogo maestro; a comida y emprendedores, platos con IA y solo bebidas del catálogo.
- `POST …/starter/ideas` propone platos con OpenAI (`store: false`). Usa el mismo límite diario que la
  lectura de cartas (`menuReadsPerDay`), contado aparte. **Nunca propone precios.**
- `GET …/starter/catalog?group=` trae hasta 150 productos por grupo. El catálogo maestro no tiene
  categorías: cada grupo es una lista de búsquedas (`menu-starter/groups.ts`) y lo que vuelve se
  clasifica por el nombre (`packagedKind`, en `packages/domain`). Se guarda 6 horas en memoria.
- Nada de eso cambia el menú: el comercio revisa y se carga con `POST …/menu/import`, con
  `pauseWithoutPrice`. Lo que va sin precio se crea **pausado, con precio 0**: no se muestra en la app, no
  se puede reanudar, y sale a la venta al ponerle el precio (`needsPrice`).
- La importación guarda el tipo de producto y marca +18 las bebidas con alcohol (antes no lo hacía).
- El buscador del catálogo trae solo bebidas a comida y emprendedores, y completa tipo y +18. Un código
  de barras escaneado no se filtra.

## Consecuencias
- Un kiosco arranca con cientos de productos con foto y código; le queda poner los precios.
- La clasificación por nombre se equivoca a veces: por eso todo se revisa antes de cargar.
- Se usan muchas más fotos de las cadenas: sigue pendiente resolver sus derechos (ADR 0042). La foto se
  copia recién cuando el producto tiene precio.
- Sin `OPENAI_API_KEY` no se ofrecen platos; sin catálogo maestro no se ofrecen productos.
