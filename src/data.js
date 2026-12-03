import { STATION_NAMES } from './stations.js';
// Live feeds for the magazine. Every adapter is pure (raw JSON in, page-ready data out),
// so tests run against captured fixtures, and the app falls back to the same fixtures offline.

export const SOURCES = {
  hnTop: 'https://hacker-news.firebaseio.com/v0/topstories.json',
  hnItem: (id) => `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
  subwayAlerts: 'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/camsys%2Fsubway-alerts.json',
  elevators: 'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/nyct%2Fnyct_ene.json',
  elevatorEquipments: 'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/nyct%2Fnyct_ene_equipments.json',
  elevatorUpcoming: 'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/nyct%2Fnyct_ene_upcoming.json',
  weather: (lat, lon) => 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon
    + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
    + '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=5',
  geocode: (q) => `https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=${encodeURIComponent(q)}`,
  onThisDay: (m, d) => `https://en.wikipedia.org/api/rest_v1/feed/onthisday/selected/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`,
};

export const SUBWAY_LINES = [
  ['1', '2', '3'], ['4', '5', '6'], ['7'], ['A', 'C', 'E'], ['B', 'D', 'F', 'M'],
  ['G'], ['J', 'Z'], ['L'], ['N', 'Q', 'R', 'W'], ['S'], ['SI'],
];

const SEVERITY = [
  [/suspend|no trains|not running|part suspended/i, 4, 'SUSPENDED'],
  [/delay/i, 3, 'DELAYS'],
  [/reroute|detour/i, 3, 'REROUTED'],
  [/slow/i, 2, 'SLOW SPEEDS'],
  [/planned|skip|express to local|local to express|weekend|weekday|late night/i, 1, 'PLANNED WORK'],
  [/notice|elevator|station/i, 0, 'GOOD SERVICE'],
];

export function classifyAlert(type, header = '') {
  const s = `${type} ${type ? '' : header}`;
  for (const [re, level, label] of SEVERITY) if (re.test(s)) return { level, label };
  return { level: 1, label: 'SERVICE CHANGE' };
}

/** Collapse GTFS-RT JSON (or our trimmed fixture) into alerts active at `now` (seconds). */
export function activeAlerts(raw, now = Date.now() / 1000) {
  if (raw && Array.isArray(raw.alerts)) return raw.alerts;
  const out = [];
  for (const e of raw?.entity || []) {
    const al = e.alert;
    if (!al) continue;
    const periods = al.active_period || [];
    const live = periods.length === 0 || periods.some((p) => (p.start || 0) <= now && (!p.end || p.end >= now));
    if (!live) continue;
    const routes = [...new Set((al.informed_entity || []).map((i) => i.route_id).filter(Boolean))].sort();
    if (!routes.length) continue;
    const header = (al.header_text?.translation || []).find((t) => t.language === 'en')?.text || '';
    const type = al['transit_realtime.mercury_alert']?.alert_type || '';
    out.push({ id: e.id, routes, type, header, start: Math.min(...periods.map((p) => p.start || now)) });
  }
  return out;
}

/** One status row per line group, worst alert wins, like the board in every station. */
export function lineStatus(alerts) {
  return SUBWAY_LINES.map((group) => {
    let worst = { level: -1, label: 'GOOD SERVICE' };
    const mine = [];
    for (const a of alerts) {
      if (!a.routes.some((r) => group.includes(r) || (group.includes('S') && /^(GS|FS|H)$/.test(r)))) continue;
      const c = classifyAlert(a.type, a.header);
      mine.push({ ...a, ...c });
      if (c.level > worst.level) worst = c;
    }
    if (worst.level <= 0) worst = { level: 0, label: 'GOOD SERVICE' };
    mine.sort((a, b) => b.level - a.level);
    return { group, status: worst.label, level: worst.level, alerts: mine };
  });
}

/** Strip the MTA's [A] bullet markup to plain teletext text: "[A] trains" -> "A trains". */
export function cleanAlertText(text) {
  return String(text || '').replace(/\[([A-Z0-9]{1,2})\]/g, '$1').replace(/\s+/g, ' ').trim();
}

/**
 * The equipment feed gives the next accessible station as "<station id>, <lines>", sometimes several
 * joined by " / " ("15, N, Q, R, W / 167, B, D, F"). Name the first one ("14 St-Union Sq (N/Q/R/W)"),
 * add "+N" for the rest, and keep the raw value if the id is unknown.
 */
