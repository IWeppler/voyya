# Ficha de Google Play

Textos, imágenes y respuestas para cargar las dos apps en Play Console. Lo que ya estaba escrito no se repite: [Seguridad de los datos, servicio de ubicación y cuentas para los revisores](datos-para-las-tiendas.md).

Los textos dicen solo lo que la app hace al 2026-12-22. Si se saca una función, hay que sacarla también de acá.

## Voyya (clientes)

- **Paquete:** `ar.voyya.customer`
- **Tipo y precio:** App, gratis
- **Categoría:** Comida y bebida
- **Idioma principal:** Español (Latinoamérica)
- **Ícono:** [`play/icono-clientes.png`](play/icono-clientes.png)
- **Gráfico destacado:** [`play/destacado-clientes.png`](play/destacado-clientes.png)
- **Texto alternativo del gráfico:** Un repartidor le entrega una bolsa con verduras y pan a una vecina en la puerta de su casa.

**Nombre** (máx. 30)

```text
Voyya: pedidos en tu ciudad
```

**Descripción corta** (máx. 80)

```text
Pedí comida, kiosco y súper a los comercios de tu ciudad y seguí la entrega.
```

**Descripción completa** (máx. 4000)

```text
Voyya reúne a los comercios de tu ciudad en una sola app. Mirás el menú, armás el pedido y seguís la entrega hasta tu casa. Funciona en Tostado, Santa Fe.

PEDÍ A LOS COMERCIOS DE SIEMPRE
Restaurantes, heladerías, panaderías, kioscos, supermercados y emprendedores locales. Ves quién está abierto, cuánto sale el envío y cuál es el pedido mínimo antes de empezar.

ENVÍO O RETIRO
Recibilo en tu casa o pasá a buscarlo por el local.

PAGÁS COMO TE QUEDE CÓMODO
Efectivo, transferencia o Mercado Pago, según lo que acepte cada comercio. Ves el total antes de confirmar.

SEGUÍ TU PEDIDO
Te avisamos cuando el comercio lo acepta, cuando está listo para retirar o cuando sale para tu casa. Si lo lleva un repartidor de Voyya, podés ver por dónde viene.

HABLÁ SIN DAR TU TELÉFONO
Escribile al comercio o al repartidor desde el pedido. Podés denunciar o bloquear una conversación.

SI ALGO SALE MAL
Contalo desde el mismo pedido, con fotos si hace falta, y seguí la respuesta.

TAMBIÉN PODÉS
• Guardar tus comercios favoritos.
• Usar cupones y promociones.
• Repetir un pedido anterior.
• Calificar tu experiencia.

Podés mirar los comercios sin registrarte. Para pedir necesitás una cuenta, que se puede eliminar desde la app.

Algunos comercios venden productos para mayores de 18 años. Se ven solo si cargaste tu fecha de nacimiento y sos mayor. Quien recibe tiene que mostrar el DNI: si no, esos productos no se entregan.
```

## Voyya Repartidor

- **Paquete:** `ar.voyya.courier`
- **Tipo y precio:** App, gratis
- **Categoría:** Empresa
- **Idioma principal:** Español (Latinoamérica)
- **Ícono:** [`play/icono-repartidor.png`](play/icono-repartidor.png)
- **Gráfico destacado:** [`play/destacado-repartidor.png`](play/destacado-repartidor.png)
- **Texto alternativo del gráfico:** Un repartidor en bicicleta, con casco y mochila, por las calles de un pueblo.

**Nombre** (máx. 30)

```text
Voyya Repartidor
```

**Descripción corta** (máx. 80)

```text
Recibí envíos de los comercios de tu ciudad y llevá la cuenta de lo que ganás.
```

**Descripción completa** (máx. 4000)

