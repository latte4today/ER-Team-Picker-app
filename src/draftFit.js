import {combatStyle} from './combatProfiles.js';
import {backlineProtectionNeed, skillProfile} from './skillMechanics.js';

// The gain measures how much of a team's missing coverage a pick can supply.
const AXES = [
  {id:'frontline', target:0.90, weight:1.35},
  {id:'damage', target:1.85, weight:1.55},
  {id:'engage', target:0.88, weight:0.85},
  {id:'peel', target:0.75, weight:0.75},
  {id:'range', target:0.95, weight:0.65},
];

function capabilities(character, vector) {
  const frontFactor=({frontline:1,bruiser:.88,assassin:.23})[character.role]??.12;
  const kit = skillProfile(character);
  const style = combatStyle(character);
  const engageFactor = ({
    cannotStart:.42, counterOnlyRanged:.55, guardOnly:.58, delayedEngage:.79,
    diveFollowRanged:.78, rangedEngageHelper:.90, pokeThenEngage:.92, firstEngage:1.13,
  })[style] ?? 1;
  return {
    frontline:(vector.frontline*.63+vector.durability*.37)*frontFactor,
    damage:vector.damage,
    engage:(vector.engage*.78+vector.cc*.22)*engageFactor,
    peel:vector.peel*.72+vector.support*.28,
    range:vector.range*.66+vector.poke*.34,
    follow:kit ? Math.min(1, (kit.reach ?? 1)*.10 + kit.strength.followUp*.23 + kit.strength.independentMove*.12) : null,
    protectionNeed:backlineProtectionNeed(character),
  };
}

const COMPLETED_TEAM_DAMAGE_TARGET = 2.45;

export function draftCoverage(team, vectors) {
  const profiles=team.map((c,i)=>capabilities(c,vectors[i]));
  return AXES.map(axis=>{
    // Damage stacks. For control, range and protection, one strong source
    // already covers much of the job, so extra copies have diminishing value.
    const values=profiles.map(p=>p[axis.id]);
    const sum=values.reduce((a,b)=>a+b,0);
    const max=Math.max(0,...values);
    const have=axis.id==='damage'?sum:max+(sum-max)*.55;
    const target=axis.id==='damage' ? (team.length===1 ? 1.42 : COMPLETED_TEAM_DAMAGE_TARGET) : axis.target;
    if (axis.id==='engage' && team.length===2) {
      const [first, second] = [...profiles].sort((a,b) => b.engage-a.engage);
      return {...axis,target,missing:Math.max(0,target-have),starter:first.engage,follow:second.follow};
    }
    if (axis.id==='peel') {
      const demand = Math.max(...profiles.map(p=>p.protectionNeed),0);
      const protectionTarget = target * (.55 + .45 * demand);
      return {...axis,target:protectionTarget,missing:Math.max(0,protectionTarget-have),weight:axis.weight*(.45+.55*demand)};
    }
    if (axis.id==='damage' && team.length===2) {
      return {...axis,target,missing:Math.max(0,target-have), strongest:max, secondary:sum-max};
    }
    return {...axis,target,missing:Math.max(0,target-have)};
  });
}

export function draftFit(coverage, character, vector) {
  const profile=capabilities(character,vector);
  const damage = coverage.find(({id}) => id==='damage');
  const unmetDamage = damage?.target === COMPLETED_TEAM_DAMAGE_TARGET
    ? Math.max(0, damage.missing - profile.damage) / damage.target : 0;
  const protectionWeight = 1 - .55 * Math.min(1, unmetDamage * COMPLETED_TEAM_DAMAGE_TARGET / .35);
  const gains=coverage.map(({id,target,missing,weight})=>({
    id,value:weight*Math.min(missing,profile[id])/target*(id==='peel'?protectionWeight:1),
  })).sort((a,b)=>b.value-a.value);
  // Support can complete a high-damage team. When the finished team would still
  // lack damage, protection alone should not outrank filling that shortfall.
  const secondThreat = damage?.secondary === undefined ? 0
    : Math.max(0, .88 - Math.max(damage.secondary, Math.min(damage.strongest, profile.damage)));
  const engage = coverage.find(({id}) => id==='engage');
  const followGain = engage?.starter >= .65 && engage.follow != null && profile.follow != null
    ? .27 * Math.max(0,Math.min(.70,profile.follow)-engage.follow) * Math.min(1,profile.damage + profile.engage) : 0;
  const score=gains.reduce((sum,gain)=>sum+gain.value,0)
    - 2.4*unmetDamage - 1.2*secondThreat + followGain;
  return {score,primary:gains[0]?.value>=.12?gains[0].id:null};
}
