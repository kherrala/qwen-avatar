#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="$ROOT_DIR/dist"

rm -rf "$DIST_DIR"
mkdir -p "$DIST_DIR/assets/env" "$DIST_DIR/api"

# Copy web frontend files (exclude Python server & cache)
cp "$ROOT_DIR"/web/*.html "$DIST_DIR/"
cp "$ROOT_DIR"/web/*.css "$DIST_DIR/"
cp "$ROOT_DIR"/web/*.js "$DIST_DIR/"

# Copy runtime 3D GLB models, WebP skin/detail textures, and studio HDRI
cp "$ROOT_DIR"/assets/*.glb "$DIST_DIR/assets/"
cp "$ROOT_DIR"/assets/*.webp "$DIST_DIR/assets/"
cp "$ROOT_DIR"/assets/env/*.hdr "$DIST_DIR/assets/env/"

# Keep static CDN bundle lean & within Netlify file-size limits by omitting 380MB ONNX weights
# unless explicitly opted in via INCLUDE_NEURAL_WEIGHTS=1
NEURAL_AVAILABLE=false
if [ "${INCLUDE_NEURAL_WEIGHTS:-0}" = "1" ] && ls "$ROOT_DIR"/assets/supertonic3/onnx/*.onnx >/dev/null 2>&1; then
  cp -R "$ROOT_DIR/assets/supertonic3" "$DIST_DIR/assets/supertonic3"
  NEURAL_AVAILABLE=true
fi

# Static /api/config response so Netlify boots cleanly with zero 404s or mixed-content LAN probes
cat > "$DIST_DIR/api/config" <<EOF
{"defaultStrataUrl":"","localTtsAvailable":false,"neuralTtsAvailable":${NEURAL_AVAILABLE},"staticMode":true}
EOF

echo "Built static Netlify bundle in $DIST_DIR:"
du -sh "$DIST_DIR" "$DIST_DIR/assets"
