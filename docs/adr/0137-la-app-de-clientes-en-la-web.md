# ADR 0137 · La app de clientes en el navegador

- Estado: aceptada
- Fecha: 2026-12-31

## Contexto

La web pública (`apps/site`) muestra el catálogo y manda a pedir a la app (ADR 0108). Quien no quiere o no
puede instalarla se queda afuera. La app de clientes está hecha con Expo y se puede compilar para la web.

## Decisión

Publicar la misma app (`apps/customer-mobile`) como página, en su propio dominio. No se escribe otra: comparte
pantallas, carrito, cuenta y pedidos. Lo que cambia en el navegador:

- **Computadora (desde 1000 px).** No es el celular en una columna: `WebTopBar` reemplaza a la barra de abajo y al
  encabezado del inicio; inicio y comercio usan hasta 1400 px con grillas; producto y carrito van en dos columnas, con el
  resumen siempre a la vista; las hojas que suben desde abajo son ventanas en el centro. Los anchos están en
  `lib/screen-width.ts` y los aplica `ScreenColumn`. Entre 720 y 1000 px, las listas van de a dos.
- **Inicio.** En una computadora, el buscador está en el menú de arriba y sirve desde cualquier página
  (`lib/home-search.ts`); las categorías quedan fijas a la izquierda y los comercios abiertos, en un renglón arriba.
- **Comercio.** Portada, datos y secciones fijos a la izquierda; a la derecha, el buscador de la carta y los productos
  en tarjetas bajas (`ProductBox`), con un botón que muestra cuántos hay en el pedido.
- **Bajar la app.** `get-app.web.tsx` la ofrece por lo que la web no puede hacer: avisar con la página cerrada. Con
  `EXPO_PUBLIC_APP_PUBLISHED=true` en Android y `EXPO_PUBLIC_IOS_APP_URL` en iPhone, recién cuando está en la tienda. En
  el celular es una hoja que se cierra, una vez cada dos semanas y solo en el inicio: no se bloquea la web, porque quien
  llega por un link compartido se iría sin pedir.
- **Un QR para todos.** Lleva a `/descargar`, que abre la tienda de ese teléfono. En un iPhone, mientras no haya app,
  invita a pedir desde la web.
- **Pie.** `WebFooter`, una tarjeta dentro del contenido: altas de comercio y repartidor, tiendas, ayuda, legales y
  redes (`EXPO_PUBLIC_INSTAGRAM_URL`, `EXPO_PUBLIC_FACEBOOK_URL`, `EXPO_PUBLIC_TIKTOK_URL`; sin link no aparecen).
- **Barra de desplazamiento.** La dibuja `WebFrame` en el borde de la ventana: la del navegador salía en el medio.
- **Claro u oscuro.** La web no tiene `Appearance.setColorScheme`: la preferencia la aplica `useColorSchemeName`.
- **Filas con mouse.** Se arrastran y, en una computadora, llevan flechas (`WebFrame`).
- **Tarjeta.** El formulario de la API se muestra adentro de la app. Solo lo pueden incluir los orígenes de
  `CORS_ORIGINS` (`frame-ancestors`) y solo a ellos les manda la tarjeta tokenizada.
- **Cuenta de Mercado Pago.** El pago ocupa la pestaña, porque Mercado Pago no se deja mostrar adentro de otra
  página. Se abre con `web={origen}` y vuelve a `{origen}/order/{id}`, solo si el origen está permitido.
- **Confirmaciones.** `lib/alert`: `Alert` de React Native no muestra nada en la web.

## Límites

- Sin avisos push: el pedido se actualiza solo con la página abierta.
- Sin mapa del seguimiento. El punto de entrega sí se marca en uno, de OpenStreetMap con Leaflet, como en el panel
  (ADR 0081); se baja recién al usarlo *(desde el 01/01/2027)*. Si no carga, se usa la ubicación del navegador.

## Para publicarla

1. Proyecto de Vercel con raíz en `apps/customer-mobile` (`vercel.json` ya está) y las variables `EXPO_PUBLIC_*`.
2. Sumar su dominio a `CORS_ORIGINS` de la API y desplegarla antes.
3. Agregar `https://{dominio}/auth/callback` a las URLs de Supabase Auth. Sin esto, Google devuelve al
   «Site URL», que es otro sitio y no ve el carrito.
4. Probar un pago real chico con tarjeta y otro con la cuenta de Mercado Pago.
