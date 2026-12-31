# ADR 0137 · La app de clientes en el navegador

- Estado: aceptada, sin publicar
- Fecha: 2026-12-31

## Contexto

La web pública (`apps/site`) muestra el catálogo y manda a pedir a la app (ADR 0108). Quien no quiere o no
puede instalarla se queda afuera. La app de clientes está hecha con Expo y se puede compilar para la web.

## Decisión

Publicar la misma app (`apps/customer-mobile`) como página, en su propio dominio. No se escribe otra: comparte
pantallas, carrito, cuenta y pedidos. Lo que cambia en el navegador:

- **Ancho.** Una columna centrada de hasta 720 px (`WebFrame`); las filas horizontales se arrastran con el mouse.
- **Tarjeta.** El formulario de la API se muestra adentro de la app. Solo lo pueden incluir los orígenes de
  `CORS_ORIGINS` (`frame-ancestors`) y solo a ellos les manda la tarjeta tokenizada.
- **Cuenta de Mercado Pago.** El pago ocupa la pestaña, porque Mercado Pago no se deja mostrar adentro de otra
  página. Se abre con `web={origen}` y vuelve a `{origen}/order/{id}`, solo si el origen está permitido.
- **Confirmaciones.** `lib/alert`: `Alert` de React Native no muestra nada en la web.

## Límites

- Sin avisos push: el pedido se actualiza solo con la página abierta.
- Sin mapas: el punto de entrega se marca con la ubicación del navegador o queda la dirección escrita.

## Para publicarla

1. Proyecto de Vercel con raíz en `apps/customer-mobile` (`vercel.json` ya está) y las variables `EXPO_PUBLIC_*`.
2. Sumar su dominio a `CORS_ORIGINS` de la API y desplegarla antes.
3. Agregar `https://{dominio}/auth/callback` a las URLs de Supabase Auth, para ingresar con Google.
4. Probar un pago real chico con tarjeta y otro con la cuenta de Mercado Pago.
