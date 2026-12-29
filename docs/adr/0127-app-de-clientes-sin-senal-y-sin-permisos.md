# ADR 0127: App de clientes sin señal y sin permisos

Estado: aceptado
Fecha: 2026-12-29

## Contexto

La auditoría de uso real encontró que, sin señal o con un permiso negado, la app de clientes parecía cerrar la cuenta, abría el mapa en Buenos Aires y dejaba los avisos apagados sin decirlo.

## Decisión

- **Sesión:** la app recuerda quién entró. Solo muestra que salió si la sesión terminó de verdad, no si faltó señal para renovarla. Mientras tanto, lo de la cuenta falla como un corte y el catálogo se sigue viendo.
- **Salir:** cierra la sesión en el teléfono aunque no haya señal.
- **Copias en el teléfono:** el perfil y los pedidos en curso, con su PIN, se guardan para abrir la app sin señal. Cada pedido se borra al terminar o a los 7 días; todo se borra al salir o cambiar de cuenta.
- **Volvió la señal:** se vuelve a pedir lo que está en pantalla, como mucho una vez cada 10 segundos.
- **Mapa:** si no se encuentra la dirección, abre en el centro de la ciudad (`center` de `/v1/places/autocomplete`) o en el país, y no deja confirmar hasta acercarse. Sin permiso, ofrece los ajustes.
- **Avisos:** si están apagados, el pedido en curso lo dice y ofrece activarlos. El registro se reintenta al volver a la app y al recuperar la señal.
- **Cartel «Sin conexión»:** deja libre la barra de estado.
- **Pago:** si la página no carga, el error está en castellano y se puede reintentar.
- **Carrito:** si no carga el comercio, dice por qué. El botón de confirmar crece con la letra grande.

## Consecuencias

- Los datos del pedido en curso quedan guardados en el teléfono hasta que termina.
- El mapa, los avisos, el cartel y los WebView hay que verlos en teléfonos: no tienen pruebas automáticas.