export function nextAdaStation(v) {
  const stops = [];
  for (const seg of String(v ?? '').split('/')) {
    const m = /^\s*(\d+)\s*,?\s*(.*)$/.exec(seg);
    if (m) stops.push({ id: Number(m[1]), lines: m[2].split(',').map((x) => x.trim()).filter(Boolean) });
    else if (stops.length) stops[stops.length - 1].lines.push(...seg.split(',').map((x) => x.trim()).filter(Boolean));
  }
  if (!stops.length || !STATION_NAMES[stops[0].id]) return String(v ?? '').trim();
  const first = `${STATION_NAMES[stops[0].id]}${stops[0].lines.length ? ` (${stops[0].lines.join('/')})` : ''}`;
  return stops.length > 1 ? `${first} +${stops.length - 1}` : first;
}

/**
 * Current ADA elevator detours. Joins the ENE feed (filtered to current, ADA, EL) with
 * the equipments directory to pick up alternativeroute, nextadanorth, nextadasouth, etc.
 * Returns array sorted alphabetically by station.
 */
export function elevatorDetours(eneRaw, equipmentsRaw) {
  if (!eneRaw || !eneRaw.length) return [];
  const eqMap = new Map();
  for (const r of (equipmentsRaw || [])) {
    if (r.equipmentno) eqMap.set(r.equipmentno, r);
  }

  return (eneRaw)
    .filter((o) => o.isupcomingoutage === 'N' && o.ADA === 'Y' && o.equipmenttype === 'EL')
    .map((o) => {
      const eq = eqMap.get(o.equipment);
      return {
        station:        o.station,
        lines:          (o.trainno || '').replace(/\/+$/, ''), // the feed sometimes ends the list with '/'
        equipment:      o.equipment,
        serving:        o.serving,
        back:           o.estimatedreturntoservice,
        reason:         o.reason,
        altRoute:       eq?.alternativeroute ?? '',
        nextNorth:      nextAdaStation(eq?.nextadanorth),
        nextSouth:      nextAdaStation(eq?.nextadasouth),
        shortDesc:      eq?.shortdescription ?? '',
        hasEquipRecord: eq !== undefined,
      };
    })
    .sort((a, b) => a.station.localeCompare(b.station));
}

/**
 * Upcoming ADA elevator outages. Filters to ADA=Y, EL, sorts by outagedate ascending.
 */
export function upcomingOutages(upcomingRaw) {
  if (!upcomingRaw || !upcomingRaw.length) return [];
  return (upcomingRaw)
    .filter((o) => o.ADA === 'Y' && o.equipmenttype === 'EL')
    .map((o) => ({
      station:   o.station,
      lines:     (o.trainno || '').replace(/\/+$/, ''),
      equipment: o.equipment,
      serving:   o.serving,
      start:     o.outagedate,
      back:      o.estimatedreturntoservice,
      reason:    o.reason,
    }))
    .sort((a, b) => {
      // Parse "MM/DD/YYYY HH:MM:SS AM/PM" for comparison
      const parse = (s) => s ? new Date(s).getTime() : 0;
      return parse(a.start) - parse(b.start);
    });
}

export function elevatorOutages(raw) {
  return (raw || [])
    .filter((o) => o.isupcomingoutage !== 'Y')
    .map((o) => ({
      station: o.station,
      lines: (o.trainno || '').replace(/\/+$/, ''),
      kind: o.equipmenttype === 'ES' ? 'ESCALATOR' : 'ELEVATOR',
      ada: o.ADA === 'Y',
      reason: o.reason,
      since: o.outagedate,
      back: o.estimatedreturntoservice,
      serving: o.serving,
    }))
    .sort((a, b) => Number(b.ada) - Number(a.ada) || a.station.localeCompare(b.station));
}

const WMO = new Map([
  [0, ['CLEAR', 'sun']], [1, ['MAINLY CLEAR', 'sun']], [2, ['PARTLY CLOUDY', 'partly']], [3, ['OVERCAST', 'cloud']],
  [45, ['FOG', 'fog']], [48, ['RIME FOG', 'fog']], [51, ['LIGHT DRIZZLE', 'rain']], [53, ['DRIZZLE', 'rain']],
  [55, ['HEAVY DRIZZLE', 'rain']], [56, ['FREEZING DRIZZLE', 'rain']], [57, ['FREEZING DRIZZLE', 'rain']],
  [61, ['LIGHT RAIN', 'rain']], [63, ['RAIN', 'rain']], [65, ['HEAVY RAIN', 'rain']], [66, ['FREEZING RAIN', 'rain']],
  [67, ['FREEZING RAIN', 'rain']], [71, ['LIGHT SNOW', 'snow']], [73, ['SNOW', 'snow']], [75, ['HEAVY SNOW', 'snow']],
  [77, ['SNOW GRAINS', 'snow']], [80, ['SHOWERS', 'rain']], [81, ['SHOWERS', 'rain']], [82, ['VIOLENT SHOWERS', 'rain']],
  [85, ['SNOW SHOWERS', 'snow']], [86, ['SNOW SHOWERS', 'snow']], [95, ['THUNDERSTORM', 'storm']],
  [96, ['THUNDER + HAIL', 'storm']], [99, ['THUNDER + HAIL', 'storm']],
]);

