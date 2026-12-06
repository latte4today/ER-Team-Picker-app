// Summarized from the official introduction notes. Numeric values are from
// the cited patch. Keep them distinct from the broader combat reach estimate.
export const supplementalKits = {
  craver: {
    patch: '11.5', url: 'https://playeternalreturn.com/posts/news/3657?hl=ko-KR',
    skills: [
      ['P', '데스페라도', '기본 공격과 스킬로 탄약을 소모합니다. 마탄 사용 후 또는 일정 시간이 지나면 재장전합니다.', ['attackSpeed', 'setup']],
      ['Q', '더블 탭 / 포커스 샷', '연속 사격. 강화 사격은 적 뒤까지 피해를 주고 둔화와 지속 피해를 부여합니다.', ['projectile', 'area', 'slow', 'dot', 'setup'], {range: 7, cooldown: 5}],
      ['W', '스윕 킥 / 백플립', '회전 중 이동 속도 증가와 피해 감소. 강화 킥은 적을 공중에 띄웁니다.', ['area', 'speed', 'mitigation', 'slow', 'airborne', 'displace', 'setup'], {range: 4, cooldown: 9}],
      ['E', '컴뱃 롤 / 퀵 스텝', '방향을 정해 돌진하거나 강화 시 뒤로 물러나며 관통 사격합니다. 명중 시 돌진 쿨다운이 줄어듭니다.', ['freeMove', 'retreat', 'projectile', 'reset', 'setup'], {travel: 4, cooldown: 11}],
      ['R', '쇼다운!', '공중에 뜬 적에게 순간이동해 공중에 붙든 채 난사합니다. 시전 중 저지불가, 자가 회복, 기본기 초기화가 적용됩니다.', ['enemyMove', 'airborne', 'area', 'selfHeal', 'unstoppable', 'reset', 'setup'], {range: 9, cooldown: 60}],
    ],
  },
  lucia: {
    patch: '12.2', url: 'https://playeternalreturn.com/posts/news/3783?hl=ko-KR',
    skills: [
      ['P', '영애의 소양', '스킬로 표식을 남기고 기본 공격으로 소모해 추가 피해와 이동 속도를 얻습니다. 표식이 있는 적에게 기본 공격 속도가 증가합니다.', ['speed', 'attackSpeed', 'setup']],
      ['Q', '화려한 낭만 / 찬란한 낭만', '탄환은 첫 적에게 적중합니다. 이동기 사용 후 강화 사격은 범위의 적에게 적중해 둔화시킵니다.', ['projectile', 'area', 'slow', 'setup'], {range: 7, alternateRange: 8, cooldown: 3}],
      ['W', '일제 사격!', '주변 최대 네 명에게 사격합니다. 같은 대상에게 중복 적중하면 위력이 줄어듭니다.', ['area'], {range: 6.3, cooldown: 6}],
      ['E', '무엄하시네요!', '지정 방향으로 이동하고 Q를 강화합니다. 표식 소모 시 쿨다운이 감소합니다.', ['freeMove', 'reset'], {travel: 3, cooldown: 10}],
      ['R', '총사의 예법', '전방에 강력한 사격을 가합니다. 표식이 있는 적은 기절합니다.', ['projectile', 'area', 'stun', 'setup'], {range: 10, cooldown: 50}],
    ],
  },
  seres: {
    patch: '12.5', url: 'https://playeternalreturn.com/posts/news/3867',
    skills: [
      ['P', '낭만을 지키는 검', '기본 공격으로 파편을 남겨 대상 최대 체력에 비례하는 지속 피해를 줍니다.', ['dot', 'hpDamage']],
      ['Q', '쇄도 / 관철', '방향을 정해 돌진하며 자신에게 보호막을 부여합니다. 재사용으로 전방을 찔러 기절시킵니다.', ['freeMove', 'selfShield', 'stun', 'area', 'recast'], {travel: 2.5}],
      ['W', '파쇄의 진', '주변 적에게 피해를 주고 밀어낸 뒤 둔화시킵니다.', ['area', 'displace', 'slow', 'localControl']],
      ['E', '경호', '아군에게 도약해 피해 일부를 대신 받고 그 아군이 입힌 피해 일부만큼 자신을 회복합니다. 자신에게 사용하면 이동 속도가 증가합니다.', ['allyMove', 'allyGuard', 'selfHeal', 'speed', 'setup']],
      ['R', '빛에게 바치는 맹세', '시전 중 저지불가를 얻고 근처 아군과 자신에게 누적 보호막을 부여합니다.', ['allyShield', 'selfShield', 'unstoppable', 'teamArea', 'channel']],
    ],
  },
  meissa: {
    patch: '13.2', url: 'https://playeternalreturn.com/posts/news/3982?hl=ko-KR',
    skills: [
      ['P', '플로우 컨트롤', '스킬 적중을 누적해 기본 공격을 강화하고 적의 치유를 줄입니다. 적중으로 공격 속도와 스킬 피해도 증가합니다.', ['antiHeal', 'attackSpeed', 'damageBuff', 'setup']],
      ['Q', '포커스 애로우', '첫 적에게 기본 공격 판정의 화살을 맞히고 스킬 쿨다운을 줄입니다.', ['projectile', 'reset'], {range: 10.5, cooldown: 4}],
      ['W', '에너지 트레이스', '명중 지점에 범위 피해와 시야 표식을 남깁니다. 표식에 Q를 맞히면 추가 화살이 발동합니다.', ['area', 'projectile', 'vision', 'setup'], {range: 10.5, radius: 3, cooldown: 10}],
      ['E', '에너지 시프트', '짧게 돌진해 패시브 중첩을 얻고, 도착 지점 주변의 에너지 흔적을 발동시킵니다.', ['freeMove'], {travel: 4, cooldown: 14}],
      ['R', '퍼펙트 텐', '전방에서 탐지한 대상에게 화살을 발사한 뒤 관통 사격을 가합니다. 대상 체력에 비례해 피해를 입힙니다.', ['area', 'projectile', 'hpDamage'], {range: 16, detection: 18, cooldown: 80}],
    ],
  },
};

