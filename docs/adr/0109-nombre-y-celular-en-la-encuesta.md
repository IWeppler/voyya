# ADR 0109: La encuesta pide nombre y celular

Estado: aceptado
Fecha: 2026-12-22

Cambia de [ADR 0089](0089-cuestionarios-de-clientes-y-comercios.md) y [ADR 0107](0107-encuesta-para-decidir-y-sumar.md)
que se pudiera contestar sin dejar datos.

## Contexto

Con respuestas anónimas no se sabe quién contestó ni a quién falta pedírselo.

## Decisión

- Los dos cuestionarios piden nombre y celular. El cliente ya no puede dejar un email en lugar del celular. El
  formulario corto de la web no cambia.
- El admin ve en Etapas, por público, quiénes son: nombre, celular y si contestó el cuestionario.
- El informe para patrocinadores sigue mostrando solo totales.

## Consecuencias

- Puede que alguien abandone en el último paso.
- Las respuestas anónimas anteriores siguen contando en los totales y no se pueden identificar.
