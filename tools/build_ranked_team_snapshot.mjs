import {createReadStream} from 'node:fs';
import {readdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {createGunzip} from 'node:zlib';
import {characterVariants} from '../src/data.js';
import {characterIdForCode} from '../src/officialCharacterCodes.js';
import {seasonState} from '../src/seasonState.js';
import {createTrendAccumulator, TREND_TIERS} from './lib/meta_trends.mjs';

const [directory, output = 'src/rankedTeamSnapshot.json'] = process.argv.slice(2);
if (!directory || seasonState.phase !== 'ranked') throw new Error('Specify an archive directory and a ranked season.');
const day = 86400000;
const start = Date.parse(seasonState.phaseStartedAt);
const now = Date.now();
const files = (await readdir(directory)).filter(name => {
  const date = name.match(/^matches-(\d{4}-\d{2}-\d{2})-.+\.jsonl\.gz$/)?.[1];
  return date && Date.parse(date) + day >= start && Date.parse(date) <= now;
}).sort();
const variants = Map.groupBy(characterVariants, c => c.characterId);
const ids = new Set(characterVariants.map(c => c.variantId));
async function* rows() {
  for (const file of files) {
    const stream = createReadStream(join(directory, file));
    const unzip = createGunzip();
    stream.on('error', error => unzip.destroy(error));
    for await (const line of createInterface({input:stream.pipe(unzip), crlfDelay: Infinity})) {
      if (!line.trim()) continue;
      const row = JSON.parse(line);
      if (Number(row.seasonId) === seasonState.seasonId && Number(row.matchingMode) === 3) yield row;
    }
  }
}

const weaponCounts = new Map();
for await (const row of rows()) {
  for (const player of row.players ?? []) {
    const choices = variants.get(characterIdForCode(player.character));
    if (choices?.length !== 1 || choices[0].weapon === 'flex' || player.weapon == null) continue;
    const counts = weaponCounts.get(String(player.weapon)) ?? new Map();
    const weapon = choices[0].weapon;
    counts.set(weapon, (counts.get(weapon) ?? 0) + 1);
    weaponCounts.set(String(player.weapon), counts);
  }
}
const weapons = new Map();
for (const [code, counts] of weaponCounts) {
  const [best, second] = [...counts].sort((a,b) => b[1]-a[1]);
  if (!second || best[1] >= second[1] * 3) weapons.set(code, best[0]);
}
function variantId(player) {
  const id = characterIdForCode(player.character);
  const choices = variants.get(id);
  if (choices?.length === 1) return choices[0].variantId;
  const weapon = (id === 'sho' ? {15:'dagger',19:'spear'}[player.weapon] : null) ?? weapons.get(String(player.weapon));
  return choices?.find(choice => choice.weapon === weapon)?.variantId;
}

const buckets = Object.fromEntries(['all', ...TREND_TIERS].map(id => [id, {teams:0, top3:0, trios:new Map()}]));
const trends = createTrendAccumulator({asOf: new Date(now).toISOString()});
const seen = new Set();
const earliest = Math.max(start, now - 14 * day);
let latest = 0, unmapped = 0, eligible = 0;
for await (const row of rows()) {
  const started = Date.parse(row.startedAt);
  const rank = Number(row.rank ?? row.result?.placement);
  if (!row.gameId || row.teamKey == null || !Number.isFinite(started) || started < start || started > now
    || !Number.isInteger(rank) || rank < 1 || rank > 8) continue;
  const identity = `${row.gameId}:${row.teamKey}`;
  if (seen.has(identity)) continue;
  seen.add(identity);
  eligible++;
  const members = (row.members?.map(c => c.variantId) ?? (row.players ?? []).map(variantId)).sort();
  if (members.length !== 3 || !members.every(id => ids.has(id)) || new Set(members.map(id => id.split(':')[0])).size !== 3) {
    unmapped++;
    continue;
  }
  trends.add({gameId:row.gameId,teamKey:row.teamKey,startedAt:row.startedAt,tierBucket:row.tierBucket,members,placement:rank});
  if (started < earliest) continue;
  latest = Math.max(latest, started);
  for (const bucket of [buckets.all, buckets[row.tierBucket]].filter((value, index) => value && (index === 0 || value !== buckets.all))) {
    const key = members.join('|');
    const trio = bucket.trios.get(key) ?? [0,0,0,0];
    trio[0]++; trio[1] += Number(rank <= 3); trio[2] += Number(rank === 1); trio[3] += rank;
    bucket.trios.set(key, trio);
    bucket.teams++; bucket.top3 += Number(rank <= 3);
  }
}
if (!eligible || buckets.all.teams < 300 || unmapped / eligible > .12) {
  throw new Error(`Insufficient or unmapped current ranked archive: ${JSON.stringify({eligible, unmapped, teams:buckets.all.teams})}`);
}
const result = {
  schemaVersion:1, seasonId:seasonState.seasonId, generatedAt:new Date(now).toISOString(),
  windowStart:new Date(earliest).toISOString(), latestMatchAt:new Date(latest).toISOString(),
  unmapped, eligible,
  byTier:Object.fromEntries(Object.entries(buckets).map(([id,bucket]) => [id, {
    teams:bucket.teams, top3:bucket.top3,
    trios:Object.fromEntries([...bucket.trios].filter(([, row])=>row[0]>=5).sort((a,b)=>b[1][0]-a[1][0]).slice(0,16000)),
  }])),
  trends:{...trends.finish(),season:seasonState.seasonId},
};
delete result.trends.diagnostics;
await writeFile(output, JSON.stringify(result) + '\n');
console.log(JSON.stringify({season:result.seasonId, earliest:result.windowStart, latest:result.latestMatchAt, unmapped, eligible,
  buckets:Object.fromEntries(Object.entries(result.byTier).map(([id,b])=>[id,{teams:b.teams,trios:Object.keys(b.trios).length,trends:result.trends.byTier[id]?.rows.length}]))}));
