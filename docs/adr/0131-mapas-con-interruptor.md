# 0131 — Mapas de Google en Android con interruptor

- **Estado:** Aceptada
- **Fecha:** 2026-12-30
- **Completa:** ADR 0022, 0023 y 0057.

## Contexto

En Android los mapas son de Google y piden una clave con facturación activa. Google pide un prepago para habilitarla y
por ahora no se paga. Sin una clave que funcione, abrir un mapa puede cerrar la app o dejarlo gris.

## Decisión

- `EXPO_PUBLIC_MAPS_ENABLED=true` prende los mapas en Android. Sin la variable quedan **apagados**. En iPhone son de
  Apple, no piden clave y siguen prendidos.
- Con los mapas apagados, el punto de entrega se marca con «Usar mi ubicación actual». Como el cliente no ve dónde cayó,
  se rechaza una ubicación con más de 100 metros de error.
- El seguimiento muestra los pasos del pedido sin mapa y, con la ubicación del repartidor, un link a Google Maps.

## Consecuencias

- **Sin mapa no se puede marcar una casa estando en otro lado**, salvo que la dirección se elija de las sugerencias y
  traiga el punto exacto. Si el envío se cobra por zona, ese pedido no se puede confirmar hasta marcar el punto.
- Prender los mapas pide un build nuevo con `EXPO_PUBLIC_MAPS_ENABLED=true` y `GOOGLE_MAPS_ANDROID_API_KEY` en EAS.
