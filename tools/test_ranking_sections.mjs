import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {hasFullRankedBaseline} from '../src/characterAvailability.js';
import {metaMovementRows,movementBar} from '../src/metaMovement.js';
const source=await fs.readFile(new URL('../src/app.js',import.meta.url),'utf8');
const now=new Date().toISOString();
const state={hasFullRankedBaseline,metaMovementRows,movementBar,getLanguage:()=> 'ko',tierSelect:{value:'all'},officialStatsVersion:1,activeRankRole:'all',activeTrendSize:2,
  isCurrentSeason:()=>true,currentSeason:()=>({phase:'ranked'}),officialStatsSource:{},recentMetaVersion:()=> 'test',renderRecentDashboard:()=>'<section class="recent-meta-section">meta</section>',
  metaTrends:{generatedAt:now,latestMatchAt:now,recentStart:now,end:now,byTier:{all:{rows:[
    {members:['new:a','new:b'],delta:.01,ratio:2,previousShare:.01,recentShare:.02,games:100,top3Rate:.4},
    {members:['fall:a','fall:b'],delta:-.02,ratio:.5,previousShare:.04,recentShare:.02,games:100,top3Rate:.4},
  ]}}},dataSignature:()=>'',popularFeedback:[],tournamentStatsVersion:1,remoteFeedback:{},currentRelationshipRows:()=>[],
  dashboardRenderKey:'',recommendations:{querySelector:()=>null,innerHTML:''},officialBucketForTier:()=> 'all',
  officialCompositionRows:()=>[{candidate:'old:c',teammates:['old:a','old:b'],games:1000,source:'official'}],
  compositionMembers:row=>[...row.teammates,row.candidate],characterById:()=>({}),
  renderCharacterFace:id=>`<span>${id}</span>`,compositionDetailText:row=>`${row.games} official games`,
  compositionReason:row=>{assert.equal(row.source,'official');return 'Cumulative';},
  rankerCharacterRows:()=>[],preseasonReference:()=>null,recentCohort:()=>({key:'diamond_plus'}),t:(key,args)=>key==='rank.displayScore'?`${key} ${args.score}`:key,renderRankRoleFilters:()=>'',
  combinedCompositionRows:()=>{throw new Error('User recommendation ranking must not replace either section');}};
