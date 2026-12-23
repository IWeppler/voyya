# ADR 0107: Encuesta para decidir y para sumar gente

Estado: aceptado. El [ADR 0115](0115-descuento-de-arranque-y-como-cobrar.md) cambia los lugares sin cuota y la pregunta del precio
Fecha: 2026-12-21

## Contexto

Antes de mandar las encuestas (ADR 0089) hacen falta dos cosas: datos para decidir si vale la pena invertir, y que la
gente sienta que se está sumando a algo que arranca. Tostado abre toda a la vez, no por barrio.

## Decisión

- **Al comercio se le dan rangos de cuota mensual** (`monthlyFee`: no pagaría, hasta $10.000, $10.000 a $20.000, $20.000
  a $40.000, más de $40.000) en lugar de texto libre: se suman en un gráfico. Cambia lo decidido en ADR 0089 («no se
  sugiere un precio») solo para comercios; al cliente se le sigue preguntando con texto libre.
- **«¿Te avisamos cuando Voyya abra en Tostado?»** para clientes. Si dice que sí, el celular o email es obligatorio; si no,
  sigue opcional. Al comercio que elige un próximo paso (demo, cargar el menú, probar) también se le pide el celular.
  La API responde `CONTACT_REQUIRED`.
- **«¿Qué comercio te gustaría encontrar en Voyya?»**, texto libre y opcional. El admin junta los nombres escritos de
  distintas formas (sin tildes, mayúsculas ni signos) y muestra cuántos vecinos nombraron a cada comercio, para
  contárselo cuando lo visitemos. El informe para patrocinadores no lo muestra.
- **Número de vecino:** al terminar, el cliente ve «Sos el vecino N.º X» recién desde el 20. Cuenta el cuestionario y el
  formulario corto.
- **Lugares sin cuota para comercios:** el cuestionario muestra «Los primeros 10 comercios no pagan la cuota por 3 meses.
  Quedan N lugares». Por decisión de Ignacio, el contador arranca en 5 y no en 10. Ocupa un lugar cada comercio que
  completa y deja su celular, por orden de llegada; quien vuelve a contestar conserva el suyo. Con 0 no se muestra, y
  aun así los 10 primeros no pagan: la promesa escrita se cumple.
- **Compartir al terminar:** el menú del celular, o WhatsApp y copiar el link donde no hay. El link lleva
  `?origen=compartido` y el mensaje no habla de lugares sin cuota, porque seguiría circulando cuando se terminen.
- **Vista previa del link:** `/encuesta`, `/encuesta/clientes` y `/encuesta/comercios` tienen su propia imagen (`next/og`,
  generada al compilar con las tipografías e ilustraciones de `apps/site/assets/og`) y sus etiquetas Open Graph.

## Consecuencias

- `POST /v1/public/surveys` devuelve `position` y `freeSpot`; `GET /v1/public/survey-spots` dice cuántos lugares quedan.
  La API se publica antes que la web.
- En Comercios del admin, los 10 primeros llevan la etiqueta «Sin cuota 3 meses» (`freeSpot` en `/v1/admin/merchant-directory`), también después de registrarse con el mismo celular. Los 3 meses todavía no se descuentan solos de la cuota.
