#!/usr/bin/env python3
"""Recording aid: shows Kiro hook events as they happen, read from Kiro's own session log
(~/.kiro/sessions/*/messages.jsonl, ContextualHookInvoked) and the summary line the
test-on-save hook writes ($TMPDIR/page100-hooks.log). Nothing here is simulated."""
import glob, json, os, sys, tempfile, time

start = time.time()
LOG = os.path.join(tempfile.gettempdir(), 'page100-hooks.log')
seen_sess, pos_log = {}, os.path.getsize(LOG) if os.path.exists(LOG) else 0
G, Y, C, M, D, R, B = '\033[32m', '\033[33m', '\033[36m', '\033[35m', '\033[2m', '\033[0m', '\033[1m'
print(f'{M}{B}KIRO HOOKS{R} {D}live from the session log · test results from the hook itself{R}', flush=True)

def sessions():
    files = glob.glob(os.path.expanduser('~/.kiro/sessions/*/sess_*/messages.jsonl'))
    return [f for f in files if os.path.getmtime(f) >= start - 2]

while True:
    for f in sessions():
        p = seen_sess.get(f, 0)
        with open(f, encoding='utf8') as fh:
            fh.seek(p)
            for line in fh:
                try:
                    pl = json.loads(line)['payload']
                except Exception:
                    continue
                if pl.get('type') == 'ContextualHookInvoked':
                    kind = 'run command' if pl.get('hookActionType') == 'runCommand' else 'ask agent'
                    print(f'{Y}⚡ hook{R} {B}{pl.get("name")}{R} {D}({kind}) {pl.get("status")}{R}', flush=True)
                elif pl.get('type') == 'tool_call' and pl.get('toolName') == 'fetch' and pl.get('status') == 'pending':
                    url = (pl.get('args') or {}).get('url', '')
                    print(f'{C}⇣ MCP fetch{R} {D}{url[-70:]}{R}', flush=True)
            seen_sess[f] = fh.tell()
    if os.path.exists(LOG) and os.path.getsize(LOG) > pos_log:
        with open(LOG, encoding='utf8') as fh:
            fh.seek(pos_log)
            for line in fh:
                kv = dict(x.split('=', 1) for x in line.split()[1:] if '=' in x)
                ok = kv.get('fail') == '0'
                col = G if ok else '\033[31m'
                print(f'   {col}{"✔" if ok else "✖"} unit tests {kv.get("pass")}/{kv.get("tests")} pass{R}'
                      f'{"" if ok else f"  {kv.get("fail")} failing"} {D}{kv.get("ms")} ms{R}', flush=True)
            pos_log = fh.tell()
    time.sleep(0.25)
