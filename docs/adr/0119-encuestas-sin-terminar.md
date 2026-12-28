# ADR 0119: Las encuestas se guardan a medida que se contestan

Estado: aceptado
Fecha: 2026-12-28

Cambia del [ADR 0109](0109-nombre-y-celular-en-la-encuesta.md) dónde se piden el nombre y el celular.

## Contexto

Gente que decía haber hecho la encuesta no aparecía en el admin. El celular se pedía al final y se rechazaba escrito como
es común («3491 15 555123», «15 555123», «555123»). Recién se guardaba al enviar: quien abandonaba no dejaba rastro.

## Decisión

- **El celular se acepta con 0, con 15 o sin característica.** Sin ella se asume 3491, la de Tostado.
  El 0 y el 15 también valen para ingresar en la app.
- **Nombre y celular van en la primera pantalla** y lo contestado se guarda en cada avance
  (`POST /v1/public/surveys/progress`). Si falla no se avisa: al final se manda todo igual.
- **Una encuesta sin terminar no suma** en resultados, metas, informe de patrocinadores ni lugares con descuento
  (`survey_responses.completed_at` nulo). Los lugares van por quién termina primero.
- Un avance nunca cambia una encuesta terminada, aunque llegue tarde.
- **El admin muestra en qué paso quedó** cada una. Se calcula con lo que contestó: la primera pantalla con algo sin responder.
- «¿Cuántas ventas se te fueron?» acepta «No sé».

## Consecuencias

- Migración `0090_encuestas_sin_terminar`. Las respuestas que ya estaban quedan como terminadas.
- Pedir el celular al principio puede espantar a algunos. A quien se va en esa pantalla no lo vemos.
- La web avisa, junto al celular, que las respuestas se guardan a medida que avanza. También lo dice la política de privacidad.
- Quien es de otra ciudad y escribe el celular sin característica queda con un número equivocado.
- La API se publica antes que el sitio y el admin, y el sitio enseguida: con el sitio viejo, a los comercios les falla el envío (ADR 0115).
