import { skillKits, weaponSkills } from './skillMechanics.generated.js';
import { traitMechanicsByCode } from './traitMechanics.js';

export const mechanicLabels = {
  freeMove: '자유 이동기', enemyMove: '적 대상 이동기', allyMove: '아군 대상 이동기',
  move: '위치 이동', retreat: '후퇴기', speed: '자신 이동 속도', allySpeed: '아군 이동 속도',
  stun: '기절', airborne: '에어본', root: '속박', fear: '공포', sleep: '수면',
  taunt: '도발', displace: '밀치기·당기기', silence: '침묵', suppression: '제압·정지',
  slow: '둔화', blind: '실명·시야 제한', localControl: '근접 접근 차단',
  selfHeal: '자가 회복', selfShield: '자가 보호막', mitigation: '내구·피해 감소',
  invulnerable: '무적·대상 지정 불가', unstoppable: '자신 CC 면역', cleanse: '자신 해제',
  tenacity: '자신 방해 효과 저항', stealth: '은신', save: '치명상 방지·부활',
  allyHeal: '아군 회복', allyShield: '아군 보호막', allyGuard: '아군 피해 완화·분담',
  allyCleanse: '아군 해제', allyTenacity: '아군 방해 효과 저항', allyCcImmunity: '아군 CC 면역',
  allyInvulnerable: '아군 무적', allyRevive: '아군 소생', teamArea: '범위 지원',
  teamAttackSpeed: '아군 공격 속도', teamDamage: '아군 피해 증가', healShieldAmp: '회복·보호막 증폭',
  area: '범위 효과', zone: '지역 장악', wall: '지형 차단', projectile: '원거리 투사체',
  antiHeal: '치유 감소', armorBreak: '방어력 감소', vulnerability: '받는 피해 증가', penetration: '방어 관통',
  hpDamage: '체력 비례 피해', execute: '잃은 체력 비례·마무리', dot: '지속 피해',
  reset: '쿨다운 단축·초기화', recast: '재사용', charge: '충전', channel: '시전 준비·채널링',
  setup: '발동 조건', vision: '시야 확보·추적', summon: '소환물',
  attackSpeed: '공격 속도', damageBuff: '공격 능력 증가', distanceDamage: '거리 비례 피해',
  objective: '오브젝트·야생동물', scaling: '성장형 효과', economy: '파밍·경제',
};

const hardCc = ['stun', 'airborne', 'root', 'fear', 'sleep', 'taunt', 'displace', 'suppression'];
const protection = ['allyHeal', 'allyShield', 'allyGuard', 'allyInvulnerable', 'allyCcImmunity'];
const survival = ['selfHeal', 'selfShield', 'mitigation', 'invulnerable', 'stealth', 'save'];

export const mechanicMetrics = [
  ['mobility', '기동·거리 조절', ['freeMove', 'move', 'enemyMove', 'allyMove', 'retreat', 'speed']],
  ['independentMove', '대상 없는 이동', ['freeMove', 'retreat']],
  ['followUp', '대상 추격·합류', ['enemyMove', 'allyMove']],
  ['hardControl', '강한 군중제어', hardCc],
  ['softControl', '둔화·교란', ['slow', 'silence', 'blind']],
  ['areaControl', '범위 군중제어', [...hardCc, 'slow', 'silence'], ['area']],
  ['antiDive', '근접 진입 차단', ['localControl', 'wall']],
  ['survival', '자가 생존', survival],
  ['unaffected', '자신 무적·CC 대응', ['invulnerable', 'unstoppable', 'cleanse', 'tenacity']],
  ['protection', '아군 직접 보호', protection],
  ['healing', '아군 회복', ['allyHeal']],
  ['shielding', '아군 보호막·피해 완화', ['allyShield', 'allyGuard']],
  ['groupSupport', '광역 아군 보호', protection, ['teamArea']],
  ['allyUtility', '아군 버프·해제', ['allySpeed', 'allyCleanse', 'allyTenacity', 'teamAttackSpeed', 'teamDamage', 'allyRevive']],
  ['pressure', '원거리 견제 수단', ['projectile']],
  ['zone', '지역 장악', ['zone', 'wall']],
  ['antiHeal', '치유 감소', ['antiHeal']],
  ['tankPressure', '고체력·방어 대응', ['armorBreak', 'penetration', 'hpDamage', 'vulnerability']],
  ['finishing', '마무리·지속 피해', ['execute', 'dot']],
  ['reliability', '조건·준비 동작', ['setup', 'channel']],
  ['repeatability', '스킬 회전·재사용', ['reset', 'recast', 'charge']],
  ['vision', '시야·소환물', ['vision', 'summon']],
  ['supportDefense', '아군 무적·CC 대응', ['allyInvulnerable', 'allyCcImmunity', 'allyCleanse', 'allyTenacity']],
];

const variantProfiles = new Map();
const includesAny = (effects, wanted) => wanted.some(flag => effects.includes(flag));
const basicSlot = slot => slot === 'Q' || slot === 'W' || slot === 'E';
const slotWeight = {P: .30, Q: 1, W: 1, E: 1, R: .44, D: .28};
const alexWeapons = ['tonfa', 'two_handed_sword', 'shuriken', 'pistol'];
const maximum = values => values.length ? Math.max(...values) : null;
const sum = values => values.reduce((total, value) => total + value, 0);

