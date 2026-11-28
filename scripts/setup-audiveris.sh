#!/usr/bin/env bash
set -euo pipefail

# Downloads Audiveris, the open-source Optical Music Recognition engine, and
# unpacks its self-contained Linux build into vendor/audiveris.
VERSION="${AUDIVERIS_VERSION:-5.11.0}"
DISTRO="${AUDIVERIS_DISTRO:-ubuntu24.04}"
ARCH="$(uname -m)"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$ROOT/vendor/audiveris"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [[ "$ARCH" != "x86_64" ]]; then
  echo "Audiveris provides a Linux x86_64 build. Detected: $ARCH" >&2
  exit 1
fi

URL="https://github.com/Audiveris/audiveris/releases/download/${VERSION}/Audiveris-${VERSION}-${DISTRO}-x86_64.deb"
echo "Downloading $URL"
curl -fL --retry 3 --progress-bar "$URL" -o "$TMP/audiveris.deb"

if command -v dpkg-deb >/dev/null 2>&1; then
  dpkg-deb -x "$TMP/audiveris.deb" "$TMP/unpacked"
else
  (cd "$TMP" && ar x audiveris.deb && tar -xf data.tar.*)
  mkdir -p "$TMP/unpacked"
  cp -a "$TMP"/opt "$TMP/unpacked/" 2>/dev/null || cp -a "$TMP"/usr "$TMP/unpacked/" 2>/dev/null || true
fi

rm -rf "$DEST"
mkdir -p "$DEST"
if [[ -d "$TMP/unpacked/opt/audiveris" ]]; then
  cp -a "$TMP/unpacked/opt/audiveris/." "$DEST/"
else
  echo "The Audiveris package layout was not recognised." >&2
  exit 1
fi

chmod +x "$DEST/bin/Audiveris"
echo "Installed Audiveris into $DEST"
"$DEST/bin/Audiveris" -version | head -8
