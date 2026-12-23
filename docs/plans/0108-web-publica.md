# Plan: web pública como la app (ADR 0108)

Este documento es para seguir el trabajo sin la conversación que lo originó. Leé primero el ADR 0108, el ADR 0085
(web pública y formularios), el ADR 0089 y el 0107 (encuestas), y mirá el boceto:
https://claude.ai/artifact/MG4edb5MAEDKRnnvAHTZPh (tres pantallas: inicio antes de abrir, inicio abierto, página de un
comercio; los nombres, precios y números del boceto son de ejemplo).

## Decisiones ya tomadas (no volver a discutirlas)

| Tema | Decisión |
|---|---|
| Qué es | La app de clientes en el navegador: mismos bloques y mismo orden que el inicio de la app |
| Pedir | **Paso A (este plan):** se mira en la web y se pide en la app. **Paso B (otro plan):** también se pide en la web |
| Dominio | `voyya.com.ar`. Todavía no está comprado: todo sale de `NEXT_PUBLIC_SITE_URL` |
| Ciudad | Solo Tostado (`citySlug = "tostado"`), abre toda a la vez |
| Antes de abrir | «Abrimos pronto», aviso, número de vecinos desde 20, «Comercios que se suman», links a encuestas |
| Comercios que se suman | **Solo aprobados.** Para aprobar un comercio tiene que tener el catálogo cargado (hoy no se exige: paso 1) |
| Comercios (lugares con descuento) | «Los primeros 5 comercios tienen grandes descuentos en Voyya por un mes. Quedan N lugares» (ADR 0115) |
| Publicidad | Los lugares pagos se ven igual que en la app, con «Publicidad», y se miden marcados como web |
| Idioma | Español rioplatense. Textos cortos, sin tecnicismos, como el resto de `apps/site` |

## Lo que ya existe

- **`apps/site`** (Next.js 16, puerto 3002). Antes de escribir código leé la guía de Next en
  `node_modules/next/dist/docs/`: esta versión cambia APIs (lo avisa `apps/site/AGENTS.md`).
  - Inicio actual: `app/(web)/page.tsx` (hero, «Así va a ser un pedido», formulario, comercios y repartidores).
  - Encuestas: `app/encuesta/*`, `components/survey-form.tsx`, `components/share-survey.tsx`.
  - Vista previa de links: `lib/og.tsx` (`surveyImage`, con tipografías e ilustraciones de `assets/og/`) y
    `lib/survey-metadata.ts`. Reusalos para comercios.
  - Estilos: `app/globals.css` (variables `--petrol #003c3b`, `--petrol-soft`, `--mist`, `--hair`, `--line`).
    Tipografías: Bricolage Grotesque (títulos) y Hanken Grotesk (texto).
- **App de clientes** `apps/customer-mobile/src`: es la referencia de qué mostrar y en qué orden.
  - Inicio: `app/(tabs)/index.tsx`. Bloques: `components/moment-section.tsx` (campaña del momento),
    `merchant-shelf.tsx` (destacados, con «Publicidad»), `banner-carousel.tsx`, `discover.tsx` (rubros y platos),
    `offer-row.tsx` (ofertas), `merchant-list-row.tsx` (lista: foto cuadrada de 88 px, nombre, calificación, demora,
    envío, abierto o cuándo abre).
  - Comercio: `app/merchant/[slug].tsx`. Producto: `app/product/[slug]/[productId].tsx`.
  - Paleta: `lib/theme.ts` (tinta `#151515`, coral `#CC3914` solo para ofertas, aqua `#2AD4B4` solo en sellos, sin
    sombras). Tokens compartidos: `packages/ui/src/tokens.css`.
  - Datos: `lib/api.ts` (por ejemplo `useCityMerchants`).
- **App Android:** paquete `ar.voyya.customer`, esquema de links `pedilo://`. Google Play:
  `https://play.google.com/store/apps/details?id=ar.voyya.customer`.

### Endpoints públicos (sin sesión) que ya devuelven todo

| Endpoint | Para qué |
|---|---|
| `GET /v1/public/cities/tostado/merchants` (`categoryId`, `collection`, `productCategoryId`) | Lista de comercios: `slug, displayName, openNow, opensNext, minDeliveryFeeMinor, freeDelivery, prepMinutes, delayMinutes, logoUrl, coverUrl, rating, featuredRank, offer, isNew…` |
| `GET /v1/public/cities/tostado/moment` | Campaña del momento |
| `GET /v1/public/cities/tostado/banners` | Banners pagos |
| `GET /v1/public/cities/tostado/offers` | Ofertas de hoy |
| `GET /v1/public/cities/tostado/dishes?limit=` | Platos para «Ideas para buscar» |
| `GET /v1/categories?kind=…&featured=…` | Rubros |
| `GET /v1/public/merchants/{slug}` | Comercio completo: sucursales, horarios, zonas y costo de envío, secciones del menú, productos, ofertas |
| `POST /v1/public/{offers|featured|banners|campaigns}/{id}/events` | Vistas y toques de la publicidad (`kind`; destacados también `surface`) |
| `GET /v1/public/survey-spots` | Lugares con descuento que quedan (ADR 0115) |

