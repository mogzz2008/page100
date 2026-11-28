// Tiny Web Audio voice for the set: remote clicks, the page-search tick, and the "page found" chime.
// Muted by default; nothing touches the AudioContext until the viewer turns sound on.
export const TONES = {
  click: [{ f: 1800, t: 0, d: 0.025, type: 'square', g: 0.05 }],
  tick: [{ f: 620, t: 0, d: 0.012, type: 'square', g: 0.025 }],
  found: [{ f: 880, t: 0, d: 0.09, type: 'sine', g: 0.08 }, { f: 1320, t: 0.09, d: 0.14, type: 'sine', g: 0.07 }],
  error: [{ f: 220, t: 0, d: 0.18, type: 'sawtooth', g: 0.05 }],
};

export function createSound({ makeContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)() } = {}) {
  let ctx = null;
  let enabled = false;
  const played = [];
  return {
    get enabled() { return enabled; },
    played,
    toggle() { enabled = !enabled; if (enabled && !ctx) { try { ctx = makeContext(); } catch { ctx = null; } } if (ctx?.state === 'suspended') ctx.resume(); return enabled; },
    play(name) {
      const notes = TONES[name];
      if (!enabled || !notes) return false;
      played.push(name);
      if (!ctx) return true;
      const now = ctx.currentTime;
      for (const n of notes) {
        const osc = ctx.createOscillator(); const gain = ctx.createGain();
        osc.type = n.type; osc.frequency.value = n.f;
        gain.gain.setValueAtTime(0, now + n.t);
        gain.gain.linearRampToValueAtTime(n.g, now + n.t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + n.t); osc.stop(now + n.t + n.d + 0.02);
      }
      return true;
    },
  };
}
