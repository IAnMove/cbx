#!/usr/bin/env bash
# Se puede ejecutar desde cualquier directorio.
set -euo pipefail
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
galeria="$root/dist/demos.html"
paquetes=(
  "$root"/dist/{luz-de-noche,gato-y-cactus,capitana-cometa,ramen-relampago,planta-menos-siete,las-diez-y-diez}.cbx
  "$root"/dist/{frecuencia-cero,el-mar-de-arriba,ultimo-asalto,una-bala-de-agua,pdf-arena}.cbx
)
case "${1:---web}" in
  --web)
    for entrada in "$root/scripts/catalogo.py" "${paquetes[@]}"; do
      [[ -s "$galeria" && ! "$entrada" -nt "$galeria" ]] && continue
      # El generador invoca Cargo en modo offline. Prepara sus dependencias la primera vez.
      (
        cd "$root"
        cargo build --locked -p cbx-core --example demo_session
        python3 scripts/crear_galeria.py
      )
      break
    done
    if command -v chromium >/dev/null 2>&1; then
      exec chromium "$galeria"
    fi
    exec xdg-open "$galeria"
    ;;
  --lector)
    reader="$root/target/release/cbx-reader"
    if [[ ! -x "$reader" ]]; then
      printf 'Falta %s. Compila el lector o ejecuta %s/abrir-demos.sh --web\n' "$reader" "$root" >&2
      exit 1
    fi
    # El lector deja seleccionada la última obra abierta.
    exec "$reader" "${paquetes[@]}"
    ;;
  *)
    printf 'Uso: %s [--web | --lector]\n' "$root/abrir-demos.sh"
    [[ $1 == --help ]] || exit 2
    ;;
esac
