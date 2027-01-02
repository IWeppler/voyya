# Spec 001: Productos para mayores de 18

- **Estado:** en curso. Hechas: partes 1, 2 y 3
- **Fecha:** 2027-01-01
- **Amplía:** [ADR 0037](../adr/0037-reglas-del-checkout-zona-efectivo-mayores.md) (+18 en el pedido)
- **Plazo:** antes de enviar las apps a Google Play

## Objetivo

Que un menor no vea, no reciba promociones y no pueda comprar alcohol en Voyya, y que en la puerta se controle el DNI.

La fecha de nacimiento la declara la persona y puede mentir. Por eso el control principal es el DNI al entregar; lo demás
evita que un menor llegue hasta ahí.

## Qué pasa hoy

- El comercio tilda «+18» a mano. Solo la importación y el catálogo lo marcan solos. El servidor no controla lo que llega
  desde el editor, y los combos no lo heredan.
- No se pide la edad. El alcohol se ve igual para todos: inicio, búsqueda, ofertas y banners.
- Al pedir hay una casilla. El repartidor ve «pedí el DNI», pero no queda registrado.

## Reglas

### 1. Qué es +18 (hecho)

- Un producto es +18 si lo marca el comercio **o** si el servidor detecta alcohol en su nombre, su tipo (Cervezas, Vinos o
  Bebidas espirituosas) o un producto del combo, salvo que diga «sin alcohol».
- Se calcula **al leer** el producto: vale para lo ya cargado, sin migración ni repaso, y un combo cambia con lo que trae.
- El comercio puede marcar +18, pero no destildar lo detectado.
- Si el alcohol está en una variante u opción, solo es +18 el pedido que la elige: una hamburguesa con agua la compra cualquiera.
- Si la detección se equivoca se corrige la regla en el código. La corrección desde el admin queda para cuando haga falta.

### 2. Edad del cliente

- Se pide la **fecha de nacimiento** la primera vez que alguien quiere ver o comprar algo +18. Nunca al registrarse.
- **Con cuenta:** se guarda en el perfil. Una vez cargada no se cambia desde la app: se corrige por soporte.
- **Sin cuenta:** queda en el dispositivo y sirve solo para mirar: para pedir hace falta una cuenta. Al ingresar pasa a la
  cuenta, salvo que esta ya tenga una: vale la de la cuenta.
- El servidor controla el pedido con la fecha de la cuenta, no con lo que mande la app.
- Soporte la borra desde el admin, en los datos del cliente, para que la persona la cargue de nuevo.
- La edad se calcula con el día de Argentina. Se es mayor desde el día del cumpleaños número 18.

| Estado | Qué ve |
|---|---|
| Sin declarar | Nada +18. En el menú del comercio: «Tiene productos para mayores de 18» y el botón «Indicar mi edad». |
| Menor | Nada +18, sin botón para insistir. |
| Mayor | Todo, con la etiqueta «+18» en cada lugar. |

### 3. Visibilidad

El servidor **excluye lo +18 por defecto**. La app lo pide con un parámetro solo si la persona es mayor. Así, una app vieja,
la web pública o un error muestran de menos y no de más. El parámetro forma parte de la dirección, así que la memoria
compartida no mezcla las dos respuestas.

Se aplica a: menú del comercio, platos, índice de búsqueda, populares, ofertas, banners, momentos, potenciados, fotos que
representan a un comercio, subcategorías, favoritos y repetir un pedido. También a los links directos a un producto, sus
imágenes para compartir y la carta pública de `comercios.voyya.ar`.

Las categorías «Bebidas» y los comercios siguen visibles para todos.

### 4. Promociones

- Una oferta o un banner que incluya algo +18 queda marcado +18 solo, y se muestra únicamente a mayores.
- Los productos de un comercio potenciado nunca son alcohol.
- **Pendiente:** un banner cuya foto muestra alcohol sin que lo diga el título ni el producto no se detecta. Por ahora lo
  tiene que ver el admin al aprobarlo.
- Todo banner de alcohol muestra la leyenda. Como el texto lo arma la app, la leyenda la agrega la app y no depende de la foto.
- No se mandan avisos push con alcohol.
- Una oferta para todo el local se ve igual, sin mostrar productos +18.

### 5. Pedido

- El servidor rechaza un pedido con algo +18 si falta la fecha o si es menor, aunque la app no lo controle. Vale también para
  el precio previo del carrito.
