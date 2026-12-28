# ADR 0120: Títulos con motivo, tiempo por defecto y recomendados por calificación

Estado: aceptado
Fecha: 2026-12-28

Completa los ADR [0104](0104-campanas-y-momentos-del-inicio.md), [0029](0029-tiempo-estimado-apertura-y-nuevos.md) y [0028](0028-inicio-de-la-app-del-cliente.md).

## Decisión

- **El título del inicio cambia solo cuando hay un motivo** (`OCCASIONS`): 25 de Mayo y 9 de Julio, San Valentín, los 29,
  lluvia, 34° o más y 12° o menos. Los días comunes queda el del momento. Una campaña activa siempre gana.
- El calor y la lluvia cambian la merienda; el frío, el almuerzo y la cena.
- **Un título no promete lo que no hay:** hacen falta 3 platos con foto y, si nombra uno (ñoquis, tortas fritas, helado),
  que esté a la venta.
- **Clima de MET Norway:** gratis, permite uso comercial y pide atribución e identificarse (`WEATHER_USER_AGENT`). Se
  consulta cada 30 minutos por ciudad, sin hacer esperar a nadie. Open-Meteo, gratis, no permite uso comercial.
- **La plantilla del clásico va sin título:** se escribe para cada partido.
- **Tiempo sin cargar:** 30 a 45 minutos con envío, 30 para retirar. Antes no se mostraba nada.
- **«Recomendados» empieza por los comercios mejor calificados.** Sin promedio público todavía (menos de 5), cuentan como un
  4: ni premio ni castigo. No es publicidad.

## Consecuencias

- Los títulos dependen de que los productos tengan tipo de comida o un nombre claro.
- Una ciudad nueva necesita sus coordenadas en `lib/weather.ts`.
- El tiempo por defecto se ve en la app con una versión nueva; la web, al publicarla.
