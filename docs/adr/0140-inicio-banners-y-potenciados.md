# 0140 — Banners que compone la app, comercios potenciados y «Hoy pagás menos»

- **Estado:** Aceptada
- **Fecha:** 2027-01-01
- **Completa:** ADR 0048 y 0106 (banners), 0073 (destacados), 0103 (imagen de las ofertas) y 0107 (orden del inicio).
  Reemplaza lo que esas decisiones decían sobre la etiqueta «Publicidad» en la app.

## Contexto

Los banners dependían de que cada comercio supiera diseñar: con afiches bajados de internet el inicio se veía
desprolijo y los precios escritos en la imagen quedaban viejos. Los destacados tenían su propia sección, casi igual a las
demás. Las ofertas no decían cuánto se termina pagando y al tocarlas se abría el comercio, no el producto. Además, en un
pueblo que recién empieza no hay pedidos para armar un ranking.

## Decisión

- **Banners.** El comercio sube solo una foto limpia (6:5, mínimo 480 × 400). La app escribe al lado el nombre, el precio
  de hoy, el comercio y el botón: «Pedir» o «Ver tienda». La foto se funde en un negro carbón, donde va el
  texto; el botón es blanco, o coral si es una oferta. El texto lo arma la API (`adCopy`). Van debajo del buscador, antes de las categorías.
- **Lo pago se marca con una flecha que sube**, no con la palabra «Publicidad». Al tocarla explica: «Este comercio paga
  para tener más visibilidad».
- **Potenciados** (el destacado de siempre, mismo precio). Dos como mucho encabezan «Todos los comercios» y su rubro, en
  una tarjeta más grande con tres productos. Si hay más de dos, se turnan por hora. No pasan primeros al buscar ni al
  cambiar el orden. Se elimina la sección «Comercios destacados».
- **«Populares»** ordena comercios por clientes distintos en 14 días. Aparece cuando tres comercios tienen cinco clientes
  cada uno; hasta entonces va «Para conocer hoy», que rota por día entre los abiertos con foto.
- **«Hoy pagás menos»** muestra lo que se paga y lo que costaba. Aparece con tres ofertas o más. Si alcanza a un solo
  producto, el toque lo abre.
- **En el producto**, un talonario dice si la oferta ya está aplicada o qué falta. Se calcula con las reglas del pedido y
  con lo que ya hay en el carrito.
- **En un rubro** se ven las subcategorías, las ofertas y los comercios. Los productos sueltos aparecen recién al elegir
  una subcategoría (cambia la ADR 0138): en el rubro entero dejaban a los comercios muy abajo. «En oferta» aparece
  desde la primera, para animar a los demás a competir. El envío gratis no cuenta: no abarata el producto y metería todo
  el local a precio normal; se ve en la foto del comercio y en su filtro.
- **Mientras carga un rubro**, unas tarjetas grises guardan el lugar de las subcategorías y de «En oferta» (esta, solo si
  algún comercio del rubro tiene descuentos), para que los comercios no salten hacia abajo.
- **El envío gratis con mínimo** dice desde cuánto («Envío gratis desde $ 12.000»). En la foto chica de la lista va corto.
- **Un solo precio en toda la app:** tarjetas, menú, ficha, barra y carrito descuentan con la misma cuenta. Sin cuenta, la
  cotización de la API no está: el carrito aplica la oferta del comercio por su lado (`cart-discount.ts`).
- **El buscador de la web** no se esconde hasta quedar pegado arriba, y se va deslizándose.
- Los descuentos dicen «menos» y no «off».
- Salen del inicio «Descubrí» y, en la computadora, la tira «Abiertos ahora».

## Consecuencias

- Los cambios de la API solo suman datos y no necesitan migración. La API se publica antes que la app, y los paneles con
  ella. Las apps anteriores siguen andando.
- Los banners 2:1 ya aprobados se siguen viendo, recortados. Si tienen texto escrito, conviene pedir otra foto.
- Cada vista de un potenciado cuenta cuando su tarjeta llega a la pantalla. Antes, en los rubros contaba al cargar.
- Un potenciado sin tres productos con foto muestra su portada: rinde menos, y conviene avisarle.
- Los comercios con una foto de un plato como logo se ven repetidos en «Para conocer hoy». El panel pide el logo.
