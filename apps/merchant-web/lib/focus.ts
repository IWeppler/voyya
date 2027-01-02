/** Para `ref`: escribe de una quien usa teclado. En el celular no, porque el teclado taparía el formulario al abrirlo. */
export function focusOnDesktop(el: HTMLElement | null) {
  if (el && window.matchMedia("(pointer: fine)").matches) el.focus();
}
