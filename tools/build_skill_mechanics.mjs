import { readFile, writeFile } from 'node:fs/promises';
import { characters, weaponTypes } from '../src/data.js';
import { FALLBACK_CHARACTER_CODE_TO_ID } from '../src/officialCharacterCodes.js';
import { ALLY_HEAL_SKILLS, ALLY_SHIELD_SKILLS } from '../src/combatEffects.js';
import { reviewedSkills, skillMeasurements, supplementalKits } from './skill_observations.mjs';

const output = new URL('../src/skillMechanics.generated.js', import.meta.url);
const source = new URL('../data/l10n-ko.txt', import.meta.url);
const sourceFile = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const keys = new Map();
for (const line of (await readFile(sourceFile ?? source, 'utf8')).split(/\r?\n/)) {
  const separator = line.indexOf('┃');
  if (separator > 0) keys.set(line.slice(0, separator), line.slice(separator + 1));
}

const rules = {
  stun: /기절(?: 상태로|시[키킵]|하게|합니다| 상태를 부여)/,
  airborne: /공중에 (?:띄|뜹)|에어본|위로 띄/,
  root: /(?:이동 불가|속박|고정 상태)(?: 상태)?(?:로 만들|를 부여|에 빠|가 됩| 상태로 만)/,
  fear: /공포(?:에 빠|에 질리| 상태가| 상태를 부여| 상태로 만)/,
  sleep: /수면(?:에 빠| 상태를 부여)|잠들게/,
  taunt: /도발(?:하고|합|하여|하며|시| 상태)/,
  displace: /밀어(?:내|낸|냅|버)|밀쳐|밀려(?:나|납)|넉백|끌어(?:당|오|옵)|당겨(?:옵|오|와)/,
  silence: /침묵(?: 상태|시[키킵])/,
  suppression: /제압(?:하|합)|공중에 붙들|시간(?:이|을) 정지|정지 상태/,
  slow: /둔화(?:시|를|됩니다)|(?:적|대상|이동 속도)[^.\n]{0,58}이동 속도(?:를|가)[^.\n]{0,38}감소|이동 속도(?:를|가)[^.\n]{0,18}감소/,
  blind: /실명(?:시| 상태| 효과를 부여)|시야(?:가|를)[^.\n]{0,18}감소/,
  unstoppable: /저지 ?불가(?: 상태)?(?:가|를|로| 중)|방해(?: 효과)?에 면역|방해(?: 효과)? 면역 상태/,
  invulnerable: /무적(?: 상태로| 상태가| 상태인)|(?:모든 )?피해(?:를 받지 않|에 면역)|대상으로 지정할 수 없|대상 지정 불가/,
  mitigation: /받는 피해(?:량)?(?:가|를)[^.\n]{0,28}감소|방어력이[^.\n]{0,28}증가|최대 체력(?:이|을)[^.\n]{0,20}증가|모든 피해를 막/,
  cleanse: /(?:해로운|방해|둔화|이동 속도 감소)[^.\n]{0,14}효과(?:를|가)[^.\n]{0,11}(?:제거|해제|정화)/,
  tenacity: /방해 효과 저항[^.\n]{0,18}증가/,
  stealth: /은신(?: 상태|하|합)|투명해|모습을 숨/,
  save: /사망하지 않|사망에 이르는 피해|다시 살아나|부활(?:시|합)|체력이 1 이하로/,
  area: /범위 내(?:의|에|에서)?\s*(?:모든 |있는 )?(?:적|대상)|주변(?:의|에 있는)?\s*(?:적|의 모든 적)|경로\s?상(?:에 있는)?\s*(?:모든 |의 )?적|폭발|광역/,
  zone: /장판|덫을 설치|지뢰|영역을 (?:만들|생성)|지속되는 지역|구역을 (?:생성|형성)|설치한 (?:폭탄|장치)|성역을 만들/,
  wall: /통과할 수 없는|벽을 (?:세우|만들|생성)|지형을 (?:생성|만들)/,
  projectile: /투사체|(?:화살|탄환|미사일|구체|파동|음파|검기|빛줄기|광선|총알)[^.\n]{0,26}발사|지정한 방향으로[^.\n]{0,18}(?:던져|쏩|날립|발사)/,
  dot: /지속 피해|시간에 걸쳐[^.\n]{0,26}피해|매[초 ]+[^.\n]{0,14}피해|주기적으로[^.\n]{0,18}피해/,
  antiHeal: /(?:치유|받는 회복|회복량 감소)[^.\n]{0,12}(?:감소|줄어)/,
  armorBreak: /방어력(?:을|이)[^.\n]{0,20}감소/,
  vulnerability: /(?:적|대상)[^.\n]{0,28}받는 (?:모든 )?피해(?:가|를)[^.\n]{0,16}증가/,
  penetration: /방어\s?관통/,
  hpDamage: /(?:대상|적)(?:의)?\s*(?:최대|현재) 체력[^.\n]{0,18}(?:비례|만큼)/,
  execute: /(?:대상|적)(?:의)?\s*잃은 체력[^.\n]{0,18}(?:비례|만큼)|즉시 처치/,
  reset: /쿨다운[^.\n]{0,26}(?:초기화|감소|돌려받)|재사용 대기시간[^.\n]{0,18}(?:초기화|감소)/,
  recast: /재사용(?:할|하여|이 가능)|다시 사용(?:할|하면)/,
  charge: /충전(?:됩니다|할 수|하여)|사용 횟수[^.\n]{0,12}저장/,
  channel: /시전하는 동안|정신 집중|정신을 집중|길게 누르|충전 후|모은 후|채널링/,
  setup: /(?:적중|충돌|중첩|표식|재사용|충전| 처치|벽에)[^.\n]{0,10}(?:시|하면|에게는|했을 때|일 때)|최대 중첩|벽에 (?:부딪|충돌)|일정 시간 이상 모|마지막 타격/,
  vision: /시야(?:를 확보|를 제공|를 얻|가 확보)|위치(?:를 드러|가 드러)|시야 공유|은신을 감지/,
  summon: /소환(?:합니다|하여|하며)|분신을 (?:만들|생성)/,
  attackSpeed: /공격 속도(?:가|를)[^.\n]{0,18}증가/,
  damageBuff: /(?:공격력|스킬 증폭|주는 피해량|입히는 피해량)(?:이|가|을|를)[^.\n]{0,18}증가/,
  objective: /(?:야생\s?동물|보스 몬스터)(?:에|에게)[^.\n]{0,30}(?:추가 피해|피해량이 증가)/,
};
const action = /돌진(?:하|해|합)|도약(?:하|해|합)|점프(?:하|해|합)|순간\s?이동|이동(?:하|해|합)|다가(?:가|갑)|뛰어(?:오|듭)|날아(?:가|오|갑)|후퇴(?:하|해|합)|굴러/;
const groundTarget = /지정한 (?:방향|위치|지점)|대상 지점|(?:입력|마우스) 방향|뒤(?:쪽으)?로 (?:이동|돌진|도약|후퇴)|전방으로 (?:돌진|도약|이동)|^뒤로|최대 거리만큼/;
const allyTarget = /아군(?: 실험체)?(?:이|은|의|을|에게|과|와)|팀원|동료/;
const enemyTarget = /(?:지정한 |대상 )?적(?:에게|의 뒤|을 향해| 실험체에게)|지정한 대상(?:에게|의 뒤)/;

