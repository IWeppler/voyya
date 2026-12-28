# ADR 0121: Alta guiada del comercio, una cosa por pantalla

Estado: aceptado
Fecha: 2026-12-28

Completa los ADR [0101](0101-poner-el-comercio-en-marcha.md) y [0108](0108-web-publica-como-la-app.md).

## Contexto

El alta era un formulario largo y después una lista que mandaba a pantallas sueltas del panel. Las fotos no figuraban, y
Mercado Pago recién aparecía con el comercio aprobado.

## Decisión

- **Ocho pasos con el mismo formato:** negocio, logo y portada, dirección, entregas, horario, productos, cobros, y revisar y
  enviar. Fuera del panel, sin menú, con un solo botón para avanzar.
- **Cada paso se guarda al avanzar.** Lo hecho sale de los datos del comercio, no de por dónde pasó: se retoma desde otro
  dispositivo, en el paso que sigue al último hecho.
- **Fotos y Mercado Pago se pueden saltear.** No frenan la revisión; el último paso muestra lo que quedó sin hacer. Si la
  plataforma exige Mercado Pago (ADR 0071), se avisa que sin conectarlo el comercio no aparece en la app.
- **Con envío se carga la primera zona ahí mismo.** La API la necesita y antes se descubría en otra pantalla.
- **El envío a domicilio va siempre; el retiro es opcional.** La primera zona es «Toda la ciudad». Es una regla del alta: la API
  y «Local y entregas» siguen permitiendo solo retiro.
- **El mapa sigue a la ciudad y la dirección** mientras nadie haya puesto el pin. Si el buscador no responde, no se muestra
  ningún mapa: antes se abría el centro del país.
- **Un producto es foto, nombre, precio y tipo.** El tipo es obligatorio: sin él no sale en los filtros de la app (ADR 0027).
  Los que llegan de la carta o la planilla se listan con «Elegir tipo», sin frenar el alta. Secciones, variantes y extras
  quedan para el catálogo.
- **CUIT o DNI.** Quien no tiene CUIT se registra con su DNI (7 u 8 dígitos). Va en el mismo campo `tax_id`: el largo dice
  cuál es. El equipo ve cuál usó al revisar.
- **El resto ya lo permitía la API en borrador.** Mercado Pago vuelve siempre a Perfil, que durante el alta reenvía
  al paso de cobros.
- **La encuesta termina en el registro.** Al comercio que se suma al lanzamiento, o que primero quiere verla funcionando, se le
  ofrece registrarse. Se le pide el mismo celular porque así el admin une el comercio con sus respuestas.
- **Los avisos.** Al enviarse a revisión, push al admin. Al resolverse, email al dueño y push a los navegadores del comercio que
  tengan los avisos activados; el email de un rechazo lleva el motivo y el link para corregir. El admin ve además el mensaje de
  WhatsApp ya escrito y lo manda a mano: automatizarlo suma un costo y la aprobación de Meta.

## Consecuencias

- Los emails quedan omitidos hasta tener un dominio verificado en Resend (ADR 0032). Hasta entonces, el WhatsApp es el aviso
  que llega seguro.
- Migración `0092`: suma nueve tipos de producto (vegetariano, sin TACC, pollo y otros).
- Migración `0091`: `tax_id` acepta también 7 u 8 dígitos. Va antes que el panel; con la API anterior, un DNI se rechaza.
- Quien entra con un comercio en borrador va directo al alta; «Seguir después» lleva al panel.
- La guía del ADR 0101 sigue después de la aprobación, para los avisos y quién reparte; catálogo y Mercado Pago ya aparecen
  hechos si se completaron en el alta.
- Los pasos obligatorios de `setupSteps` tienen que coincidir con `onboardingProblems` (`@pedilo/domain`).
