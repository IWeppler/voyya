# Poner en marcha el código de ingreso por WhatsApp

El cliente escribe su celular, le llega un código por WhatsApp y entra. Por qué es así:
[ADR 0141](adr/0141-whatsapp-directo-con-meta.md). No hace falta Twilio.

Los secretos no van en el chat, en el código ni en GitHub: solo en Fly, en Supabase y en `services/api/.env.whatsapp`, que
git ignora.

## 1. Ahora, sin número

1. **Cuenta de negocio:** en business.facebook.com, crear el negocio «Voyya» con soporte@voyya.ar y https://voyya.ar.
2. **Verificar el negocio** (Configuración → Centro de seguridad): CUIT, constancia y dominio. Es lo que más puede tardar y
   no necesita el número. Si la opción no aparece, seguir y volver después.
3. **App:** en developers.facebook.com/apps → «Crear app» → caso de uso «Conectar con clientes por WhatsApp» → elegir el
   negocio «Voyya». Meta crea la cuenta de WhatsApp y un número de prueba.
4. **Token permanente:** en la cuenta de negocio → Usuarios del sistema → crear uno administrador → asignarle la app y la
   cuenta de WhatsApp → generar token sin vencimiento con `whatsapp_business_messaging` y `whatsapp_business_management`.
   El de API Setup vence en horas.

## 2. Con el número

- Puede ser un chip prepago. Solo tiene que recibir **un SMS o una llamada**. No conviene un número virtual.
- **No puede estar en uso en WhatsApp**: si lo está, borrar esa cuenta antes. Después ya no se usa desde la app de WhatsApp.
- Hay que mantener la línea activa: si la compañía la da de baja, otra persona podría quedarse con ella.

1. En Meta → WhatsApp Manager → Números → agregar el número, con «Voyya» como nombre visible, y escribir el código que llega.
2. Agregar un **medio de pago** en la cuenta de WhatsApp. Sin él los códigos no salen.
3. Crear `services/api/.env.whatsapp` con los datos de **API Setup** y un PIN de 6 dígitos a elección (guardarlo):

   ```
   WHATSAPP_ACCESS_TOKEN=
   WHATSAPP_PHONE_NUMBER_ID=
   WHATSAPP_BUSINESS_ACCOUNT_ID=
   WHATSAPP_PIN=
   ```
4. Correr `npm run whatsapp:setup -w @pedilo/api -- --register`: activa el número y crea la plantilla del código. Volver a
   correrlo sin `--register` hasta que la plantilla diga `APPROVED`.

## 3. Encender el ingreso

1. **Supabase → Authentication → Hooks → Send SMS hook:** tipo HTTPS, dirección
   `https://api.voyya.ar/v1/webhooks/supabase/send-sms`. Generar el secreto, sin encender el hook todavía.
2. Cargar en Fly los tres juntos (con uno de menos la API no arranca):

   ```
   fly secrets set -a pedilo WHATSAPP_ACCESS_TOKEN=… WHATSAPP_PHONE_NUMBER_ID=… SUPABASE_SMS_HOOK_SECRET='v1,whsec_…'
   ```
3. Encender el hook en Supabase.
4. **Sign In / Providers → Phone:** activarlo, con registro permitido, código de **6 dígitos** y vencimiento de **600
   segundos** (la plantilla dice 10 minutos).
5. **Rate Limits:** revisar cuántos códigos por hora permite.
6. Poner `EXPO_PUBLIC_PHONE_SIGN_IN=true` en Vercel (proyecto de la app de clientes) y en Expo, y volver a publicar.
7. Probar con un celular real: cuenta nueva, cuenta que ya existía con Google y código vencido.

Antes de encenderlo para todos hay que resolver las **cuentas repetidas**: quien ya entró con Google y ahora entra con el
celular tendría dos cuentas, con los pedidos repartidos.

## Si algo falla

El error de Meta queda en los registros de la API.

| Error de Meta | Qué es |
|---|---|
| 131030 | Número de prueba: el destinatario no está autorizado |
| 131042 | Falta el medio de pago o fue rechazado |

Para apagarlo: sacar `EXPO_PUBLIC_PHONE_SIGN_IN` y volver a publicar, y apagar Phone y el hook en Supabase.