vm.createContext(state);
vm.runInContext(source.slice(source.indexOf('function renderHomeDashboard('),source.indexOf('function fullTeamRecommendationKey(')),state);
state.renderHomeDashboard();
assert.match(state.recommendations.innerHTML,/overall-compositions/);
assert.match(state.recommendations.innerHTML,/1000 official games/);
assert.match(state.recommendations.innerHTML,/old:a/);
assert.match(state.recommendations.innerHTML,/new:a/);
assert.match(state.recommendations.innerHTML,/fall:a/);
assert.ok(!state.recommendations.innerHTML.includes('trend-chart-axis'),'hide the maximum-value axis labels');
assert.match(state.recommendations.innerHTML,/trend-direction-heading [^"]*">▲ trend.increase/);
assert.match(state.recommendations.innerHTML,/trend-direction-down">▼ trend.decrease/);
assert.ok(state.recommendations.innerHTML.indexOf('▲ trend.increase')<state.recommendations.innerHTML.indexOf('new:a'));
assert.ok(state.recommendations.innerHTML.indexOf('new:a')<state.recommendations.innerHTML.indexOf('▼ trend.decrease'));
assert.ok(state.recommendations.innerHTML.indexOf('▼ trend.decrease')<state.recommendations.innerHTML.indexOf('fall:a'));
assert.match(state.recommendations.innerHTML,/rank-section/);
state.metaTrends.byTier.all.rows=[];
state.renderHomeDashboard();
assert.match(state.recommendations.innerHTML,/1000 official games/,'cumulative teams stay visible when no current rise is found');
assert.match(state.recommendations.innerHTML,/trend.empty/);
state.metaTrends.previousStart='2026-09-30T15:00:00Z';
state.metaTrends.byTier.all.rows=[{members:['seres:two_handed_sword','old:a'],delta:.1,ratio:10,previousShare:0,recentShare:.1,games:1000,top3Rate:.4}];
state.renderHomeDashboard();
assert.ok(!state.recommendations.innerHTML.includes('data-dashboard-trend="seres:'),'client also blocks legacy summaries with an incomplete new-character baseline');
assert.match(state.recommendations.innerHTML,/1000 official games/);
console.log('Ranking sections: cumulative official teams, rising duos and character ranking coexist; no user-vote replacement or empty-trend disappearance.');

state.officialCompositionRows=()=>Array.from({length:14},(_,i)=>({candidate:`c${i}:a`,teammates:[`a${i}:a`,`b${i}:b`],games:1000,source:'official'}));
state.rankerCharacterRows=()=>Array.from({length:24},(_,i)=>({characterId:`char${i}:a`,tierLabel:'A',score:71.5,games:1000,top3Rate:.4}));
state.characterBrief=id=>({name:id,weapon:'bow'});
state.renderHomeDashboard();
assert.equal((state.recommendations.innerHTML.match(/data-dashboard-team=/g)??[]).length,14);
assert.equal((state.recommendations.innerHTML.match(/data-dashboard-character=/g)??[]).length,24);
assert.equal((state.recommendations.innerHTML.match(/tabindex="0" role="region"/g)??[]).length,3);
assert.ok(!state.recommendations.innerHTML.includes('data-dashboard-more'));
console.log('All team and character rows are immediately reachable in three keyboard-accessible scroll regions, with no expansion buttons.');
state.isCurrentSeason=()=>false;
state.dashboardRenderKey='';state.renderHomeDashboard();
assert.ok(!state.recommendations.innerHTML.includes('data-dashboard-trend='),'old-season trends must disappear during a phase transition');
assert.ok(state.recommendations.innerHTML.includes('season.warming'));
state.currentSeason=()=>({phase:'preseason'});
state.preseasonTeamExamples=()=>[{members:['a:bow','b:axe','c:whip'],roles:['ranged','bruiser','frontline']}];
state.roleLabel=role=>role;
state.dashboardRenderKey='';state.renderHomeDashboard();
assert.match(state.recommendations.innerHTML,/season.normalBasis/);
assert.match(state.recommendations.innerHTML,/season.practiceBasis/);
assert.match(state.recommendations.innerHTML,/data-dashboard-team="a:bow\|b:axe\|c:whip"/);
assert.doesNotMatch(state.recommendations.innerHTML,/1000 official games|trend\.period|data-dashboard-trend=/);

state.currentSeason=()=>({phase:'ranked'});
state.officialCompositionRows=()=>[];
state.rankerCharacterRows=()=>[];
state.preseasonReference=()=>({updatedAt:now,rows:[{characterId:'fallback:bow',games:800,top3Rate:.4,pickShare:.03}]});
state.dashboardRenderKey='';state.renderHomeDashboard();
assert.match(state.recommendations.innerHTML,/season.referenceRankBasis/);
assert.match(state.recommendations.innerHTML,/season.referenceTeams/);
assert.match(state.recommendations.innerHTML,/data-dashboard-character="fallback:bow"/);
assert.doesNotMatch(state.recommendations.innerHTML,/rank-tier-a/);
state.rankerCharacterRows=()=>[{characterId:'ranked:bow',score:71.5,games:500,tierLabel:'A',top3Rate:.4}];
state.dashboardRenderKey='';state.renderHomeDashboard();
assert.match(state.recommendations.innerHTML,/data-dashboard-character="ranked:bow"/);
assert.match(state.recommendations.innerHTML,/season.diamondOnly/);
assert.doesNotMatch(state.recommendations.innerHTML,/data-dashboard-character="fallback:bow"/);

assert.match(state.recommendations.innerHTML,/rank-tier-a/);
assert.doesNotMatch(state.recommendations.innerHTML,/rank\.displayScore/);
assert.match(source,/function renderDashboardCharacterDetails[\s\S]*?t\("rank\.displayScore", \{ score: row\.score\.toFixed\(1\) \}\)/);
assert.match(source,/<button class="rec-head" type="button" data-rec-toggle/);
assert.match(source,/qualityBadge\(result\.score, \{ compact: true \}\)/);

