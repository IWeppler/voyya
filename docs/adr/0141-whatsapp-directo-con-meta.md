# 0141 — Código de ingreso por WhatsApp, directo con Meta

- **Estado:** Aceptada (apagado hasta tener el número; pasos en [WHATSAPP.md](../WHATSAPP.md))
- **Fecha:** 2027-01-01
- **Reemplaza:** la parte de Twilio y SMS del ADR 0077 (punto 4 y «Configuración paso a paso»)

## Contexto

Queremos que los clientes entren con su celular y un código que les llega por WhatsApp. El ADR 0077 elegía Twilio Verify
porque era la forma que Supabase trae hecha.

## Opciones consideradas

- **Twilio:** suma US$ 0,05 por ingreso a lo que ya cobra Meta, otra cuenta y otro proveedor con datos.
- **Meta directo:** un solo proveedor. Supabase lo permite con su «Send SMS Hook».

## Decisión

- **Meta directo** (WhatsApp Cloud API).
- Supabase genera el código, lo vence y lo controla. Le pide a nuestra API que lo mande
  (`/v1/webhooks/supabase/send-sms`, firmado) y la API usa la plantilla `codigo_de_ingreso`.
- **Solo a celulares argentinos:** mandar códigos a números caros de otros países es un fraude conocido.
- **Sin SMS.** A quien no usa WhatsApp le quedan Google, Apple y el email.
- **Sin bot.** El número solo manda códigos: lo que alguien le escriba no se lee ni se contesta.

## Consecuencias

- Meta cobra cada código.
- Un negocio nuevo puede escribirle a 250 personas distintas por día. Verificarlo en Meta lo lleva a 2.000.
- Si Meta acepta el envío pero el número no tiene WhatsApp, no nos enteramos: la persona tiene que entrar de otra forma.
