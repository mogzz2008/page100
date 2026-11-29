// Run by the "Unit tests on save" Kiro hook. Runs the unit suite, prints the result,
// and appends a one-line summary to $TMPDIR/page100-hooks.log so a terminal can watch hooks fire.
import { spawnSync } from 'node:child_process';
import { appendFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const files = readdirSync('tests').filter((f) => f.endsWith('.test.js')).map((f) => join('tests', f));
const t0 = Date.now();
const r = spawnSync(process.execPath, ['--test', ...files], { encoding: 'utf8' });
const out = `${r.stdout || ''}${r.stderr || ''}`;
process.stdout.write(out);
const num = (k) => Number((out.match(new RegExp(`^ℹ ${k} (\\d+)`, 'm')) || [])[1] || 0);
const line = `${new Date().toISOString()} hook="Unit tests on save" tests=${num('tests')} pass=${num('pass')} fail=${num('fail')} ms=${Date.now() - t0}\n`;
try { appendFileSync(join(tmpdir(), 'page100-hooks.log'), line); } catch { /* the log is optional */ }
process.exit(r.status ?? 1);