Los tipos están en `packages/api-client/src/schema.ts`. Si cambiás la API: `npm run openapi` en `services/api` y
`npm run generate` en `packages/api-client`.

## Pasos

Cada paso termina con tests, typecheck y lint de lo que tocó. No hagas commit ni push sin que Ignacio lo pida.

### 1. Aprobar solo comercios con catálogo

Hoy `onboardingProblems` (`packages/domain/src/merchants.ts:70`) solo pide horarios y una forma de entrega: un comercio
sin productos se puede enviar a revisión y aprobar.

- Sumar `OnboardingIssue.NO_PRODUCTS` («No tiene productos disponibles cargados»). Que cuente productos activos y
  disponibles. Pasarle ese conteo desde `loadDetail` en `services/api/src/modules/merchants/service.ts`.
- `submitMerchant` ya rechaza con `ONBOARDING_INCOMPLETE`. Agregar la misma validación en `review()` al aprobar, por si
  un comercio borra sus productos estando en revisión (responder `409` con `reason: "ONBOARDING_INCOMPLETE"`).
- Mostrar el problema nuevo en el panel del comercio (`apps/merchant-web`, donde lista los problemas del onboarding) y
  en la revisión del admin (`apps/admin-web/app/(panel)/merchants/[id]`), con un link para cargar el menú.
- Tests: dominio (`merchants.test.ts`) y API (envío a revisión y aprobación sin productos).

### 2. Estructura de rutas en `apps/site`

| Ruta | Qué es |
|---|---|
| `/` | Inicio. Antes de abrir: boceto 1. Abierto: boceto 2 |
| `/tostado/[comercio]` | Página del comercio (boceto 3). `[comercio]` es el `slug` |
| `/tostado/rubro/[rubro]` | Comercios de un rubro (slug de `/v1/categories`) |
| `/comercios`, `/repartidores`, `/encuesta/*`, `/informe` | Quedan como están |

- **Antes de abrir o abierto:** una variable `NEXT_PUBLIC_OPEN_FROM` (fecha y hora ISO, hora de Argentina). Antes de esa
  fecha, el inicio muestra el boceto 1; desde esa fecha, el boceto 2. Sin la variable, se queda en «antes de abrir».
  Con revalidación cada 60 segundos, el cambio se ve solo.
- **Datos:** pedirlos desde el servidor (componentes de servidor) con revalidación corta (60 s para listas y comercio).
  «Abierto ahora» cambia con la hora: recalcularlo en el navegador con los horarios (`branches[].hours`, `timezone`) o
  revalidar seguido. No mostrar un «Abierto» viejo.
- Si la API no responde, mostrar la página igual con un aviso corto, nunca un error en blanco.

### 3. Inicio antes de abrir (boceto 1)

De arriba hacia abajo:
1. Encabezado: logo, «Comercios» (ancla), «Repartir», botón «Avisame».
2. Hero: sello «Abrimos pronto en Tostado», título «Tostado, en tu puerta», bajada, formulario de aviso (celular o email,
   usa `POST /v1/public/interest` como el formulario actual) y «N vecinos ya se anotaron» **solo desde 20**.
   - Para el número hace falta un endpoint público nuevo (por ejemplo `GET /v1/public/survey-count` → `{ customers }`),
     contando igual que `customersSoFar` en `services/api/src/modules/interest/surveys.ts`. No exponer más que el total.
3. «Comercios que se suman»: los de `GET /v1/public/cities/tostado/merchants`. Tarjeta con logo o ilustración del
   rubro, nombre y rubro. Si hay menos de 3, no mostrar la sección.
   - Ojo: esa lista usa `merchantListedCondition` (`services/api/src/modules/merchants/service.ts:1147`): aprobados,
     sin pausa por mora y, si «exigir Mercado Pago» está activo, con Mercado Pago conectado o eximidos. Un aprobado sin
     Mercado Pago no aparecería. Antes de abrir, decidir con Ignacio si se usa esa lista o una nueva que traiga todos
     los aprobados.
4. «Así va a ser un pedido» (4 pasos, ya existe en el inicio actual).
5. Dos tarjetas: comercios («Los primeros 10 comercios no pagan la cuota por 3 meses» + «Quedan N lugares» de
   `/v1/public/survey-spots`, oculto en 0, botón a `/encuesta/comercios`) y repartidores. Link a `/encuesta/clientes`.
