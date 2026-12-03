import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { activeAlerts, lineStatus, classifyAlert, cleanAlertText, elevatorOutages, elevatorDetours, upcomingOutages, weatherSummary, describeWeather, hnStories, onThisDay, makeFeeds, SUBWAY_LINES, nextAdaStation, stationStatus } from '../src/data.js';
import { normaliseStation, matchStation } from '../src/stations.js';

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

test('elevatorDetours: filters to current ADA elevators only', () => {
  const ene = [
    { station: 'A St', trainno: 'A', equipment: 'EL1', equipmenttype: 'EL', serving: 's1', ADA: 'Y', outagedate: '11/01/2026 10:00:00 AM', estimatedreturntoservice: '11/02/2026 06:00:00 AM', reason: 'Repair', isupcomingoutage: 'N', ismaintenanceoutage: 'N' },
    { station: 'B St', trainno: 'B', equipment: 'EL2', equipmenttype: 'EL', serving: 's2', ADA: 'Y', outagedate: '11/01/2026 10:00:00 AM', estimatedreturntoservice: '11/02/2026 06:00:00 AM', reason: 'Repair', isupcomingoutage: 'Y', ismaintenanceoutage: 'N' },
    { station: 'C St', trainno: 'C', equipment: 'EL3', equipmenttype: 'EL', serving: 's3', ADA: 'N', outagedate: '11/01/2026 10:00:00 AM', estimatedreturntoservice: '11/02/2026 06:00:00 AM', reason: 'Repair', isupcomingoutage: 'N', ismaintenanceoutage: 'N' },
    { station: 'D St', trainno: 'D', equipment: 'ES4', equipmenttype: 'ES', serving: 's4', ADA: 'Y', outagedate: '11/01/2026 10:00:00 AM', estimatedreturntoservice: '11/02/2026 06:00:00 AM', reason: 'Repair', isupcomingoutage: 'N', ismaintenanceoutage: 'N' },
  ];
  const out = elevatorDetours(ene, []);
  assert.equal(out.length, 1);
  assert.equal(out[0].station, 'A St');
  assert.equal(out[0].hasEquipRecord, false);
  assert.equal(out[0].altRoute, '');
});

test('elevatorDetours: joins on equipment/equipmentno and returns altRoute', () => {
  const ene = [
    { station: 'Z St', trainno: '1', equipment: 'EL99', equipmenttype: 'EL', serving: 'platform', ADA: 'Y', outagedate: '11/01/2026 10:00:00 AM', estimatedreturntoservice: '11/02/2026 06:00:00 AM', reason: 'Inspection', isupcomingoutage: 'N', ismaintenanceoutage: 'N' },
    { station: 'A St', trainno: '2', equipment: 'EL88', equipmenttype: 'EL', serving: 'street', ADA: 'Y', outagedate: '11/01/2026 10:00:00 AM', estimatedreturntoservice: '11/02/2026 06:00:00 AM', reason: 'Inspection', isupcomingoutage: 'N', ismaintenanceoutage: 'N' },
  ];
  const eq = [
    { equipmentno: 'EL99', shortdescription: 'Platform', alternativeroute: 'Take bus M1.', nextadanorth: '10, 1', nextadasouth: '20, 1' },
    { equipmentno: 'EL88', shortdescription: 'Street', alternativeroute: '', nextadanorth: '', nextadasouth: '' },
  ];
  const out = elevatorDetours(ene, eq);
  assert.equal(out.length, 2);
  assert.equal(out[0].station, 'A St');
  assert.equal(out[0].hasEquipRecord, true);
  assert.equal(out[0].altRoute, '');
  assert.equal(out[1].station, 'Z St');
  assert.equal(out[1].altRoute, 'Take bus M1.');
  assert.equal(out[1].nextNorth, '49 St (1)'); // station id 10 named from src/stations.js
  assert.equal(out[1].nextSouth, nextAdaStation('20, 1'));
  assert.equal(out[1].shortDesc, 'Platform');
});

test('elevatorDetours: sorts by station alphabetically', () => {
  const make = (station, eq) => ({ station, trainno: 'A', equipment: eq, equipmenttype: 'EL', serving: 's', ADA: 'Y', outagedate: '', estimatedreturntoservice: '', reason: '', isupcomingoutage: 'N', ismaintenanceoutage: 'N' });
  const ene = [make('Zebra St', 'EL3'), make('Apple St', 'EL1'), make('Mango St', 'EL2')];
  const out = elevatorDetours(ene, []);
  assert.deepEqual(out.map((o) => o.station), ['Apple St', 'Mango St', 'Zebra St']);
});