function clean(text = '') {
  return text.replace(/<[^>]*>/g, '').replace(/\\n/g, '\n').replace(/ {2,}/g, ' ').trim();
}

function detectEffects(text) {
  const effects = new Set(Object.entries(rules).filter(([, pattern]) => pattern.test(text)).map(([key]) => key));
  for (const sentence of text.split(/[.\n]/)) {
    const ally = allyTarget.test(sentence);
    const own = /자신(?:의|은|이|을|에게|도)|스스로/.test(sentence);
    const both = /자신(?:과|을 포함한)|아군(?:과| 및) 자신/.test(sentence);
    const heal = /체력(?:을|이|의)[^.\n]{0,28}회복|체력 회복(?:시|합)|체력으로 회복|체력이 회복/.test(sentence);
    const shield = /보호막[^.\n]{0,25}(?:얻|부여|획득|생성|씌|제공)|보호막을 받/.test(sentence);
    if (heal && !/회복(?:량이 증가| 또는 보호막 효과를 받은|이나 보호막)/.test(sentence)) {
      if (ally && (!own || both) && !/아군이[^.]{0,35}(?:입힌|가한) 피해[^.]{0,25}(?:자신|회복)/.test(sentence)) effects.add('allyHeal');
      if (!ally || both || /자신의[^.]{0,15}체력|자신(?:을|이) 회복/.test(sentence)) effects.add('selfHeal');
    }
    if (shield) {
      if (ally && (!own || both)) effects.add('allyShield');
      if (!ally || both) effects.add('selfShield');
    }
    if (ally && /아군[^.]{0,26}무적 상태/.test(sentence)) {
      effects.add('allyInvulnerable');
      if (!both) effects.delete('invulnerable');
    }
    if (ally && /아군[^.]{0,18}(?:면역|저지불가)/.test(sentence)) effects.add('allyCcImmunity');
    if (ally && /피해를 대신|대신[^.]{0,12}피해|아군의 방어력을[^.]{0,10}증가|아군이 받는 피해[^.]{0,12}감소/.test(sentence)) effects.add('allyGuard');
    if (ally && /(?:주변|경로|범위)[^.]{0,20}아군|모든 아군/.test(sentence) && (heal || shield || effects.has('allyGuard'))) effects.add('teamArea');
    if (ally && /(?:해로운|방해|둔화|이동 속도 감소)[^.]{0,20}효과를[^.]{0,10}(?:제거|해제)/.test(sentence)) effects.add('allyCleanse');
    if (/이동 속도(?:가|를)[^.]{0,18}증가/.test(sentence) && !/이동 속도 증가[^.]{0,10}(?:종료|감소)/.test(sentence)) effects.add(ally ? 'allySpeed' : 'speed');
    if (!action.test(sentence) || /(?:움직이도록|적을 이동|적이 이동|이동을 할 경우|이동을 하면|이동을 하거나)/.test(sentence)) continue;
    if (groundTarget.test(sentence)) effects.add('freeMove');
    else if (ally && /아군[^.]{0,17}(?:에게|위치로|향해)/.test(sentence)) effects.add('allyMove');
    else if (enemyTarget.test(sentence)) effects.add('enemyMove');
    else if (/돌진|도약|순간\s?이동|후퇴/.test(sentence) && !/받는|날아가는 동안 적의|적이 돌진/.test(sentence)) effects.add('move');
    if (/뒤(?:쪽으)?로 (?:이동|돌진|도약|후퇴)|후방으로 (?:이동|도약)|물러나|후퇴/.test(sentence)) effects.add('retreat');
  }
  if (effects.has('allyCleanse') && !/자신(?:의|에게)[^.]{0,22}(?:해제|제거)/.test(text)) effects.delete('cleanse');
  if (effects.has('displace') && /(?:자신|시전자|주변)의? 주변|주변(?:의|에 있는)? 적|자신을 공격한/.test(text)) effects.add('localControl');
  return effects;
}

