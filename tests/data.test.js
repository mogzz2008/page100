import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { activeAlerts, lineStatus, classifyAlert, cleanAlertText, elevatorOutages, weatherSummary, describeWeather, hnStories, onThisDay, makeFeeds, SUBWAY_LINES } from '../src/data.js';

const fx = (n) => JSON.parse(readFileSync(new URL(`../fixtures/${n}`, import.meta.url)));

test('classifies MTA alert types by severity', () => {
  assert.equal(classifyAlert('Delays').label, 'DELAYS');
  assert.equal(classifyAlert('Part Suspended').label, 'SUSPENDED');
  assert.equal(classifyAlert('Planned - Stops Skipped').label, 'PLANNED WORK');
  assert.equal(classifyAlert('Station Notice').level, 0);
  assert.equal(classifyAlert('Something New').label, 'SERVICE CHANGE');
});

test('activeAlerts filters GTFS-RT by active period and route', () => {
  const now = 1000;
  const raw = { entity: [
    { id: 'a', alert: { active_period: [{ start: 900, end: 1100 }], informed_entity: [{ route_id: 'A' }], header_text: { translation: [{ language: 'en', text: '[A] delays' }] }, 'transit_realtime.mercury_alert': { alert_type: 'Delays' } } },
    { id: 'b', alert: { active_period: [{ start: 2000 }], informed_entity: [{ route_id: 'L' }] } },
    { id: 'c', alert: { active_period: [{ start: 1 }], informed_entity: [{ stop_id: '123' }] } },
  ] };
  const out = activeAlerts(raw, now);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0].routes, ['A']);
  assert.equal(out[0].type, 'Delays');
});

test('lineStatus: worst alert wins, every line group present', () => {
  const st = lineStatus([
    { routes: ['A'], type: 'Planned - Stops Skipped', header: '' },
    { routes: ['C'], type: 'Delays', header: '' },
    { routes: ['GS'], type: 'Delays', header: '' },
  ]);
  assert.equal(st.length, SUBWAY_LINES.length);
  const ace = st.find((s) => s.group.includes('A'));
  assert.equal(ace.status, 'DELAYS');
  assert.equal(ace.alerts[0].label, 'DELAYS');
  assert.equal(st.find((s) => s.group.includes('7')).status, 'GOOD SERVICE');
  assert.equal(st.find((s) => s.group[0] === 'S').status, 'DELAYS');
});

test('captured subway fixture produces a full board', () => {
  const st = lineStatus(activeAlerts(fx('subway-alerts.json')));
  assert.equal(st.length, 11);
  assert.ok(st.some((s) => s.level > 0));
});

test('cleanAlertText strips MTA bullet markup', () => {
  assert.equal(cleanAlertText('Manhattan-bound [A] and [C]  trains'), 'Manhattan-bound A and C trains');
});

test('elevator outages: current only, ADA first', () => {
  const out = elevatorOutages(fx('elevators.json'));
  assert.ok(out.length > 0);
  assert.ok(out.every((o) => o.station && o.kind));
  const firstNonAda = out.findIndex((o) => !o.ada);
  if (firstNonAda >= 0) assert.ok(out.slice(firstNonAda).every((o) => !o.ada));
  assert.equal(elevatorOutages([{ station: 'X', isupcomingoutage: 'Y' }]).length, 0);
});

test('weather summary maps WMO codes and rounds', () => {
  const w = weatherSummary(fx('weather.json'), 'Elmhurst');
  assert.equal(w.place, 'ELMHURST');
  assert.equal(w.days.length, 5);
  assert.ok(Number.isInteger(w.temp));
  assert.deepEqual(describeWeather(95), { label: 'THUNDERSTORM', icon: 'storm' });
  assert.equal(describeWeather(1234).label, 'UNKNOWN');
});

test('HN and history adapters', () => {
  const s = hnStories(fx('hn.json'));
  assert.ok(s.length >= 9);
  assert.ok(s.every((x) => x.title && x.host));
  const h = onThisDay(fx('onthisday.json'));
  assert.ok(h.length > 3);
  for (let i = 1; i < h.length; i++) assert.ok(h[i - 1].year <= h[i].year);
});

test('feeds fall back to fixtures when the network fails, and say so', async () => {
  const fetchImpl = async (url) => {
    if (String(url).startsWith('http')) throw new Error('offline');
    const name = String(url).split('/').pop();
    return { ok: true, json: async () => fx(name) };
  };
  const feeds = makeFeeds({ fetchImpl, fixtureBase: 'fixtures/' });
  const r = await feeds.subway();
  assert.equal(r.live, false);
  assert.match(r.error, /offline/);
  assert.equal(r.data.length, 11);
  const w = await feeds.weather();
  assert.equal(w.live, false);
  assert.equal(w.data.days.length, 5);
});

test('feeds use live data when available and cache it', async () => {
  let calls = 0;
  const fetchImpl = async (url) => { calls++; return { ok: true, json: async () => (String(url).includes('open-meteo') ? fx('weather.json') : {}) }; };
  const feeds = makeFeeds({ fetchImpl });
  const a = await feeds.weather();
  const b = await feeds.weather();
  assert.equal(a.live, true);
  assert.equal(a, b);
  assert.equal(calls, 1);
});
