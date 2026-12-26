# Plan de Diseño y Arquitectura — CBX Studio (`cbx studio`)

> **Propuesta de diseño.** El editor visual CBX Studio y el comando `cbx studio` están en fase de diseño. Para crear y probar una obra hoy, usa la [CLI de CBX](README.md#6-referencia-de-la-cli-oficial-cbx).
>
> El objetivo es que un autor pueda abrir **`cbx studio <carpeta>`**, crear una viñeta interactiva, probarla y publicarla en menos de cinco minutos sin editar JSON ni YAML.

---

## 1. Primera Experiencia de Autoría (Prioridad de Producto)

La primera entrega utilizable (S2) se diseña alrededor de **un recorrido completo de autoría de principio a fin** antes de introducir capas avanzadas, árboles complejos o grafos:

| Paso del autor | Respuesta de CBX Studio | Cómo corregir o volver atrás |
| :--- | :--- | :--- |
| **1. «Crear cómic»** | Pide título e idioma base. Ofrece «Por viñetas (*Stage Flow*)» o «Por páginas» con miniatura y explicación breve, abriendo una primera viñeta lista con «Añadir imagen». | Cambiar de plantilla con vista previa y Deshacer. Nunca reinicializa una carpeta existente. |
| **2. Soltar una imagen** | Encuadra automáticamente mostrando qué zona queda recortada y permite alternar «Encajar (`contain`)» o «Rellenar (`cover`)». | «Reemplazar» conserva encuadre y vínculos; si el nombre ya existe, ofrece conservar ambas imágenes sin sobrescribir. |
| **3. «Añadir diálogo»** | Inserta el bocadillo con el cursor dentro. Al confirmar crea automáticamente la clave de traducción en `locales/<idioma>.json`, permite indicar quién habla y arrastrar la punta del rabillo. | `Escape` cancela; Deshacer revierte el globo y su clave de traducción en **una sola operación atómica**. |
| **4. «Mostrar al tocar»** | Permite elegir una capa de personaje o dibujar un área. Muestra un indicador bidireccional: *«Tocar al testigo muestra este diálogo»*. | «Cambiar área» o volver a «Mostrar siempre» sin perder el texto ni sus traducciones. |
| **5. «Probar desde aquí»** | Cambia el lienzo a modo **Probando** reutilizando el motor real de `cbx-reader` (con selector de idioma, tamaño móvil/escritorio y «Reiniciar prueba»). Permite resolver una puerta o probar rutas sin alterar el borrador. | «Volver a editar» recupera selección, idioma, zoom y posición exactos sin arrastrar la solución al `initialState` publicado ni contaminar el progreso personal del lector. |
| **6. «Publicar .cbx»** | Espera al guardado de la revisión visible, valida todo con el validador compartido de `cbx-core` y publica un `.cbx` íntegro listo para abrir en `cbx-reader`. | Si hay errores, conserva el borrador y la última publicación válida; «Ir al problema» selecciona el objeto exacto en el lienzo. |

### Organización Visual y Accesibilidad
- **Siempre visible arriba**: Nombre del proyecto, indicador claro de guardado (`Borrador recuperable` / `Guardando…` / `Guardado` / `No se pudo guardar · Reintentar`), **Deshacer** con nombre de acción (*«Deshacer mover bocadillo»*), **Rehacer**, **Probar** y **Publicar**.
- **Divulgación progresiva**: Al seleccionar un diálogo se muestran primero texto, personaje y forma de aparición; identificadores internos, claves y estilos avanzados quedan en un desplegable.
- **Pantallas táctiles y teclado**: En pantallas estrechas se muestra un único panel auxiliar a la vez; todo arrastre tiene alternativa por teclado y campos numéricos; todo doble clic dispone de botón táctil visible.
- **Diagnósticos accionables**: En lugar de mostrar solo `UNKNOWN_GOTO_TARGET`, traduce el fallo a *«La opción “Escalar” se quedó sin destino al borrar “Azotea”»* con botones «Elegir destino» y «Deshacer» (manteniendo visible el detalle técnico).

---

## 2. Decisiones Cerradas Antes de S1

1. **Formato de origen exacto y cero sobrescrituras**:
   - Conserva el archivo exacto que abre el proyecto (`comic.json`, `comic.yaml` o `comic.yml`). Si coexisten varios en la misma carpeta, informa cuál tiene prioridad según `cbx-core` (`json > yaml > yml`) y evita editar otra copia en silencio.
   - Distingue explícitamente **«Crear proyecto nuevo»** (pre-comprueba todos los destinos y aborta si hay colisiones) de **«Abrir proyecto existente»**.
   - Si el serializador YAML no puede preservar comentarios previos del archivo manual, avisa antes de guardar y conserva una copia de respaldo del original. Abrir y cerrar sin editar deja los archivos idénticos byte a byte.
2. **Alcance de red en v1 (Localhost + Táctil)**:
   - La v1 es **estrictamente local (`127.0.0.1:<puerto>`)** con token CSRF por sesión y aislamiento frente a orígenes web externos, adaptable a pantallas táctiles del propio equipo. La colaboración remota en red local con autenticación queda como entrega posterior independiente.
3. **Distribución autosuficiente sin `npm` y fuera del repositorio**:
   - Los módulos ES2024 y estilos de Studio y Reader se embeben o instalan junto al binario `cbx` (resolviendo `cbx serve` y `cbx studio` sin depender del directorio de trabajo actual ni de conexión a internet).
4. **Póster de vídeo con degradación limpia**:
   - Al importar un vídeo `.webm`/`.mp4`, si `ffmpeg` está disponible genera una propuesta de fotograma con un nombre no colisionante (sin sobrescribir nunca una imagen existente del autor) y ofrece «Cambiar fotograma». Si `ffmpeg` no está instalado o falla, el vídeo se mantiene en el borrador permitiendo elegir el póster manualmente, y «Publicar» avisa del póster pendiente.
5. **Autoguardado cada 3 s y borradores recuperables**:
   - Guarda tras 3 s de inactividad y de forma inmediata con `Ctrl/Cmd+S`. Confirma visualmente solo la revisión efectivamente escrita en disco por el servidor.

---

## 3. Contrato Transaccional de Proyecto y Recuperación

Para evitar archivos desincronizados (ej. guardar una nueva `textKey` en el manifiesto antes de escribir `locales/es.json`), el editor usa **un único guardado conjunto por revisión** y una pila Undo/Redo unificada de hasta **100 operaciones** (agrupando un arrastre completo en una sola operación y manteniendo referencias a activos sin borrar archivos recuperables con Deshacer):

### 3.1 API Local (`crates/cbx-cli/src/studio.rs`)
Todas las escrituras requieren `X-CBX-Studio-Token: <token>`:

| Método | Ruta | Contrato |
| :--- | :--- | :--- |
| `GET` | `/api/studio/project` | Devuelve `{ revision, manifestPath, format, manifest, locales, assets, timeline, validation, token }`. `revision` incorpora huella de archivos en disco para detectar ediciones externas desde otro programa. Nunca serializa `timeline` como si fuera el manifiesto editable. |
| `PUT` | `/api/studio/project` | Guardado conjunto atómico con `{ baseRevision, manifest, updatedLocales, deletedLocales, stagedAssets }`. Comprueba conflictos (`409 Conflict` si hubo cambios externos, ofreciendo «Comparar», «Guardar copia» o «Recargar desde disco»), serializa escrituras por proyecto, prepara la nueva revisión en zona temporal fuera de archivos publicables (coordinando con el *watcher* del lector para no recargar a medias) y aplica sustitución segura con recuperación automática si el proceso se interrumpe. Devuelve `{ revision, timeline, validation }`. |
| `POST` | `/api/studio/asset/upload` | Sube un recurso a `assets/<kind>/` resolviendo colisiones de nombre de forma segura y generando propuesta de póster si es vídeo. |
| `POST` | `/api/studio/export/cbx` | Espera a confirmar la revisión visible, valida con `cbx-core` (errores bloquean con solución visible; avisos permiten publicar) y empaqueta mediante el inventario controlado de `pack_directory_to_cbx` (excluyendo borradores, notas, copias y temporales). |
| `POST` | `/api/studio/export/cbxl/:lang` | Prepara un directorio temporal con `locale.json` y los recursos referenciados (`fontOverrides`, `altAsset`) para empaquetar con `pack_locale_to_cbxl` un `.cbxl` completo y autocontenido. |
| `GET` | `/cbx-asset/*` | Sirve recursos por revisión con soporte `HTTP 206 Range` para previsualizar vídeos y audio en el estudio. |

---

## 4. Contratos Compartidos entre Studio y Reader (Cero Discrepancias)

1. **Vista Previa Real (`preview-embed.js`)**:
   - Expone un adaptador de solo lectura compatible con [backend.js](apps/cbx-reader/ui/src/backend.js) (`manifest`, `timeline`, `locales[]`, `loadLocale`, `assetUrl` por revisión) reutilizando exactamente [renderPanelInto](apps/cbx-reader/ui/src/panel-renderer.js), [stage-renderer.js](apps/cbx-reader/ui/src/stage-renderer.js), [page-renderer.js](apps/cbx-reader/ui/src/page-renderer.js) y [navigation.js](apps/cbx-reader/ui/src/navigation.js).
   - La sesión de prueba usa estado, audio y marcadores totalmente aislados de `initialState`, del historial de edición y del progreso guardado del usuario. Se verifica explícitamente que resolver una puerta en «Probar desde aquí», volver a editar conservando la misma selección y publicar `.cbx` deja intactos tanto el borrador como la partida personal y el `initialState` del paquete publicado.
2. **Coordenadas y Materialización del Atajo `image`**:
   - Coordenadas porcentuales relativas a página para marcos y a viñeta para capas, hotspots y globos, invirtiendo zoom y desplazamiento antes de convertir coordenadas de puntero.
   - Si el autor añade una capa (ej. un vídeo) sobre una viñeta que usaba el atajo `image` + `altSrc`, Studio materializa automáticamente `image` y `altSrc` como capa base `type: "image"` en `layers[]` para que el arte de fondo nunca se pierda (ya que `normalize_panel` en `cbx-core` solo actúa cuando `layers` está vacío).
3. **Interacciones Fieles al Esquema v1.0**:
   - Las mecánicas *Pop-up* se serializan como `type: "interactive_popup"` con `mechanic: "slider" | "flap" | "flashlight"`, dibujando automáticamente la flecha de dirección de `slider` a partir del vector `toTransform - fromTransform`.
   - Las decisiones se serializan como objeto `choices: { promptKey?, options: [...] }`.
4. **Grafo de Ramas y Renombrado Seguro de Variables**:
   - Distingue flujo lineal, **decisión obligatoria** (sin dibujar transición automática tras un nodo con `choices`) y contenido condicional, evaluando condiciones con la misma especificación compartida de [qa/state_parity_cases.json](qa/state_parity_cases.json).
   - Al renombrar una variable en `initialState`, inspecciona condiciones anidadas, acciones, `allowedStateKeys` de widgets y advierte si el código HTML/JS de un widget (como `door_unlocked` en `keypad/index.html`) referencia ese nombre literal.
5. **Línea de Tiempo de Audio sobre los Pasos Resueltos (Beats)**:
   - Se construye sobre los **pasos resueltos (`timeline.beats`, 8 pasos en *Lluvia de Neón*, agrupando dron + linterna)** y no sobre viñetas sueltas.
   - Conserva los identificadores originales de escena, página o viñeta en `range.from` / `range.to` hasta que el autor los edita, mostrando los fundidos en **milisegundos** sin implicar una duración fija de lectura por viñeta.
6. **Matriz de Traducciones Completa (cálculo dinámico por obra)**:
   - Calcula automáticamente el total de claves a partir de la obra abierta (por ejemplo, la demo actual contiene 28 claves por idioma; nunca fijar 23 ni 28 como requisito estático). Enumera todas las claves reales de la obra: diálogos, títulos de escena/página, etiquetas de hotspots, elecciones y cadenas `widget.*`.
   - Distingue traducción propia, texto heredado del idioma base y ausencia; preserva `fontSizeScale`, `note`, `altAsset` y `fontOverrides`; si una clave se comparte, permite editar todas sus apariciones o dividirla en una nueva clave; detecta desbordamiento real al tamaño de viñeta.
7. **Protección de Referencias al Borrar o Renombrar**:
   - Antes de eliminar o renombrar una viñeta, página o escena, localiza referencias en `goto`, `audioTracks[].range`, `beatId` y marcadores, avisando (*«Esta viñeta se usa en 2 rutas y 1 pista de audio»*) con opciones «Reasignar», «Cancelar» o «Deshacer». Ordenar o traducir nunca reescribe IDs estables.

---

## 5. Fases Revisadas de Implementación y Salida Verificable

| Fase | Entregable | Verificación obligatoria |
| :--- | :--- | :--- |
| **S1 · Proyecto recuperable** | Subcomando `cbx studio <dir>` en `crates/cbx-cli/src/studio.rs` + empaquetado de UI sin depender del CWD. Guardado conjunto transaccional `PUT /api/studio/project` con `baseRevision`, recuperación de borradores, manejo de conflictos `409`, token CSRF y exportación `.cbx` / `.cbxl` con recursos. | Tests Rust de guardado atómico, interrupción simulada entre archivos, rechazo sin token CSRF, conflicto externo, publicación desde fuera del repositorio, exclusión total de borradores/notas en el ZIP y ejecución de ambas baterías CLI (`python3 qa/validar_cli.py` y `python3 qa/segunda_revision_cli.py`). |
| **S2 · Primera viñeta completa (incluye Preview, Validación y 1.ª Prueba con Autores)** | Shell Studio + Lienzo WYSIWYG (imagen, encuadre, bocadillo con edición inline y rabillo arrastrable, área interactiva «Mostrar al tocar»), pila Undo/Redo unificada (100 ops), diagnósticos accionables que seleccionan el objeto, **«Probar desde aquí»** real y **«Publicar .cbx»**. | Tests JS de Undo/Redo unificado y coordenadas + prueba end-to-end creando una viñeta interactiva, probándola (incluyendo resolver una puerta en «Probar desde aquí», volver a editar con la misma selección y comparar borrador, partida personal e `initialState` publicado), publicándola antes de 3 s y reabriéndola en `cbx-reader` + **1.ª validación cognitiva con 5 autores**. |
| **S3 · Composición, Plantillas e Interacciones** | Selector visual de las 10 plantillas de [`PageTemplate`](crates/cbx-core/src/models.rs), editor de vértices para `custom`, materialización automática del atajo `image` al añadir capas, y configurador visual de `slider` (con flecha calculada), `flap`, `flashlight` y `widget`. | Tests de polígonos, edición con zoom/teclado/puntero, conservación del fondo al añadir vídeo a `p02_v01` y verificación de las 3 mecánicas tras empaquetar. |
| **S4 · Idiomas (.cbxl con recursos) y Timeline de Audio** | Matriz dinámica de todas las claves extraídas de la obra (sin número fijo; p. ej., 28 en la demo actual) con detección de texto recortado, exportación `.cbxl` incluyendo fuentes/activos, y timeline sobre los beats resueltos con edición de rangos, preservación de IDs originales y audición de *crossfade*. | Tests de cobertura dinámica de claves, exportación `.cbxl` con recursos validada por `cbx validate`, y comparación visual entre carpeta, paquete y vista previa en móvil y escritorio. |
| **S5 · Grafo de Historia y Pruebas Integrales** | Grafo navegable con flujo lineal vs decisiones obligatorias, renombrado seguro de variables (con aviso en widgets), protección al borrar/renombrar destinos, prueba con edición simultánea en `cbx-reader` (*Hot-Reload*) y verificación integral. | Tests de grafo/enlaces rotos/paridad con `qa/state_parity_cases.json`, `cargo test --workspace`, `cargo clippy --workspace --all-targets -- -D warnings`, `node --test`, ambas baterías CLI (`python3 qa/validar_cli.py` y `python3 qa/segunda_revision_cli.py`) y **2.ª validación cognitiva (borrar y recuperar destinos)**. |

### Validación Cognitiva con Autores Nuevos (Adelantada a S2 + Cierre en S5)
Probar con cinco personas sin formación previa en CBX sin tocar JSON ni YAML, midiendo cuántas completan cada tarea sin ayuda, incidencias y abandonos:
1. **En S2 (primera prueba con autores)**: *«Crea una viñeta con esta imagen, haz que muestre una frase al tocar, pruébala, publícala en `.cbx` y reábrela»* (objetivo inicial: 4/5 sin ayuda en < 5 minutos, cero falsas impresiones de guardado y cero arrastre de estado de prueba al paquete publicado).
2. **En S5 (prueba de integridad referencial)**: *«Borra un destino usado por una ruta y recupéralo desde el aviso»* (el proyecto debe quedar intacto tras deshacer y reabrir).
