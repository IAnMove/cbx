#!/usr/bin/env bash
# Compila la app Android con el lector de dist/web/leer. Resultado: dist/cbx-reader.apk
# Uso: python3 scripts/construir_web.py && bash scripts/construir_android.sh [--offline]
set -euo pipefail
cd "$(dirname "$0")/.."
test -f dist/web/leer/index.html || { echo "Falta dist/web. Ejecuta antes: python3 scripts/construir_web.py"; exit 1; }
app=apps/cbx-android
lector="$app/app/build/lector"
mkdir -p "$lector"
rsync -a --delete --exclude sw.js dist/web/leer/ "$lector/"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
"$app/gradlew" -p "$app" assembleRelease "$@"
cp "$app/app/build/outputs/apk/release/app-release.apk" dist/cbx-reader.apk
ls -lh dist/cbx-reader.apk