export function skillProfile(character) {
  const id = character?.characterId ?? character?.id;
  const kit = skillKits[id];
  if (!kit) return null;
  const key = character.variantId ?? `${id}:${character.weapon}`;
  if (variantProfiles.has(key)) return variantProfiles.get(key);

  const weapons = id === 'alex' && character.weapon === 'flex' ? alexWeapons : [character.weapon];
  const d = kit.skills.some(([slot]) => slot === 'D') ? [] : weapons.map(weapon => weaponSkills[weapon]).filter(Boolean);
  const entries = [...kit.skills, ...d];
  const metrics = {};
  const strength = {};
  const slots = ['P', 'Q', 'W', 'E', 'R', 'D'];
  for (const [key, , flags, qualifiers = []] of mechanicMetrics) {
    const usable = entries.filter(([, , effects]) =>
      includesAny(effects, flags) && qualifiers.every(qualifier => effects.includes(qualifier)));
    metrics[key] = slots.filter(slot => usable.some(([slotHit]) => slotHit === slot));
    strength[key] = sum(metrics[key].map(slot => {
      const active = usable.filter(([slotHit]) => slotHit === slot);
      return slotWeight[slot] * (active.every(([, , effects]) => includesAny(effects, ['setup', 'channel'])) ? .65 : 1);
    }));
  }

  const sourceRange = eligible => maximum(entries.filter(([slot]) => eligible(slot)).map(row => row[4]?.range).filter(Number.isFinite));
  const basicReach = sourceRange(basicSlot);
  const baseline = character.roleProfile?.range ?? null;
  const projectileBasics = metrics.pressure.filter(basicSlot).length;
  const reach = baseline == null ? null : Math.min(5, Math.max(baseline,
    basicReach >= 10 ? 5 : basicReach >= 8 ? 4 : 1,
    projectileBasics >= 2 && character.tags?.includes('poke') ? 4 : baseline));
  const profile = {entries, metrics, strength, patch: kit.patch, url: kit.url, reach,
    basicReach, ultimateReach: sourceRange(slot => slot === 'R')};
  variantProfiles.set(key, profile);
  return profile;
}

export function entryDenial(character) {
  const stats = skillProfile(character)?.strength;
  if (!stats) return 0;
  return Math.min(1, stats.antiDive + .9 * Math.min(stats.zone, stats.hardControl));
}

export function backlineProtectionNeed(character) {
  if (!['ranged','mage'].includes(character?.role)) return 0;
  const stats = skillProfile(character)?.strength;
  if (!stats) return 1;
  return Math.max(.18, 1 - .36 * Math.min(1.5, stats.independentMove)
    - .22 * Math.min(2, stats.survival) - .54 * entryDenial(character));
}

export function applySkillMechanics(vector, character) {
  const kit = skillProfile(character);
  if (!kit) return vector;
  const strength = kit.strength;
  const add = (axis, value) => { vector[axis] = Math.min(1.3, vector[axis] + value); };

  // Boost control and peel at their point of use. Long-range CC is not
  // evidence of dive mobility, and target-only leaps cannot supply retreat.
  add('cc', .07 * Math.min(2, strength.hardControl) + .03 * Math.min(1, strength.areaControl));
  add('peel', .07 * Math.min(1.5, strength.protection) + .20 * entryDenial(character));
  add('durability', .045 * Math.min(2, strength.survival));
  add('sustain', .035 * Math.min(1.5, strength.healing));
  add('engage', .05 * Math.min(1.25, strength.hardControl) * Math.min(1, strength.independentMove + .6 * strength.followUp)
    * Math.min(1, (character.roleProfile?.initiate ?? 0) / 2));
  add('zone', .055 * Math.min(1.5, strength.zone));
  add('tempo', .05 * Math.min(1.5, strength.independentMove));
  if (kit.reach >= 4 && strength.pressure >= 1.3) add('poke', .05);
  if (kit.basicReach != null && kit.basicReach >= 7 && (kit.reach ?? 0) >= 3) {
    add('range', .035 * Math.min(3, kit.basicReach - 6));
    add('poke', .025 * Math.min(3, kit.basicReach - 6));
  }

  const effects = traitMechanicsByCode[character.effectiveCore?.core]?.effects ?? [];
  if (effects.includes('cleanse')) add('durability', .035);
  if (effects.includes('allySpeed')) add('tempo', .04);
  return vector;
}

export function coreMechanicFit(character) {
  const code = character?.effectiveCore?.core;
  const profile = skillProfile(character);
  if (!code || !profile) return 0;
  switch (code) {
    case '7100101': // Gold requires immobilizing the enemy, not simply slowing them.
      return profile.metrics.hardControl.some(basicSlot) ? .12 : profile.metrics.hardControl.length ? 0 : -.20;
    case '7000501': // Red Sprite rewards repeatable long-range skill damage.
      return (profile.reach ?? 0) >= 4 && character.damage !== 'basic' ? .12 : 0;
    case '7000601':
    case '7000701':
      return character.damage === 'basic' ? .10 : character.role === 'support' ? -.14 : 0;
    default:
      return 0;
  }
}