test('elevatorDetours: returns empty array for empty or nil input', () => {
  assert.deepEqual(elevatorDetours([], []), []);
  assert.deepEqual(elevatorDetours(null, null), []);
  assert.deepEqual(elevatorDetours(undefined, undefined), []);
});

test('elevatorDetours: loads detours.json fixture without throwing', () => {
  const f = fx('detours.json');
  const out = elevatorDetours(f.ene, f.eq);
  assert.ok(Array.isArray(out));
  assert.ok(out.length > 0);
  for (const d of out) {
    assert.ok(d.station, 'station present');
    assert.ok(d.equipment, 'equipment present');
    assert.equal(typeof d.hasEquipRecord, 'boolean');
  }
  const el123 = out.find((d) => d.equipment === 'EL123');
  assert.ok(el123, 'EL123 record present');
  assert.equal(el123.hasEquipRecord, true);
  assert.ok(el123.altRoute.length > 0, 'EL123 has non-empty altRoute');
  const el230 = out.find((d) => d.equipment === 'EL230');
  assert.ok(el230, 'EL230 record present');
  assert.equal(el230.hasEquipRecord, false);
});

test('upcomingOutages: filters to ADA=Y and EL only', () => {
  const raw = [
    { station: 'A St', trainno: 'A', equipment: 'EL1', equipmenttype: 'EL', serving: 's', ADA: 'Y', outagedate: '12/10/2026 10:00:00 PM', estimatedreturntoservice: '12/11/2026 06:00:00 AM', reason: 'Inspection', isupcomingoutage: 'Y', ismaintenanceoutage: 'N' },
    { station: 'B St', trainno: 'B', equipment: 'ES2', equipmenttype: 'ES', serving: 's', ADA: 'Y', outagedate: '12/09/2026 10:00:00 PM', estimatedreturntoservice: '12/10/2026 06:00:00 AM', reason: 'Inspection', isupcomingoutage: 'Y', ismaintenanceoutage: 'N' },
    { station: 'C St', trainno: 'C', equipment: 'EL3', equipmenttype: 'EL', serving: 's', ADA: 'N', outagedate: '12/09/2026 10:00:00 PM', estimatedreturntoservice: '12/10/2026 06:00:00 AM', reason: 'Inspection', isupcomingoutage: 'Y', ismaintenanceoutage: 'N' },
  ];
  const out = upcomingOutages(raw);
  assert.equal(out.length, 1);
  assert.equal(out[0].station, 'A St');
  assert.equal(out[0].start, '12/10/2026 10:00:00 PM');
});

test('upcomingOutages: sorts by outagedate ascending', () => {
  const make = (station, date) => ({ station, trainno: 'A', equipment: 'EL1', equipmenttype: 'EL', serving: 's', ADA: 'Y', outagedate: date, estimatedreturntoservice: '', reason: '', isupcomingoutage: 'Y', ismaintenanceoutage: 'N' });
  const raw = [
    make('Z St', '12/15/2026 10:00:00 PM'),
    make('A St', '12/09/2026 10:00:00 PM'),
    make('M St', '12/12/2026 10:00:00 PM'),
  ];
  const out = upcomingOutages(raw);
  assert.deepEqual(out.map((o) => o.station), ['A St', 'M St', 'Z St']);
});

test('upcomingOutages: returns empty array for empty or nil input', () => {
  assert.deepEqual(upcomingOutages([]), []);
  assert.deepEqual(upcomingOutages(null), []);
  assert.deepEqual(upcomingOutages(undefined), []);
});

test('upcomingOutages: loads upcoming.json fixture without throwing', () => {
  const raw = fx('upcoming.json');
  const out = upcomingOutages(raw);
  assert.ok(Array.isArray(out));
  assert.ok(out.length > 0);
  for (const o of out) {
    assert.ok(o.station, 'station present');
    assert.ok(o.start, 'start present');
    assert.ok(o.reason, 'reason present');
  }
  for (let i = 1; i < out.length; i++) {
    assert.ok(new Date(out[i].start) >= new Date(out[i - 1].start), `entry ${i} not in ascending order`);
  }
});

test('nextAdaStation: names the next accessible station from the real feed values', () => {
  assert.equal(nextAdaStation('387, 4'), '170 St (4)');            // 161 St-Yankee Stadium, live feed
  assert.equal(nextAdaStation('143, A'), 'Inwood-207 St (A)');     // 175 St fixture record
  assert.equal(nextAdaStation('15, N, Q, R, W / 167, B, D, F / 229, M'), '14 St-Union Sq (N/Q/R/W) +2');
  assert.equal(nextAdaStation('99999, Z'), '99999, Z');            // unknown id: keep what the feed said
  assert.equal(nextAdaStation(''), '');
  assert.equal(nextAdaStation(undefined), '');
});

