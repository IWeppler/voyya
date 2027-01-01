# ADR 0139 · Los dominios de Voyya

- Estado: aceptada
- Fecha: 2026-12-31
- Reemplaza: la portada y el catálogo de la web pública (ADR 0108)

## Decisión

| Dirección | Qué abre |
|---|---|
| `voyya.ar` | App de clientes en el navegador (ADR 0137) |
| `comercios.voyya.ar` | Panel del comercio, su registro y los legales |
| `sumate.voyya.ar` | `apps/site`: encuesta y altas de comercios y repartidores |
| `admin.voyya.ar` | Superadmin |
| `api.voyya.ar` | API |

- `sumate.voyya.ar` no tiene portada: la raíz lleva a `/encuesta`, donde se elige la encuesta de clientes o la de comercios. Al terminar la de comercios se pasa al registro del negocio; `/comercios` redirige a esa encuesta
  *(hasta el 01/01/2027 redirigía a `voyya.ar`)*. Sus `/tostado/...` redirigen a `voyya.ar`. `voyya.ar/tostado/{comercio}` abre el comercio.
- La app usa `voyya://` y sigue aceptando `pedilo://`, que es a donde vuelve la página de pago.
- En Cloudflare, `api` va sin proxy: con proxy, los límites por IP (ADR 0114) verían la de Cloudflare.

## Consecuencias

- Los avisos y la vinculación de Mercado Pago siguen en `pedilo.fly.dev`, que está cargada en su panel. Para mudarlos
  hay que cambiar los dos lados a la vez.
- `pedilo.fly.dev` y las direcciones de `vercel.app` siguen funcionando: las usan las versiones instaladas.
- «Abrir la web» (ADR 0136) ya no cambia lo que ve el cliente: `voyya.ar` está siempre abierta.
- Para que un link abra la app instalada, `voyya.ar/.well-known/assetlinks.json` tiene que publicar la huella de Play.
