import {currentSeason, isCurrentSeason} from './seasonContext.js';

const day = 86400000;
const tierAliases = {iron_bronze:'iron_gold',silver_gold:'iron_gold',diamond:'platinum_diamond',mithril_plus:'meteor_mithril'};
const cap = (x, min, max) => Math.max(min, Math.min(max, x));
let snapshot = null;

export const rankedTeamVersion = () => snapshot?.generatedAt ?? '';

export function setRankedTeamSnapshot(data) {
  if (data?.schemaVersion !== 1 || !Number.isInteger(data.seasonId) || !data.byTier?.all?.trios
    || data.seasonId < currentSeason().seasonId
    || !Number.isFinite(Date.parse(data.generatedAt)) || !Number.isFinite(Date.parse(data.windowStart))
    || !Number.isFinite(Date.parse(data.latestMatchAt)) || Date.parse(data.generatedAt) < Date.parse(data.latestMatchAt)
    || Date.parse(data.windowStart) > Date.parse(data.latestMatchAt)
    || (snapshot && Date.parse(data.generatedAt) <= Date.parse(snapshot.generatedAt))) return false;
  snapshot = data;
  return true;
}

function currentSnapshot(now = Date.now()) {
  if (currentSeason().phase !== 'ranked' || !isCurrentSeason(snapshot)) return null;
  const age = now - Date.parse(snapshot.latestMatchAt);
  return age >= -3600000 && age <= 7 * day ? snapshot : null;
}

export function rankedTeamTrends(now = Date.now()) {
  return currentSnapshot(now)?.trends ?? null;
}

export const rankedTeamBucket = (tier = 'all') => tierAliases[tier] ?? tier;
function dataset(tier, now) {
  const source = currentSnapshot(now);
  if (!source) return null;
  const key = rankedTeamBucket(tier);
  const bucket = source.byTier[key];
  if (!bucket || !Number.isInteger(bucket.teams) || bucket.teams < 300
    || !Number.isInteger(bucket.top3) || bucket.top3 < 0 || bucket.top3 > bucket.teams) return null;
  return {source, bucket, key};
}

function observed(row, info) {
  if (!Array.isArray(row) || row.length !== 4 || !row.every(Number.isInteger)) return null;
  const [games, top3, wins, placement] = row;
  if (games < 5 || games > info.bucket.teams || wins < 0 || wins > top3 || top3 > games
    || placement < games || placement > 8 * games) return null;
  const baseline = info.bucket.top3 / info.bucket.teams;
  const weight = games / (games + 55);
  const top3Rate = top3 / games;
  return {games, top3Rate, winRate:wins/games, avgPlacement:placement/games,
    adjustedTop3:baseline + (top3Rate - baseline) * weight, adjustment:cap((top3Rate - baseline)*3.2,-.64,.64)*weight,
    latestMatchAt:info.source.latestMatchAt, tier:info.key};
}

export function rankedTrioEvidence(members, tier = 'all', now = Date.now()) {
  if (members.length !== 3 || new Set(members).size !== 3) return null;
  const info = dataset(tier, now);
  return info ? observed(info.bucket.trios[[...members].sort().join('|')], info) : null;
}

export function topRankedTrios(tier = 'all', now = Date.now(), variant = null) {
  const info = dataset(tier, now);
  if (!info) return [];
  return Object.entries(info.bucket.trios).flatMap(([key, row]) => {
    if (row[0] < 15) return [];
    const stats = observed(row, info);
    if (!stats) return [];
    const members = key.split('|');
    if (variant && !members.includes(variant)) return [];
    return [{...stats, teamKey:members.slice(0,2).join('+'), candidateId:members[2], source:'ranked-trio'}];
  }).sort((a,b) => b.adjustedTop3-a.adjustedTop3 || b.games-a.games || a.avgPlacement-b.avgPlacement).slice(0,18);
}