test('upcomingOutages: a trailing "/" in the feed\'s line list is dropped', () => {
  // 14 St-Union Sq in the live planned-outage feed on Nov 28, 2026 had trainno "L/N/Q/R/W/".
  const rec = { ...fx('upcoming.json')[0], station: '14 St-Union Sq', trainno: 'L/N/Q/R/W/' };
  assert.equal(upcomingOutages([rec])[0].lines, 'L/N/Q/R/W');
});

// ---- Task A1: normaliseStation and matchStation ----

const { eq: stationEq, ene } = JSON.parse(readFileSync(new URL('../fixtures/station-check.json', import.meta.url), 'utf8'));

// Minimal inline equipment set covering the test cases from tasks.md
const matchEq = [
  ...stationEq,
  { station: '34 St-Herald Sq', equipmentno: 'EL200', equipmenttype: 'EL', ADA: 'Y', isactive: 'Y', serving: 'Street', shortdescription: '', alternativeroute: '', nextadanorth: '', nextadasouth: '' },
  { station: '74 St-Broadway', equipmentno: 'EL201', equipmenttype: 'EL', ADA: 'Y', isactive: 'Y', serving: 'Street', shortdescription: '', alternativeroute: '', nextadanorth: '', nextadasouth: '' },
];

test('normaliseStation expands abbreviations and strips punctuation', () => {
  assert.equal(normaliseStation('74 Street Broadway'), '74 street broadway');
  assert.equal(normaliseStation('Herald Sq'), 'herald square');
  assert.equal(normaliseStation('W 4 St-Wash Sq'), 'w 4 street wash square');
  assert.equal(normaliseStation('Jackson Hts-Roosevelt Av'), 'jackson hts roosevelt avenue');
});

test('matchStation: stage 1 token-subset matching', () => {
  const matches = matchStation('jackson hts', matchEq);
  assert.ok(matches.some((m) => m === 'Jackson Hts-Roosevelt Av'), `expected Jackson Hts-Roosevelt Av, got ${JSON.stringify(matches)}`);
  const herald = matchStation('herald sq', matchEq);
  assert.ok(herald.some((m) => m.includes('Herald Sq') || m.includes('Herald Square')), `expected Herald Sq match, got ${JSON.stringify(herald)}`);
  const broadway74 = matchStation('74 street broadway', matchEq);
  assert.ok(broadway74.some((m) => m.includes('74 St')), `expected 74 St-Broadway, got ${JSON.stringify(broadway74)}`);
});

test('matchStation: no match returns empty array', () => {
  assert.deepEqual(matchStation('xyz notastation', matchEq), []);
  assert.deepEqual(matchStation('', matchEq), []);
  assert.deepEqual(matchStation('anything', []), []);
});

// ---- Task A2: stationStatus adapter ----

test('stationStatus: LIFT OUT when ADA elevator has current outage', () => {
  const result = stationStatus('34 St-Penn Station', ene, stationEq);
  assert.equal(result.verdict, 'LIFT OUT');
  assert.ok(result.equipments.length > 0, 'should have equipment records');
  assert.ok(result.equipments.some((e) => e.status === 'OUT'), 'at least one OUT');
  assert.equal(result.stationName, '34 St-Penn Station');
});

test('stationStatus: STEP-FREE NOW when all ADA elevators are in service', () => {
  const result = stationStatus('1 Av', ene, stationEq);
  assert.equal(result.verdict, 'STEP-FREE NOW');
  assert.ok(result.equipments.every((e) => e.status === 'OK'), 'all OK');
});

test('stationStatus: STEP-FREE NOW when only planned outages (no current ADA out)', () => {
  const result = stationStatus('Jackson Hts-Roosevelt Av', ene, stationEq);
  assert.equal(result.verdict, 'STEP-FREE NOW');
  assert.ok(result.equipments.some((e) => e.status === 'PLANNED'), 'at least one PLANNED');
});

test('stationStatus: NO LIFTS LISTED for unknown station', () => {
  const result = stationStatus('nonexistent station', ene, stationEq);
  assert.equal(result.verdict, 'NO LIFTS LISTED');
  assert.deepEqual(result.equipments, []);
});

test('stationStatus: all OK when ENE feed is empty', () => {
  const result = stationStatus('1 Av', [], stationEq);
  assert.equal(result.verdict, 'STEP-FREE NOW');
  assert.ok(result.equipments.every((e) => e.status === 'OK'), 'all OK');
});