export function describeWeather(code) {
  const [label, icon] = WMO.get(Number(code)) || ['UNKNOWN', 'cloud'];
  return { label, icon };
}

export function weatherSummary(raw, place = 'NEW YORK') {
  const cur = raw?.current || {};
  const d = raw?.daily || {};
  const days = (d.time || []).map((t, i) => ({
    date: t,
    hi: Math.round(d.temperature_2m_max?.[i]),
    lo: Math.round(d.temperature_2m_min?.[i]),
    rain: d.precipitation_probability_max?.[i] ?? null,
    ...describeWeather(d.weather_code?.[i]),
  }));
  return {
    place: String(place).toUpperCase(),
    temp: Math.round(cur.temperature_2m),
    feels: Math.round(cur.apparent_temperature),
    humidity: cur.relative_humidity_2m,
    wind: Math.round(cur.wind_speed_10m),
    isDay: cur.is_day !== 0,
    ...describeWeather(cur.weather_code),
    days,
  };
}

export function hnStories(items) {
  return (items || []).filter((s) => s && s.title).map((s) => ({
    id: s.id,
    title: s.title,
    score: s.score ?? 0,
    by: s.by ?? '',
    comments: s.descendants ?? 0,
    host: s.url ? new URL(s.url).hostname.replace(/^www\./, '') : 'news.ycombinator.com',
  }));
}

export function onThisDay(raw) {
  return (raw?.selected || []).map((e) => ({ year: e.year, text: e.text })).sort((a, b) => a.year - b.year);
}

/**
 * Per-station step-free status. Joins the equipment directory with the ENE outage feed
 * to determine the operational state of every lift and escalator at a station.
 *
 * Returns { stationName, equipments[], verdict, detourSubpageIndex }
 *   verdict: 'NO LIFTS LISTED' | 'LIFT OUT' | 'STEP-FREE NOW'
 *   detourSubpageIndex: 0-based index into detourPages() for this station, or -1
 */
export function stationStatus(stationName, eneRaw, equipmentsRaw) {
  // Collect active equipment records for this station
  const eq = (equipmentsRaw || []).filter(
    (r) => r.station === stationName && r.isactive === 'Y',
  );

  if (eq.length === 0) {
    return { stationName, equipments: [], verdict: 'NO LIFTS LISTED', detourSubpageIndex: -1 };
  }

  // Build outage index keyed by equipment number
  const outageMap = new Map();
  for (const o of (eneRaw || [])) {
    if (!outageMap.has(o.equipment)) outageMap.set(o.equipment, []);
    outageMap.get(o.equipment).push(o);
  }

  // Determine status per equipment record
  const equipments = eq.map((r) => {
    const outages = outageMap.get(r.equipmentno) || [];
    const current = outages.find((o) => o.isupcomingoutage === 'N');
    const planned = outages
      .filter((o) => o.isupcomingoutage === 'Y')
      .sort((a, b) => new Date(a.outagedate) - new Date(b.outagedate));

    let status, outage;
    if (current) {
      status = 'OUT';
      outage = current;
    } else if (planned.length > 0) {
      status = 'PLANNED';
      outage = planned[0];
    } else {
      status = 'OK';
      outage = null;
    }

    return {
      equipmentno:      r.equipmentno,
      equipmenttype:    r.equipmenttype,
      ada:              r.ADA === 'Y',
      serving:          r.serving,
      shortdescription: r.shortdescription,
      status,
      outage,
      alternativeroute: r.alternativeroute || '',
      nextadanorth:     r.nextadanorth || '',
      nextadasouth:     r.nextadasouth || '',
    };
  });

  // Sort: OUT, then PLANNED, then in service; within that ADA elevators, non-ADA elevators, escalators; then equipmentno
  equipments.sort((a, b) => {
    const typeRank = (e) => {
      if (e.equipmenttype === 'EL' && e.ada) return 0;
      if (e.equipmenttype === 'EL') return 1;
      return 2; // ES
    };
    // What the rider needs first: lifts out now, then planned closures, then the rest.
    const statusRank = (e) => ({ OUT: 0, PLANNED: 1 }[e.status] ?? 2);
    const sr = statusRank(a) - statusRank(b);
    if (sr !== 0) return sr;
    const tr = typeRank(a) - typeRank(b);
    if (tr !== 0) return tr;
    return a.equipmentno.localeCompare(b.equipmentno);
  });

  // Verdict: any ADA elevator currently OUT → LIFT OUT
  const adaElevators = equipments.filter((e) => e.equipmenttype === 'EL' && e.ada);
  const verdict = adaElevators.some((e) => e.status === 'OUT') ? 'LIFT OUT' : 'STEP-FREE NOW';

  // detourSubpageIndex: find this station's first detour in the elevatorDetours() result
  const detours = elevatorDetours(eneRaw || [], equipmentsRaw || []);
  const idx = detours.findIndex((d) => d.station === stationName);
  const detourSubpageIndex = idx; // already 0-based; -1 when not found

  return { stationName, equipments, verdict, detourSubpageIndex };
}

