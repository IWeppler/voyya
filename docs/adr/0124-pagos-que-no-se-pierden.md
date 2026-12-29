# ADR 0124: Ningún cobro queda suelto

Estado: aceptado
Fecha: 2026-12-29

Completa los ADR [0021](0021-mercado-pago-split.md) y [0114](0114-que-aguante-los-errores.md).

## Contexto

Una auditoría de pedidos y pagos encontró cuatro casos en los que la plata y el pedido no coincidían.

## Decisión

- **Dos pagos a la vez:** si el aviso del saldo llega mientras se cobra la tarjeta, cada pago queda en su registro y el segundo se devuelve.
- **Desconectar Mercado Pago:** no se puede, ni cambiar de cuenta, con pedidos en curso o devoluciones pendientes. Lo cobrado con una cuenta
  solo se devuelve con esa cuenta. El link para pagar con saldo vence con el pedido, a los 30 minutos.
- **Contracargos y devoluciones totales hechas desde Mercado Pago:** cambian el pago del pedido y avisan al admin. El pedido no se cancela solo.
- **Total en cero:** si los descuentos cubren todo, el pedido entra directo como pagado, sin pasar por Mercado Pago.
- **Envío que no se pudo entregar:** la plata no se devuelve sola, porque puede ser culpa del cliente. La app muestra el reclamo arriba de todo.

## Consecuencias

- Sin migración. Lo de la app necesita un build nuevo.
- El comercio todavía puede quitar el permiso desde su cuenta de Mercado Pago: la conexión queda para reautorizar.
- Una devolución parcial hecha desde Mercado Pago no se detecta.
