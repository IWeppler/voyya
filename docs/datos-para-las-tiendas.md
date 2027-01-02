# Datos para los formularios de las tiendas

Borrador para «Seguridad de los datos» (Google Play) y «Privacidad de la app» (App Store). Sale de lo que hace el código al 2026-12-15. Revisarlo antes de enviarlo y cada vez que cambie qué se guarda.

Respuestas generales, para las dos apps:

- **¿Se recopilan datos?** Sí.
- **¿Se cifran en tránsito?** Sí, en producción todo va por HTTPS.
- **¿Se usan para publicidad o para seguir a la persona en otras apps?** No.
- **¿Se puede pedir el borrado?** Sí, en las dos apps. Dirección web: https://comercios.voyya.ar/privacidad#eliminar-cuenta
- **¿Se pueden borrar datos sin eliminar la cuenta?** Sí, en las dos apps. Dirección web: https://comercios.voyya.ar/privacidad#eliminar-datos
- **Política de privacidad:** https://comercios.voyya.ar/privacidad
- **Términos de uso:** https://comercios.voyya.ar/terminos

## Voyya (clientes)

| Dato | Para qué | ¿Obligatorio? |
| --- | --- | --- |
| Nombre, teléfono, email, id de usuario | Cuenta y pedidos | Sí, para pedir |
| Dirección de entrega | Entregar el pedido | Sí, con envío |
| Fecha de nacimiento («Otra información») | Ver y comprar productos +18 | No |
| Ubicación aproximada y precisa (app abierta) | Marcar la dirección | No |
| Historial de compras | Pedidos y reclamos | Sí |
| Mensajes del chat | Coordinar el pedido | No |
| Fotos (reclamos, comprobantes) | Resolver reclamos y confirmar transferencias | No |
| Interacciones con la app | Analítica (PostHog) | No: se desactiva en Cuenta |
| Errores y rendimiento | Corregir fallas (Sentry) | Sí |
| Id del dispositivo para push | Avisos | No |

La tarjeta la carga la persona en Mercado Pago. Voyya no guarda el número ni el código.

## Voyya Repartidor

| Dato | Para qué | ¿Obligatorio? |
| --- | --- | --- |
| Nombre, teléfono, email, id de usuario | Cuenta y asignación de envíos | Sí |
| Ubicación precisa, durante un envío y también con la pantalla apagada | Que el comercio y el cliente sigan el pedido | No, pero sin ella no hay seguimiento |
| Mensajes del chat | Coordinar la entrega | No |
| Interacciones con la app | Analítica (PostHog) | No: se desactiva en Perfil |
| Errores y rendimiento | Corregir fallas (Sentry) | Sí |
| Id del dispositivo para push | Ofertas y avisos | No |

### Servicio en primer plano (Play Console)

- **Tipo:** ubicación.
- **Texto sugerido:** «Mientras el repartidor tiene un envío en curso, la app comparte su ubicación con el comercio y con el cliente para que sigan el pedido. Empieza con la app abierta, muestra una notificación fija y termina cuando se completa el envío. Si se interrumpe, el cliente deja de ver por dónde viene su pedido».
- **Video:** aceptar un envío, leer el aviso, tocar «Continuar», dar el permiso, apagar la pantalla, mostrar la notificación y terminar el envío.

## Cuentas para los revisores (Play Console → Acceso a la app)

El revisor no puede leer un código por email: entra con contraseña ([ADR 0111](adr/0111-ingreso-con-contrasena-para-revisores.md)). Hacen falta dos cuentas, una por app. Las contraseñas van solo en Play Console, nunca en el repo.

1. En Supabase → Authentication → Users → «Add user», crear cada cuenta con email y contraseña y marcar «Auto Confirm User».
2. **Voyya:** ingresar una vez, completar nombre y celular, y marcarla «De prueba» en el admin.
3. **Voyya Repartidor:** ingresar una vez, completar el registro y aprobarla en el admin.
4. Antes de cada revisión, dejarle un envío asignado al repartidor: sin él no se ve el servicio de ubicación.

Instrucciones para pegar:

- **Voyya:** «Tap Cuenta → sign in → "Continuar con mi email" → "Tengo contraseña". Enter the email and password. No code is needed.»
- **Voyya Repartidor:** «On the first screen tap "Tengo contraseña". Enter the email and password. The account is already approved. Open "En curso" and tap "Continuar" to see location sharing during a delivery.»

## Antes de enviar

- [ ] Cargar el responsable, el email y el domicilio, y volver a desplegar el panel.
- [ ] Revisión legal de la política, incluidos los plazos de conservación y la [analítica](privacidad-analitica.md).
- [ ] En Supabase → Apple → «Client IDs», poner `ar.voyya.customer` en lugar de `ar.pedilo.customer`.
- [ ] Cargar en Fly `APPLE_TEAM_ID`, `APPLE_KEY_ID` y `APPLE_PRIVATE_KEY`: revocan el acceso de Apple al eliminar la cuenta ([ADR 0123](adr/0123-requisitos-de-las-tiendas.md)).
- [ ] Revisión legal de los términos de uso.
- [ ] Hacer builds nuevos de las dos apps (el link a la política ya está en `eas.json`).
- [ ] Probar el seguimiento con la pantalla apagada en Android y iPhone.
- [ ] Crear las dos cuentas para los revisores (pasos arriba).
- [ ] Si la cuenta de Google Play es personal y nueva, cumplir la prueba cerrada con 12 personas durante 14 días.
