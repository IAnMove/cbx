#!/usr/bin/env bash
set -euo pipefail

# Registers CBX (.cbx / .cbxl) MIME magic bytes and desktop launcher for the current user (no sudo).
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN_PATH="${ROOT_DIR}/target/release/cbx-reader"
ICON_PATH="${ROOT_DIR}/apps/cbx-reader/src-tauri/icons/icon.png"

MIME_DIR="${HOME}/.local/share/mime/packages"
APP_DIR="${HOME}/.local/share/applications"
mkdir -p "${MIME_DIR}" "${APP_DIR}"

cat > "${MIME_DIR}/org.cbx.reader.xml" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
  <mime-type type="application/vnd.cbx+zip">
    <comment>Comic Book Extended (CBX)</comment>
    <sub-class-of type="application/zip"/>
    <magic priority="80">
      <match type="string" offset="30" value="mimetype">
        <match type="string" offset="38" value="application/vnd.cbx+zip"/>
      </match>
    </magic>
    <glob pattern="*.cbx"/>
  </mime-type>
  <mime-type type="application/vnd.cbxl+zip">
    <comment>CBX Locale Pack</comment>
    <sub-class-of type="application/zip"/>
    <magic priority="80">
      <match type="string" offset="30" value="mimetype">
        <match type="string" offset="38" value="application/vnd.cbxl+zip"/>
      </match>
    </magic>
    <glob pattern="*.cbxl"/>
  </mime-type>
</mime-info>
EOF

cat > "${APP_DIR}/cbx-reader.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=CBX Reader
Comment=Lector de cómics interactivos CBX v1.0 y CBZ
Exec=${BIN_PATH} %f
Icon=${ICON_PATH}
Terminal=false
Categories=Graphics;Viewer;
MimeType=application/vnd.cbx+zip;application/vnd.cbxl+zip;application/vnd.comicbook+zip;
EOF

if command -v update-mime-database >/dev/null 2>&1; then
  update-mime-database "${HOME}/.local/share/mime"
fi
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "${HOME}/.local/share/applications"
fi

echo "Installed MIME rules and cbx-reader.desktop for ${BIN_PATH}"
