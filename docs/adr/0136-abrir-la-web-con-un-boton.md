# ADR 0136 — La web se abre con un botón

- **Estado:** Aceptada
- **Fecha:** 2026-12-31
- **Reemplaza:** la fecha programada del ADR 0108 (`NEXT_PUBLIC_OPEN_FROM`)

## Decisión

- La web muestra «Muy pronto» hasta que el admin toca «Abrir la web» en Configuración → Web y confirma. Se puede volver atrás.
- El estado está en `site_info.open` y queda registrado quién lo cambió.
- `/vista-previa` muestra el inicio abierto antes de abrir. No aparece en buscadores, pero no es secreta.
- Se borra `MP_TEST_MODE`: Mercado Pago usa siempre credenciales productivas.

## Consecuencias

Nada se abre solo. El cambio tarda hasta un par de minutos en verse, por las copias que guardan la API y la web.