6. Pie: privacidad, términos, contacto.

### 4. Inicio abierto (boceto 2)

Mismo orden que la app (`app/(tabs)/index.tsx`):
1. Encabezado: logo, «Tostado», buscador, «Bajar la app».
2. Campaña del momento (`moment`).
3. Comercios destacados (`featuredRank` en la lista, con «Publicidad»).
4. Banners (`banners`, con «Publicidad»).
5. «¿Qué tenés ganas de pedir?»: rubros con las ilustraciones (`apps/site/images`; las de la app están en
   `components/rubro-art.tsx`).
6. Ofertas de hoy (`offers`).
7. Todos los comercios, con filtros «Abiertos ahora», «Envío gratis», «Con ofertas». Los cerrados van más claros y dicen
   cuándo abren (`opensNext`).
8. Franja «Pedí desde la app» con el botón a Google Play.

Buscador: en el paso A puede filtrar en el navegador con `GET /v1/public/cities/tostado/product-index`, el mismo índice
que usa la app.

### 5. Página de un comercio (boceto 3)

- Portada, logo, nombre, rubro y dirección. Botones «Pedir en la app» y «Compartir» (reusar la lógica de
  `components/share-survey.tsx`).
- Datos rápidos: abierto o cuándo abre, demora, envío (`zones[].feeMinor`, mínimo y desde cuánto es gratis), calificación.
- Ofertas del comercio.
- Menú: secciones a la izquierda (arriba en celular), productos con nombre, descripción, precio (`fromPriceMinor` si
  tiene variantes) y foto. Los no disponibles se ven pero marcados.
- Horarios y franja «Para pedir, bajá la app».
- 404 si el comercio no existe o no está aprobado.

### 6. Pedir en la app (paso A)

- «Pedir en la app» y «Bajar la app» llevan a Google Play. En Android, si la app está instalada, conviene abrir el
  comercio directo: configurar Android App Links para `https://voyya.com.ar/tostado/*` en `apps/customer-mobile`
  (`app.json`, `intentFilters` con `autoVerify`) y publicar `/.well-known/assetlinks.json` en `apps/site`. Sin eso,
  el botón va a Google Play.
- En iPhone el botón dice «Muy pronto en iPhone» y ofrece el aviso (no hay app de iOS en el paso A).

### 7. Publicidad medida como web

- Los endpoints de eventos no distinguen app de web. Sumar un campo opcional `channel: "APP" | "WEB"` (por defecto
  `APP`) a los cuatro `POST …/events`, guardarlo, y mostrar la división en el informe al anunciante del admin.
- Registrar la vista cuando el bloque entra en pantalla (`IntersectionObserver`, una vez por visita) y el toque al
  hacer clic, igual que la app. El origen `https://voyya.com.ar` tiene que estar en `CORS_ORIGINS` de la API.

### 8. SEO y vista previa de links

- `generateMetadata` por comercio: título «{Comercio} en Tostado: menú y precios | Voyya», descripción con el rubro y el
  envío, `openGraph` y `twitter` como en `lib/survey-metadata.ts`.
- `opengraph-image.tsx` por comercio con su portada o logo (extender `lib/og.tsx`; `next/og` no lee `.webp`: convertir
  las imágenes a PNG o pedir PNG).
- `app/sitemap.ts` (inicio, comercios aprobados, rubros) y `app/robots.ts` (sin `/informe`).
- Datos estructurados JSON-LD `Restaurant` o `LocalBusiness` en cada comercio (nombre, dirección, horarios, menú).

### 9. Verificación antes de dar por terminado

- Tests de lo nuevo en la API y el dominio (`npx vitest run` en `services/api` y `packages/domain`). Los tests de la API
  usan una base en memoria: no tocan ninguna base real.
- `npm run typecheck` y lint en `apps/site`.
- Levantar el sitio (`npx next dev --port 3012` en `apps/site`; el 3002 puede estar ocupado por otra app) y revisar las
  tres pantallas a 1440 px y a 390 px de ancho, la vista previa de un link de comercio, y que «Abierto» sea correcto.
- Orden para publicar: API (endpoint del conteo, `channel` en eventos, `CORS_ORIGINS`) y después la web.

## Fuera de este plan

- **Paso B: pedir desde la web** (carrito, `POST /v1/public/orders/quote`, `POST /v1/public/orders`, pago con Mercado
  Pago, seguimiento con `GET /v1/public/orders/{orderId}`). Se decide con los datos de «¿Qué celular tenés?».
- Comprar el dominio y configurarlo en Vercel.
- Que el descuento del primer mes se aplique solo en la facturación (hoy solo hay una etiqueta en el admin, ADR 0115).
