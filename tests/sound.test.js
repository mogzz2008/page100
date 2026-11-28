import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSound, TONES } from '../src/sound.js';

function fakeCtx() {
  const made = [];
  const node = () => ({ connect(n) { return n; }, start() {}, stop() {}, frequency: {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } });
  return { made, ctx: { state: 'running', currentTime: 0, destination: {}, createOscillator() { made.push('osc'); return node(); }, createGain() { return node(); } } };
}

test('sound is off by default and plays nothing', () => {
  let built = 0;
  const s = createSound({ makeContext: () => { built++; return fakeCtx().ctx; } });
  assert.equal(s.enabled, false);
  assert.equal(s.play('click'), false);
  assert.equal(built, 0, 'no AudioContext before the viewer opts in');
});

test('toggling on builds one context and schedules every note', () => {
  const f = fakeCtx();
  const s = createSound({ makeContext: () => f.ctx });
  assert.equal(s.toggle(), true);
  assert.equal(s.play('found'), true);
  assert.equal(f.made.length, TONES.found.length);
  assert.equal(s.toggle(), false);
  assert.equal(s.play('found'), false);
});

test('unknown tones are ignored', () => {
  const s = createSound({ makeContext: () => fakeCtx().ctx });
  s.toggle();
  assert.equal(s.play('nope'), false);
});
