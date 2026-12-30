# 0132 — Pagar a Voyya por transferencia y volver a publicar

- **Estado:** Aceptada
- **Fecha:** 2026-12-30

## Contexto
El comercio solo podía pagar la publicidad con Mercado Pago (ADR 0105 y 0106), y la deuda, con Mercado
Pago o «coordinando con el equipo», sin decir cómo. Una publicidad terminada quedaba en la lista sin
nada para hacer. Las ofertas ya podían no tener fecha de fin, pero no se notaba, y para pausarlas había
que entrar a editarlas.

## Opciones consideradas
- Transferencia que el comercio informa con comprobante cargado en el panel: más claro para el admin,
  pero suma una tabla, archivos y estados para pocos comercios.
- Transferencia que confirma el admin al ver la plata: un botón, sin datos nuevos. El comprobante llega
  por mail.
- Reactivar la publicidad terminada cambiándole las fechas: pierde los números de la vez anterior y se
  saltea la revisión y el cobro.

## Decisión
- El panel muestra los datos de la cuenta (`apps/merchant-web/lib/transfer.ts`) al lado de Mercado Pago:
  en la deuda, en cada liquidación y en la publicidad sin pagar.
- La deuda se registra como hasta ahora (pago manual). La publicidad la confirma el admin con
  `POST /v1/admin/banners/:id/confirm-transfer` y `POST /v1/admin/featured/:id/confirm-transfer`: queda un
  `ad_checkouts` aprobado con `checkout_url = 'transfer'`, así cuenta como ingreso igual que uno de
  Mercado Pago. Como la plata ya entró, sale aunque el cupo se haya llenado.
- Un destacado sin pagar se conserva 3 días (antes 24 horas) y el admin lo ve.
- `POST /v1/merchants/:id/banners/:bannerId/repeat` crea un borrador con lo mismo, imagen incluida. Pasa
  por la revisión y el pago de siempre. Un destacado se repite desde el editor, con los datos puestos.
- Una promoción se pausa y se reactiva desde la lista. Al reactivar una terminada se le saca la fecha
  de fin.
- El panel ya no habla de la cuota mensual: por ahora no se cobra. La API y el admin la conservan.

## Consecuencias
- Confirmar una transferencia depende de una persona: hasta entonces la publicidad no sale.
- Si un comercio tiene la cuota activada desde el admin, el total de su deuda la incluye aunque el panel
  no la nombre: no hay que activarla mientras no se cobre.
