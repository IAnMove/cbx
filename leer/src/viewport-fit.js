/**
 * Ajusta el encuadre del lector a la ventana que realmente se ve al abrir
 * una página ampliada. El zoom nativo sigue disponible para ver detalles.
 * No modifica la meta viewport ni los ajustes de accesibilidad del navegador.
 */
export function createPageFit(root, viewport = window.visualViewport) {
  let base = 1;
  let previous = null;
  let x = 0, y = 0;

  function layout() {
    if (!viewport || !viewport.scale) return;
    root.toggleAttribute("data-magnified", viewport.scale > base + 0.01);
    // Al alejar con dos dedos, el lector vuelve a ocupar la ventana entera.
    base = Math.min(base, viewport.scale);
    if (base <= 1.01) {
      root.style.removeProperty("transform-origin");
      root.style.removeProperty("transform");
      return;
    }
    // Congelar el encuadre mientras se amplía o desplaza la página actual.
    // El gesto adicional debe poder mover el dibujo por debajo de los dedos.
    if (viewport.scale <= base + 0.01) {
      x = viewport.offsetLeft;
      y = viewport.offsetTop;
    }
    root.style.transformOrigin = "0 0";
    root.style.transform = "translate(" + x + "px," + y + "px) scale(" + (1 / base) + ")";
  }

  viewport?.addEventListener("resize", layout);
  viewport?.addEventListener("scroll", layout);

  return function fit(tab, state) {
    // Recorrer la tira continua, mostrar un diálogo o abrir un menú no
    // cuenta como cambiar de página.
    const page = tab?.viewMode === "stage" ? tab.beatIndex
      : tab?.viewMode === "scroll" ? null : tab?.pageIndex;
    const key = tab ? JSON.stringify([tab.tabId, tab.viewMode, page]) : null;
    if (key === previous) return;
    previous = key;
    state.zoom = 1;
    base = viewport?.scale || 1;
    layout();
  };
}