async function getJSON(url, fetchImpl, timeoutMs) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetchImpl(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(`${r.status} for ${url}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

/**
 * Live-with-fallback loader. Returns { data, live, error } so every page can show
 * whether it is on air (LIVE) or a recorded transmission (FIXTURE).
 */
export function makeFeeds({ fetchImpl = globalThis.fetch?.bind(globalThis), fixtureBase = './fixtures/', timeoutMs = 6000 } = {}) {
  const cache = new Map();
  const fixture = (name) => getJSON(fixtureBase + name, fetchImpl, timeoutMs);
  async function load(key, liveFn, fixtureName, adapt) {
    if (cache.has(key)) return cache.get(key);
    const p = (async () => {
      try {
        return { data: adapt(await liveFn()), live: true };
      } catch (error) {
        return { data: adapt(await fixture(fixtureName)), live: false, error: String(error?.message || error) };
      }
    })();
    cache.set(key, p);
    return p;
  }
  return {
    clear() { cache.clear(); },
    news: () => load('news', async () => {
      const ids = (await getJSON(SOURCES.hnTop, fetchImpl, timeoutMs)).slice(0, 18);
      return Promise.all(ids.map((id) => getJSON(SOURCES.hnItem(id), fetchImpl, timeoutMs)));
    }, 'hn.json', hnStories),
    subway: () => load('subway', () => getJSON(SOURCES.subwayAlerts, fetchImpl, timeoutMs), 'subway-alerts.json',
      (raw) => lineStatus(activeAlerts(raw))),
    elevators: () => load('elevators', () => getJSON(SOURCES.elevators, fetchImpl, timeoutMs), 'elevators.json', elevatorOutages),
    weather: (place = { name: 'Elmhurst, NY', lat: 40.7365, lon: -73.8783 }) => load(`weather:${place.name}`,
      () => getJSON(SOURCES.weather(place.lat, place.lon), fetchImpl, timeoutMs), 'weather.json',
      (raw) => weatherSummary(raw, place.name.split(',')[0])),
    geocode: async (q) => {
      const r = await getJSON(SOURCES.geocode(q), fetchImpl, timeoutMs);
      const g = r?.results?.[0];
      if (!g) throw new Error(`No place called "${q}"`);
      return { name: `${g.name}${g.admin1 ? ', ' + g.admin1 : ''}`, lat: g.latitude, lon: g.longitude };
    },
    history: (date = new Date()) => load(`otd:${date.getMonth() + 1}-${date.getDate()}`,
      () => getJSON(SOURCES.onThisDay(date.getMonth() + 1, date.getDate()), fetchImpl, timeoutMs), 'onthisday.json', onThisDay),
    detours: () => load('detours', async () => {
      const [ene, eq] = await Promise.all([
        getJSON(SOURCES.elevators, fetchImpl, timeoutMs),
        getJSON(SOURCES.elevatorEquipments, fetchImpl, timeoutMs),
      ]);
      return { ene, eq };
    }, 'detours.json', ({ ene, eq }) => elevatorDetours(ene, eq)),
    upcoming: () => load('upcoming', () => getJSON(SOURCES.elevatorUpcoming, fetchImpl, timeoutMs), 'upcoming.json', upcomingOutages),
    stationCheck: () => load('stationCheck', async () => {
      const [ene, eq] = await Promise.all([
        getJSON(SOURCES.elevators, fetchImpl, timeoutMs),
        getJSON(SOURCES.elevatorEquipments, fetchImpl, timeoutMs),
      ]);
      return { ene, eq };
    }, 'station-check.json', ({ ene, eq }) => ({ ene, eq })),
  };
}
