import assert from 'node:assert/strict';
import {test} from 'node:test';
import {currentSeason} from '../src/seasonContext.js';
import {rankedTrioEvidence, setRankedTeamSnapshot, topRankedTrios} from '../src/rankedTeams.js';

test('ranked evidence uses the exact trio, requested tier, sample size and current season', () => {
  const now = Date.parse(currentSeason().generatedAt) + 60000;
  const stamp = new Date(now - 10000).toISOString();
  const ids = ['hart:guitar','rio:bow','seres:two_handed_sword'];
  const key = ids.join('|');
  const variant = ['hart:guitar','rio:bow','sho:dagger'];
  const other = variant.join('|');
  const sample = {
    schemaVersion:1, seasonId:currentSeason().seasonId, generatedAt:stamp,
    windowStart:new Date(now-86400000).toISOString(),latestMatchAt:stamp,
    byTier:{all:{teams:1000,top3:375,trios:{[key]:[100,52,16,400],[other]:[5,5,5,5]}}},
  };
  assert.ok(setRankedTeamSnapshot(sample));
  assert.equal(rankedTrioEvidence(ids.reverse(),'all',now).games,100);
  assert.ok(rankedTrioEvidence(ids,'all',now).adjustment > rankedTrioEvidence(variant,'all',now).adjustment);
  assert.equal(rankedTrioEvidence(ids,'meteor_mithril',now),null);
  assert.equal(rankedTrioEvidence(ids,'all',now+8*86400000),null);
  assert.equal(rankedTrioEvidence([...ids.slice(0,2), ids[0]],'all',now),null);
  assert.deepEqual(topRankedTrios('all',now).map(x=>x.candidateId),['seres:two_handed_sword']);
  assert.ok(!setRankedTeamSnapshot({...sample,seasonId:sample.seasonId-1,generatedAt:new Date(now).toISOString()}));
  assert.ok(setRankedTeamSnapshot({...sample,seasonId:sample.seasonId+1,generatedAt:new Date(now).toISOString()}));
  assert.equal(rankedTrioEvidence(ids,'all',now),null);
});
