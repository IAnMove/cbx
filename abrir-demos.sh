#!/usr/bin/env bash
# Se puede ejecutar desde cualquier directorio.
set -euo pipefail
root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
case "${1:---web}" in
  --web)
    if [[ ! -s "$root/dist/demos.html" ]]; then
      # El generador invoca Cargo en modo offline. Prepara sus dependencias la primera vez.
      (
        cd "$root"
        cargo build --locked -p cbx-core --example demo_session
        python3 scripts/crear_galeria.py
      )
    fi
    if command -v chromium >/dev/null 2>&1; then
      exec chromium "$root/dist/demos.html"
    fi
    exec xdg-open "$root/dist/demos.html"
    ;;
  --lector)
    reader="$root/target/release/cbx-reader"
    if [[ ! -x "$reader" ]]; then
      printf 'Falta %s. Compila el lector o ejecuta %s/abrir-demos.sh --web\n' "$reader" "$root" >&2
      exit 1
    fi
    # El lector deja seleccionada la última obra abierta.
    exec "$reader" "$root"/dist/{luz-de-noche,gato-y-cactus,capitana-cometa,ramen-relampago,planta-menos-siete,las-diez-y-diez}.cbx
    ;;
  *)
    printf 'Uso: %s [--web | --lector]\n' "$root/abrir-demos.sh"
    [[ $1 == --help ]] || exit 2
    ;;
esac
