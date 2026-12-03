// Rebuild fixtures/station-check.json as a verbatim, trimmed copy of the live MTA ENE feeds
// (Requirement 5.2): every equipment record and outage record for the listed stations, unchanged.
// Usage: node tools/build-station-fixture.mjs
import { writeFileSync } from 'node:fs';
const BASE = 'https://api-endpoint.mta.info/Dataservice/mtagtfsfeeds/nyct%2F';
const STATIONS = ['34 St-Penn Station', '1 Av', 'Jackson Hts-Roosevelt Av'];
const get = async (f) => (await fetch(BASE + f)).json();
const [eqAll, eneAll] = await Promise.all([get('nyct_ene_equipments.json'), get('nyct_ene.json')]);
const eq = eqAll.filter((r) => STATIONS.includes(r.station) && r.equipmenttype === 'EL');
const ids = new Set(eq.map((r) => r.equipmentno));
const ene = eneAll.filter((r) => ids.has(r.equipment));
writeFileSync('fixtures/station-check.json', JSON.stringify({ eq, ene }, null, 2) + '\n');
for (const s of STATIONS) {
  const mine = eq.filter((r) => r.station === s).map((r) => r.equipmentno);
  const out = ene.filter((r) => mine.includes(r.equipment));
  console.log(s, 'lifts', mine.length, 'current', out.filter((r) => r.isupcomingoutage === 'N').map((r) => r.equipment).join(','), 'planned', out.filter((r) => r.isupcomingoutage === 'Y').length);
}