```text
Voyya Repartidor es la app para quienes llevan los pedidos de Voyya. Funciona en Tostado, Santa Fe.

VOS DECIDÍS CUÁNDO
Activá «Disponible» cuando quieras recibir ofertas y desactivalo cuando termines.

SABÉS CUÁNTO COBRÁS ANTES DE ACEPTAR
Cada oferta muestra lo que cobrás por el envío y si hay que cobrarle al cliente en efectivo. Si no te sirve, la descartás.

TODO EL ENVÍO EN UNA PANTALLA
Dónde retirar, dónde entregar y cómo llegar. Marcás cada paso y el comercio y el cliente se enteran.

HABLÁ CON EL CLIENTE DESDE LA APP
Escribile por el chat del envío. Podés denunciar o bloquear una conversación.

TUS CUENTAS CLARAS
Mirá tus envíos y lo que cada comercio te debe, descontando el efectivo que cobraste.

SOBRE TU UBICACIÓN
Durante un envío, la app comparte tu ubicación con el comercio y el cliente para que sigan el pedido, también con la pantalla apagada. Mientras lo hace ves una notificación fija. Al terminar el envío deja de compartirla.

Para empezar, completá tus datos. El equipo de Voyya revisa cada cuenta antes de habilitarla.
```

## Capturas

Google pide entre 2 y 8 por app. Conviene subir 4 o más, verticales y de 1080 × 1920 como mínimo: con eso Google puede recomendar la app. El lado largo no puede superar 2,3 veces al corto. PNG sin transparencia o JPEG, hasta 8 MB cada una.

Las imágenes de `apps/site/images/landing` no sirven: miden 720 px de ancho y son recortes.

Antes de sacarlas: batería cargada, sin notificaciones, modo claro, y comercios con permiso para aparecer. No usar comercios inventados ni datos de clientes reales.

| Orden | Voyya | Voyya Repartidor |
| --- | --- | --- |
| 1 | Inicio con comercios abiertos | Oferta con lo que se cobra |
| 2 | Menú de un comercio | Envío en curso |
| 3 | Carrito con las formas de pago | Aviso de ubicación |
| 4 | Seguimiento del pedido | Chat con el cliente |
| 5 | Chat con el comercio | Ganancias |

## Contenido de la app

| Formulario | Voyya | Voyya Repartidor |
| --- | --- | --- |
| Política de privacidad | https://comercios.voyya.ar/privacidad | La misma |
| Acceso a la app | Parte requiere ingresar: cargar la cuenta | Todo requiere ingresar: cargar la cuenta |
| ¿Contiene anuncios? | **Sí**: los comercios pagan banners y lugares destacados | No |
| Público objetivo | Solo 18 años o más | Solo 18 años o más |
| App de noticias | No | No |
| App gubernamental | No | No |
| Funciones financieras | Ninguna: el pago es de una compra y lo procesa Mercado Pago | Ninguna |
| Salud | Ninguna | Ninguna |
| Id de publicidad | No lo usa (*) | No lo usa (*) |
| Servicio en primer plano | No corresponde | Ubicación: [texto y video](datos-para-las-tiendas.md#servicio-en-primer-plano-play-console) |

(*) Ninguna de las dos incluye un SDK de anuncios. Al subir el primer AAB, confirmar en Play Console que no aparezca el permiso `AD_ID`.

### Clasificación de contenido

Las preguntas cambian según lo que se va contestando. Los hechos para responder:

| Tema | Voyya | Voyya Repartidor |
| --- | --- | --- |
| Categoría del cuestionario | La general, ni juego ni red social | La misma |
| Violencia, sexo, lenguaje, apuestas | No | No |
| ¿Los usuarios interactúan? | Sí: chat del pedido, con denuncia y bloqueo | Sí: chat del envío, con denuncia y bloqueo |
| ¿Se comparte la ubicación con otros usuarios? | Sí: la dirección de entrega, con el comercio y el repartidor | Sí: durante un envío, con el comercio y el cliente |
| ¿Se venden productos digitales? | No: solo productos físicos | No |
| ¿Alcohol u otros productos con edad mínima? | Sí: algunos comercios los venden. Ocultos hasta cargar la fecha de nacimiento de un mayor; se controla el DNI al entregar | Puede transportarlos; la app pide confirmar que se vio el DNI |

## Falta de tu lado

- [ ] Email de contacto público. Google lo muestra en la ficha: conviene uno de Voyya, no el personal.
- [ ] Capturas de las dos apps.
- [ ] Video del servicio de ubicación del repartidor.
- [ ] Publicar la API con denunciar y bloquear ([ADR 0112](adr/0112-denunciar-y-bloquear-en-el-chat.md)) antes de enviar las apps: los textos lo mencionan.