const slotAt = ['', 'P', 'Q', 'W', 'E', 'R'];
const alternateSlots = {
  silvia: {6: 'Q', 7: 'W', 8: 'E', 9: 'R'},
  alex: {6: 'Q', 7: 'W', 8: 'E'},
  jenny: {6: 'Q', 7: 'W', 8: 'E'},
  tia: {4: 'Q', 5: 'W', 6: 'E', 7: 'R'},
  katja: {8: 'R'},
  blair: {6: 'D'},
  fenrir: {6: 'P'},
};
const characterSkills = new Map();
for (const [key, originalName] of keys) {
  const match = key.match(/^Skill\/Group\/Name\/(10(\d{2})(\d)\d{2})$/);
  if (!match) continue;
  const [, code, characterCode, slotNumber] = match;
  const id = FALLBACK_CHARACTER_CODE_TO_ID[Number(characterCode)];
  const slot = alternateSlots[id]?.[slotNumber] ?? slotAt[Number(slotNumber)];
  if (!id || !slot) continue;
  const row = characterSkills.get(id) ?? [];
  const skill = skillFromLocalization(code, slot, originalName, id);
  if (skill) row.push(skill);
  characterSkills.set(id, row);
}

function skillFromLocalization(code, slot, name, id) {
  const lobby = clean(keys.get(`Skill/LobbyDesc/${code}`) ?? keys.get(`Skill/Group/LobbyDesc/${code}`))
    .replace(/쿨다운 고정:[^.\n]+\.?/g, '');
  const group = clean(keys.get(`Skill/Group/Desc/${code}`));
  const evolution = clean(keys.get(`Skill/Group/Evolution/Desc/${code}`));
  if ((!lobby && !group) || /삭제|디버그|사용하지 않는 스킬/.test(name)) return null;
  // Detailed tooltip numeric placeholders are stripped only for matching prose.
  const detailed = group.replace(/\{\d+\}/g, '');
  const effects = detectEffects(lobby || detailed);
  for (const flag of detectEffects(evolution)) effects.add(flag);
  if (evolution) effects.add('setup');
  const override = reviewedSkills[code];
  for (const flag of override?.remove ?? []) effects.delete(flag);
  for (const flag of override?.add ?? []) effects.add(flag);
  if (ALLY_HEAL_SKILLS[id]?.includes(code)) effects.add('allyHeal');
  if (ALLY_SHIELD_SKILLS[id]?.includes(code)) effects.add('allyShield');
  const measurement = skillMeasurements[code];
  return [slot, clean(name), [...effects].sort(), code, ...(measurement ? [
    measurement.values, null, [measurement.patch, `https://playeternalreturn.com/posts/news/${measurement.note}?hl=ko-KR`],
  ] : [])];
}

