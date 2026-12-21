# ADR 0108: Web pública como la app

Estado: aceptado
Fecha: 2026-12-21

## Contexto

La SPEC (línea 22 y etapa 2) ya prevé una web pública responsive «para descubrir sin instalar (SEO, enlaces
compartibles, CTA a Google Play)». Hoy `apps/site` (ADR 0085) es una página de interés con formularios y encuestas. La
app sale primero solo en Android: quien tiene iPhone no puede pedir. Todo lo que muestra el inicio de la app ya sale de
endpoints públicos de la API, sin iniciar sesión.

## Decisión

- **La web pública es la app en el navegador**, en `voyya.com.ar` (dominio todavía no comprado). Mismos bloques y mismo
  orden que el inicio de la app, más una página por comercio y una por rubro.
- **Paso A (ahora): se mira en la web y se pide en la app.** «Pedir» abre la app o Google Play. **Paso B (después):
  también se pide en la web**, con carrito, pago y seguimiento. Se decide con los datos de «¿Qué celular tenés?» de la
  encuesta (ADR 0089).
- **Antes de abrir**, el inicio muestra «Abrimos pronto», el aviso, el número de vecinos (desde 20, ADR 0107) y
  **«Comercios que se suman»**: solo comercios aprobados. **Para aprobar un comercio tiene que tener el catálogo
  cargado**: hoy no se exige y hay que agregarlo.
- **Cuando abre**, el inicio pasa solo al catálogo, sin publicar nada ese día.
- **Publicidad:** los lugares pagos (campaña del momento, destacados, banners, ofertas) aparecen igual que en la app,
  con «Publicidad», y se miden con los mismos endpoints de eventos, marcados como web.

## Consecuencias

- El plan paso a paso está en `docs/plans/0108-web-publica.md`, y el boceto visual en
  https://claude.ai/artifact/MG4edb5MAEDKRnnvAHTZPh.
- Hay que comprar `voyya.com.ar`, configurarlo en Vercel y sumarlo a `CORS_ORIGINS` de la API.
- La página de cada comercio le sirve al comercio como link para Instagram o WhatsApp, y a Google para búsquedas como
  «pizzería Tostado».
