/**
 * Creator Inspector (F12):
 * - Live cursor (x%, y%) coordinate readout + Shift+Click JSON copy
 * - Isolated Test State sandbox: edits here DO NOT overwrite the reader's real saved progress (E4)
 * - Displays "Sin evaluar (vista web)" when validation report isn't provided (E1)
 */
export function renderInspectorSidebar(sidebarEl, tab, callbacks) {
  if (!tab) {
    sidebarEl.classList.add("hidden");
    return;
  }
  sidebarEl.classList.remove("hidden");

  const hasValidation = Boolean(tab.validation);
  const errors = tab.validation?.errors || [];
  const warnings = tab.validation?.warnings || [];

  sidebarEl.innerHTML = `
    <div class="inspector-section">
      <h4>Inspector de Creador (F12)</h4>
      <div class="coord-readout" id="inspector-coords">
        Mueve el ratón sobre una viñeta.<br/>
        <strong>Shift+Clic</strong> copia coordenadas JSON.
      </div>
    </div>
    <div class="inspector-section">
      <h4>Estado de Prueba (Aislado)</h4>
      <div style="font-size:11px;color:#fbbf24;margin-bottom:8px;">
        ${tab.inspectorSandboxActive ? "⚠️ Simulando estado (no modifica tu progreso guardado)" : "Los cambios aquí se prueban sin sobrescribir tu partida."}
      </div>
      <div id="inspector-state-list"></div>
      ${tab.inspectorSandboxActive ? `<button class="btn" id="inspector-reset-state" style="margin-top:8px;width:100%;justify-content:center;">Restaurar estado real</button>` : ""}
    </div>
    <div class="inspector-section">
      <h4>Validación ${hasValidation ? `(${errors.length} err / ${warnings.length} warn)` : "(Sin evaluar)"}</h4>
      <div id="inspector-val-list"></div>
    </div>
    <div class="inspector-section">
      <h4>Fuente</h4>
      <div style="color:#94a3b8;word-break:break-all;">
        ${tab.isLiveDir ? "🟢 Carpeta en Vivo (Hot-Reload activo)" : tab.isLegacyCbz ? "📦 Archivo .cbz retrocompatible" : "📦 Archivo .cbx empaquetado"}<br/>
        ${String(tab.path).replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`)}
      </div>
    </div>
  `;

  const stateList = sidebarEl.querySelector("#inspector-state-list");
  const keys = Object.keys(tab.narrativeState || {});
  if (keys.length === 0) {
    stateList.innerHTML = `<div style="color:#64748b">Sin variables en initialState</div>`;
  } else {
    for (const key of keys) {
      const val = tab.narrativeState[key];
      const row = document.createElement("div");
      row.className = "state-row";
      const lbl = document.createElement("span");
      lbl.textContent = key;
      lbl.style.fontFamily = "ui-monospace, monospace";
      row.appendChild(lbl);

      if (typeof val === "boolean") {
        const chk = document.createElement("input");
        chk.type = "checkbox";
        chk.checked = val;
        chk.addEventListener("change", () => callbacks.onSetSandboxState(key, chk.checked));
        row.appendChild(chk);
      } else if (typeof val === "number") {
        const num = document.createElement("input");
        num.type = "number";
        num.value = String(val);
        num.style.width = "84px";
        num.className = "select";
        num.addEventListener("change", () => callbacks.onSetSandboxState(key, Number(num.value)));
        row.appendChild(num);
      } else {
        const inp = document.createElement("input");
        inp.type = "text";
        inp.value = String(val);
        inp.style.width = "120px";
        inp.className = "select";
        inp.addEventListener("change", () => callbacks.onSetSandboxState(key, inp.value));
        row.appendChild(inp);
      }
      stateList.appendChild(row);
    }
  }

  sidebarEl.querySelector("#inspector-reset-state")?.addEventListener("click", () => {
    callbacks.onResetSandboxState?.();
  });

  const valList = sidebarEl.querySelector("#inspector-val-list");
  if (!hasValidation) {
    valList.innerHTML = `<div style="color:#94a3b8">Sin evaluar en vista previa web</div>`;
  } else if (errors.length === 0 && warnings.length === 0) {
    valList.innerHTML = `<div style="color:#4ade80">✓ Sin errores ni avisos</div>`;
  } else {
    for (const e of errors) {
      const div = document.createElement("div");
      div.style.color = "#fb7185";
      div.style.marginBottom = "4px";
      div.textContent = `[ERR] ${e.path}: ${e.message}`;
      valList.appendChild(div);
    }
    for (const w of warnings) {
      const div = document.createElement("div");
      div.style.color = "#fbbf24";
      div.style.marginBottom = "4px";
      div.textContent = `[WARN] ${w.path}: ${w.message}`;
      valList.appendChild(div);
    }
  }
}

export function attachInspectorCoordinateTracker(viewport, sidebarEl, onToast) {
  const onMove = (ev) => {
    const coordsEl = sidebarEl.querySelector("#inspector-coords");
    if (!coordsEl) return;
    const panelEl = ev.target.closest?.("[data-panel-id]");
    if (!panelEl) return;
    const rect = panelEl.getBoundingClientRect();
    const x = (((ev.clientX - rect.left) / Math.max(1, rect.width)) * 100).toFixed(1);
    const y = (((ev.clientY - rect.top) / Math.max(1, rect.height)) * 100).toFixed(1);
    coordsEl.innerHTML = `
      Panel: <strong>${panelEl.dataset.panelId}</strong><br/>
      x: <strong>${x}%</strong> | y: <strong>${y}%</strong><br/>
      <span style="color:#64748b">Shift+Clic para copiar JSON</span>
    `;
  };

  const onClick = (ev) => {
    if (!ev.shiftKey) return;
    const panelEl = ev.target.closest?.("[data-panel-id]");
    if (!panelEl) return;
    ev.preventDefault();
    ev.stopPropagation();
    const rect = panelEl.getBoundingClientRect();
    const x = Number((((ev.clientX - rect.left) / Math.max(1, rect.width)) * 100).toFixed(1));
    const y = Number((((ev.clientY - rect.top) / Math.max(1, rect.height)) * 100).toFixed(1));
    const snippet = JSON.stringify({ x, y, w: 35, h: 18 });
    navigator.clipboard?.writeText(snippet).catch(() => {});
    onToast?.(`Copiado: ${snippet}`);
  };

  viewport.addEventListener("pointermove", onMove);
  viewport.addEventListener("click", onClick, true);
  return () => {
    viewport.removeEventListener("pointermove", onMove);
    viewport.removeEventListener("click", onClick, true);
  };
}
