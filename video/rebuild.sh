#!/bin/bash
# One command to rebuild the demo with a different narration voice:
#   video/rebuild.sh [edge|clone] [COUNT words]
# Narration script: video/scenes.json. Scene timings follow the voice, so the screen is re-recorded too.
set -e
cd "$(dirname "$0")/.."
ENGINE=${1:-edge}; COUNT=${2:-"Over a hundred"}
(cd video && python3 tts.py --engine "$ENGINE" --count "$COUNT")
node tools/record-v3.mjs
python3 tools/compose-v3.py