// The weapon displayed is the one selected by the user. VF is shared by its
// evolutions, and Alex can switch weapon classes within the same fight.
const weaponCodes = {
  dagger: '3015000', two_handed_sword: '3016000', axe: '3014000', dual_swords: '3018000',
  pistol: '3009000', assault_rifle: '3010000', sniper_rifle: '3011000',
  rapier: '3021000', spear: '3019000', hammer: '3013000', bat: '3003000',
  throw: '3005000', shuriken: '3006000', bow: '3007000', crossbow: '3008000',
  glove: '3001000', tonfa: '3002000', guitar: '3022000', nunchaku: '3020000',
  whip: '3004000', camera: '3023000', arcana: '3024000', vf_prosthetic: '3025000',
};
const weaponSkillOverrides = {
  dagger: ['enemyMove','stealth','speed','slow'],
  two_handed_sword: ['freeMove','invulnerable','unstoppable','channel'],
  axe: ['freeMove','selfHeal','area'],
  dual_swords: ['freeMove','area','recast','setup'],
  pistol: ['speed','attackSpeed'],
  assault_rifle: ['attackSpeed','setup'],
  sniper_rifle: ['projectile','setup'],
  rapier: ['enemyMove'],
  spear: ['slow','displace','setup'],
  hammer: ['armorBreak'],
  bat: ['displace','stun','localControl','setup'],
  throw: ['blind','zone'],
  shuriken: ['slow','zone','area'],
  bow: ['slow','area','setup'],
  crossbow: ['displace','stun','slow','projectile','setup'],
  glove: ['enemyMove'],
  tonfa: ['invulnerable','channel'],
  guitar: ['projectile','slow','area'],
  nunchaku: ['projectile','stun','channel','setup'],
  whip: ['slow','execute','recast'],
  camera: ['blind','setup'],
  arcana: ['projectile','area','objective'],
  vf_prosthetic: ['speed','reset','setup'],
};
const weapons = {};
for (const [weapon, code] of Object.entries(weaponCodes)) {
  if (!weaponTypes[weapon]) throw new Error(`Unknown weapon ${weapon}`);
  const row = skillFromLocalization(code, 'D', keys.get(`Skill/Group/Name/${code}`), null);
  if (!row) throw new Error(`Missing weapon skill ${weapon}`);
  row[2] = weaponSkillOverrides[weapon];
  weapons[weapon] = row;
}

const kits = {};
for (const {id} of characters) {
  const patch = supplementalKits[id];
  const rows = characterSkills.get(id) ?? [];
  if (patch && !slotAt.slice(1).every(slot => rows.some(row => row[0] === slot))) {
    kits[id] = {
      patch: patch.patch, url: patch.url,
      skills: patch.skills.map(([slot, label, summary, effects, measurements]) => [slot, label, effects, null, measurements ?? null, summary]),
    };
  } else {
    kits[id] = {skills: rows.sort((a, b) => Number(a[3]) - Number(b[3]))};
  }
  const rowSlots = new Set(kits[id].skills.map(row => row[0]));
  if (!slotAt.slice(1).every(slot => rowSlots.has(slot))) throw new Error(`Incomplete skill slots for ${id}`);
}
const sourceLabel = sourceFile ? 'Provided official Korean localization snapshot' : 'Repository official Korean localization snapshot';
const generated = [
  '// Generated by tools/build_skill_mechanics.mjs.',
  `export const SKILL_LOCALIZATION_SOURCE = ${JSON.stringify(sourceLabel)};`,
  'export const skillKits = {',
  ...Object.entries(kits).map(([id, kit]) => `  ${JSON.stringify(id)}: ${JSON.stringify(kit)},`),
  '};',
  'export const weaponSkills = {',
  ...Object.entries(weapons).map(([id, row]) => `  ${JSON.stringify(id)}: ${JSON.stringify(row)},`),
  '};',
  '',
].join('\n');
if (process.argv.includes('--check')) {
  if (generated !== await readFile(output, 'utf8')) throw new Error('Skill mechanics snapshot is out of date.');
} else {
  await writeFile(output, generated);
}
const skillCount = Object.values(kits).reduce((sum, {skills}) => sum + skills.length, 0);
console.log(`${Object.keys(kits).length} characters, ${skillCount} skill entries, ${Object.keys(weapons).length} weapons`);
