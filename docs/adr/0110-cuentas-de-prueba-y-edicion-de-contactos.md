# ADR 0110: Cuentas de prueba y edición de contactos

Estado: aceptado
Fecha: 2026-12-22

## Contexto

Las cuentas usadas para probar se mezclan con los clientes reales, y muchos anotados no tienen nombre cargado.

## Decisión

- `users.is_test` marca una cuenta de prueba. No se borra: sale de la lista de clientes y de sus totales, y se ve con el
  filtro «De prueba». El admin la marca o desmarca.
- El admin edita el nombre y el celular de una cuenta y de un anotado en la web. La auditoría no guarda esos datos.

## Consecuencias

- Los pedidos de las cuentas de prueba siguen contando en métricas, inicio y metas de las etapas.
- Comercios y repartidores no tienen marca.
- Si la persona vuelve a anotarse en la web, su nombre reemplaza al que cargó el admin.