- La casilla «Confirmo que soy mayor de 18» sigue en cada pedido.
- Si recibe otra persona, se avisa que **quien reciba** tiene que ser mayor y mostrar el DNI.
- Queda guardado en el pedido qué productos eran +18 en ese momento.

### 6. Entrega (hecho)

- Para terminar una entrega con +18, el repartidor elige:
  - **«Vi el DNI y es mayor de 18»**, o
  - **«No pude entregar lo +18»**, con motivo: es menor, no mostró el DNI, no había un mayor.
- El servidor no deja terminar la entrega sin esa respuesta. Al repartidor se lo exige recién con
  `COURIER_AGE_CHECK_REQUIRED=true` (ver «Orden para publicar»).
- En retiro en el local, y cuando el comercio lleva el pedido, lo confirma el comercio en su panel.
- Se guarda quién lo confirmó, cuándo y el resultado. **Nunca** el número ni una foto del DNI.
- Si no se entregó: se deja el resto, lo +18 vuelve al comercio, y se avisa al comercio, al cliente y al admin. En esta
  versión el comercio devuelve ese importe con las herramientas que ya tiene.
- En efectivo, el repartidor cobra de menos: se descuenta lo +18 con su parte de los descuentos, y su cuenta con el comercio
  queda con lo que cobró de verdad.
- Si todo el pedido es +18, no se entrega nada: con envío queda «No se pudo entregar» y en el retiro se cancela.

### 7. Legales y tiendas (hecho)

- Política de privacidad: la fecha de nacimiento, para qué se usa y que se borra con la cuenta.
- Términos: la edad de quien recibe y qué pasa si no muestra el DNI.
- «Seguridad de los datos» de Google Play y su equivalente de Apple: declarar el dato nuevo.

## Fuera de esta versión

- Validar la identidad con una foto del DNI o con un servicio externo.
- Devolución automática de lo no entregado.
- Bajar la comisión y el total del pedido por lo +18 que no se entregó: hoy se calculan sobre el pedido completo.

## Para consultar antes de publicar (Ignacio)

No está verificado. Conviene preguntar en la municipalidad de Tostado o a un abogado:

- [ ] Si hay horarios para vender alcohol, y si valen para el envío.
- [ ] Si el comercio necesita una habilitación especial para vender alcohol a domicilio.
- [ ] La leyenda exacta para la publicidad y si alcanza con la actual.
- [ ] Qué responsabilidad tienen Voyya, el comercio y el repartidor.

Si hay horarios, se suma una regla: fuera de hora, lo +18 no se puede pedir.

## Plan de trabajo

Lo hace una sola sesión, por partes chicas, sin agentes en paralelo. Cada parte queda probada y se puede cortar ahí.

1. **Marcado y control del pedido.** Hecho.
2. **Visibilidad y promociones:** ocultar por defecto en el servidor. Hecho.
3. **Edad del cliente:** pedir la fecha, guardarla y rechazar menores. Hecho.
4. **Entrega:** confirmar el DNI, en la app del repartidor y en el panel. Hecho.
5. **Textos legales y de las tiendas.** Hecho.

Las partes 2 y 3 se publican juntas: sin la 3, nadie podría ver el alcohol. Y con ellas la política de privacidad (parte 5),
porque se empieza a guardar la fecha de nacimiento.

## Cómo se sabe que está bien

- [x] «Fernet 750», un combo con fernet y una opción «Cerveza» piden la edad aunque el comercio lo destilde.
- [x] «Pollo al vino» y «Cerveza sin alcohol» no se marcan.
- [x] Sin declarar la edad, ningún listado público devuelve algo +18. «Lo más pedido» no tiene prueba propia: usa el mismo
  filtro que la búsqueda.
- [x] Alguien que cumple 18 mañana no puede comprar hoy; quien los cumple hoy, sí.
- [x] Un pedido armado a mano contra el servidor, sin fecha o de un menor, se rechaza.
- [x] Una oferta y un banner de cerveza no le aparecen a quien no declaró ser mayor.
- [x] No se puede terminar una entrega +18 sin responder por el DNI, ni con envío ni con retiro.
- [x] Borrar la cuenta borra la fecha de nacimiento.

## Orden para publicar

1. Servidor.
2. Webs y paneles.
3. Builds nuevos de las dos apps, y recién entonces Google Play.

El servidor no exige la respuesta del DNI hasta que esté publicada la app del repartidor que la pide: si no, las versiones
instaladas no podrían terminar una entrega. Cuando esté publicada y actualizada, se prende con
`COURIER_AGE_CHECK_REQUIRED=true` en Fly.
