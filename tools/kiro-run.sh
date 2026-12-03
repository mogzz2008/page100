#!/usr/bin/env bash
# Run one recorded, headless Kiro CLI session for a spec task group.
# Usage: tools/kiro-run.sh <phase-dir> <name> <agent> <prompt-file>
# Writes docs/kiro-sessions/<phase-dir>/<name>.cast (asciinema), .txt (plain text with start/finish)
# and .jsonl (Kiro's own saved session log).
set -euo pipefail
phase=$1; name=$2; agent=$3; promptf=$4
out=docs/kiro-sessions/$phase; mkdir -p "$out"
sessroot="$HOME/.kiro/sessions"
before=$(mktemp); find "$sessroot" -name messages.jsonl > "$before" 2>/dev/null || true
start=$(date -Iseconds)
runner=$(mktemp --suffix=.sh)
cat > "$runner" <<R
printf '\033[1;35m\$ kiro-cli chat --agent $agent --no-interactive\033[0m  \033[2m# $phase · $name\033[0m\r\n'
kiro-cli chat --agent $agent --trust-all-tools --no-interactive "\$(cat $promptf)"
R
asciinema rec -q --overwrite --cols 118 --rows 34 -c "bash $runner" "$out/$name.cast" || true
rm -f "$runner"
finish=$(date -Iseconds)
{ echo "started $start  finished $finish"; echo;
  python3 - "$out/$name.cast" <<'P'
import json,re,sys
lines=open(sys.argv[1]).read().splitlines()[1:]
s=''.join(json.loads(l)[2] for l in lines if l.strip())
s=re.sub(r'\x1b\[[0-9;?]*[A-Za-z]','',s).replace('\r\n','\n').replace('\r','\n')
print(s)
P
} > "$out/$name.txt"
new=$(find "$sessroot" -name messages.jsonl -newer "$before" 2>/dev/null | xargs -r ls -t | head -1)
if [ -n "$new" ]; then cp "$new" "$out/$name.jsonl"; fi
rm -f "$before"
echo "session $name done: $start -> $finish; jsonl=${new:-none}"
