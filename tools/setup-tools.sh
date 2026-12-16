#!/usr/bin/env bash
# Varlıkları derlemek için gereken KTX araçlarını (toktx) .tools/bin altına indirir.
# Mac (Apple çipli) ve Linux (x86_64 / arm64) için. Sisteme bir şey kurmaz.
# Kullanım: bash tools/setup-tools.sh
set -euo pipefail
VER=4.4.2
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="$ROOT/.tools/bin"
mkdir -p "$BIN" "$ROOT/.tools/dl"
if [ -x "$BIN/toktx" ]; then echo "toktx zaten var: $BIN/toktx"; exit 0; fi
URL=https://github.com/KhronosGroup/KTX-Software/releases/download/v$VER
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64)
    curl -fsSL -o "$ROOT/.tools/dl/ktx.pkg" "$URL/KTX-Software-$VER-Darwin-arm64.pkg"
    rm -rf "$ROOT/.tools/ktx" && pkgutil --expand-full "$ROOT/.tools/dl/ktx.pkg" "$ROOT/.tools/ktx" >/dev/null
    cp "$ROOT"/.tools/ktx/*tools.pkg/Payload/usr/local/bin/{ktx,toktx} "$BIN/"
    cp "$ROOT"/.tools/ktx/*library.pkg/Payload/usr/local/lib/libktx*.dylib "$BIN/"
    codesign -f -s - "$BIN/ktx" "$BIN/toktx" >/dev/null 2>&1 || true ;;
  Linux-x86_64|Linux-aarch64|Linux-arm64)
    A=x86_64; [ "$(uname -m)" != x86_64 ] && A=arm64
    curl -fsSL -o "$ROOT/.tools/dl/ktx.tar.bz2" "$URL/KTX-Software-$VER-Linux-$A.tar.bz2"
    rm -rf "$ROOT/.tools/ktx" && mkdir -p "$ROOT/.tools/ktx" && tar -xjf "$ROOT/.tools/dl/ktx.tar.bz2" -C "$ROOT/.tools/ktx"
    find "$ROOT/.tools/ktx" -type f \( -name toktx -o -name ktx \) -exec cp {} "$BIN/" \;
    find "$ROOT/.tools/ktx" -name 'libktx*.so*' -exec cp -P {} "$BIN/" \; ;;
  *) echo "Bu sistem için KTX araçları otomatik kurulamıyor: $(uname -s) $(uname -m)"; exit 1 ;;
esac
echo "Hazır: $("$BIN/toktx" --version 2>/dev/null || LD_LIBRARY_PATH="$BIN" "$BIN/toktx" --version)"
