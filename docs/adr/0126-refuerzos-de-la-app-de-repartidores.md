# ADR 0126: Refuerzos de la app de repartidores

Estado: aceptado
Fecha: 2026-12-29

## Contexto

La auditoría previa al envío a las tiendas encontró cortes de ubicación sin aviso, pedidos sin entregar que desaparecían de la pantalla y varios olvidos que afectaban a los comercios.

## Decisión

- **Ubicación:** un 401 ya no corta el seguimiento; se prueba con el próximo punto. Al volver a la app, o si cambian los envíos, se arranca de nuevo. Sin sesión se detiene.
- **No se pudo entregar:** la app pide devolver el pedido y muestra la dirección y el teléfono del comercio hasta «Ya lo devolví» o por 24 horas. Se guarda solo en el teléfono.
- **Disponible:** se apaga al cerrar sesión y después de 12 horas sin abrir la app, si no hay un envío en curso.
- **Cerrar sesión:** con un envío en curso o cambios sin enviar, primero avisa. La cola sin enviar es de cada cuenta.
- **Límite:** hasta 3 envíos a la vez, también para los repartidores del comercio.
- **PIN:** repetir el mismo PIN equivocado no gasta otro intento.
- **Registro:** hay que marcar «Soy mayor de 18 años». No se guarda en la base: sin marcarlo no se envía.
- **Términos:** los repartidores tienen su propia página, `/terminos/repartidores`, y la aceptan al registrarse.
- **Perfil:** puede cambiar su celular y su vehículo.

## Consecuencias

- Migración 0094: `deliveries.last_wrong_pin`.
- Quien espera ofertas solo con los avisos tiene que abrir la app al menos una vez cada 12 horas.
- Los términos describen lo que hace la app. Falta que los revise un abogado, y tienen que estar publicados antes que la app.