// Effects missed by literal parsing or whose subjects are ambiguous in the
// existing localization. Keys refer to official Skill/Group/Name IDs.
export const reviewedSkills = {
  1026200: {add: ['summon', 'zone']},
  1026210: {add: ['summon', 'zone']},
  1026300: {add: ['projectile']},
  1026310: {add: ['projectile']},
  1026410: {add: ['zone']},
  1002300: {add: ['projectile', 'channel']},
  1002400: {add: ['freeMove', 'reset']},
  1002500: {add: ['fear', 'localControl']},
  1015200: {remove: ['freeMove'], add: ['projectile']},
  1020400: {add: ['displace', 'localControl', 'area', 'slow']},
  1020500: {add: ['dot', 'area']},
  1028300: {add: ['allyShield', 'allyCcImmunity'], remove: ['unstoppable']},
  1028500: {add: ['setup']},
  1033410: {add: ['stun', 'channel', 'setup']},
  1034400: {add: ['projectile', 'displace', 'setup']},
  1041100: {add: ['allyTenacity'], remove: ['selfHeal', 'selfShield', 'allyHeal', 'allyShield']},
  1041200: {add: ['allyHeal', 'projectile', 'recast'], remove: ['selfHeal']},
  1041300: {add: ['slow', 'zone', 'teamAttackSpeed'], remove: ['speed']},
  1041400: {add: ['allyShield', 'allySpeed', 'allyCleanse'], remove: ['freeMove', 'selfShield', 'speed']},
  1041500: {add: ['allyHeal', 'allyGuard', 'displace', 'localControl', 'teamArea'], remove: ['selfHeal']},
  1055100: {add: ['allyRevive'], remove: ['allyHeal']},
  1058200: {add: ['projectile']},
  1058500: {add: ['area', 'projectile', 'setup']},
  1064200: {add: ['selfShield', 'projectile', 'reset', 'setup']},
  1064310: {add: ['invulnerable']},
  1064400: {add: ['freeMove', 'slow']},
  1064500: {add: ['sleep']},
  1067400: {add: ['enemyMove', 'setup'], remove: ['freeMove']},
  1067500: {add: ['invulnerable', 'area']},
  1073500: {add: ['allyInvulnerable', 'teamArea'], remove: ['invulnerable']},
  1085500: {add: ['airborne', 'area']},
  1087200: {add: ['area', 'projectile', 'setup']},
};

export const skillMeasurements = {
  1033410: {patch: '13.2', note: '3982', values: {control: .8}},
  1034400: {patch: '13.2', note: '3982', values: {range: 8.5}},
  1048600: {patch: '13.2', note: '3982', values: {cooldown: 8}},
  1085500: {patch: '13.1', note: '3969', values: {range: 5.5, control: 1}},
  1087200: {patch: '13.2', note: '3982', values: {range: 8.5, alternateRange: 7.3}},
};
