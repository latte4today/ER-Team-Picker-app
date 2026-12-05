import { skinTemplates } from "./skinTemplates.js";
import { intrinsicEffectTags } from "./combatEffects.js";

export const roles = [
  { id: "frontline", label: "탱커" },
  { id: "bruiser", label: "브루저" },
  { id: "ranged", label: "원거리 딜러" },
  { id: "assassin", label: "암살자" },
  { id: "mage", label: "스킬 딜러" },
  { id: "support", label: "서포터" },
];

export const weaponTypes = {
  dagger: { label: "단검", range: "melee" },
  two_handed_sword: { label: "양손검", range: "melee" },
  axe: { label: "도끼", range: "melee" },
  dual_swords: { label: "쌍검", range: "melee" },
  pistol: { label: "권총", range: "ranged" },
  assault_rifle: { label: "돌격소총", range: "ranged" },
  sniper_rifle: { label: "저격총", range: "ranged" },
  rapier: { label: "레이피어", range: "melee" },
  spear: { label: "창", range: "melee" },
  hammer: { label: "망치", range: "melee" },
  bat: { label: "방망이", range: "melee" },
  throw: { label: "투척", range: "ranged" },
  shuriken: { label: "암기", range: "ranged" },
  bow: { label: "활", range: "ranged" },
  crossbow: { label: "석궁", range: "ranged" },
  glove: { label: "글러브", range: "melee" },
  tonfa: { label: "톤파", range: "melee" },
  guitar: { label: "기타", range: "ranged" },
  nunchaku: { label: "쌍절곤", range: "melee" },
  whip: { label: "채찍", range: "melee" },
  camera: { label: "카메라", range: "ranged" },
  arcana: { label: "아르카나", range: "ranged" },
  vf_prosthetic: { label: "VF 의수", range: "melee" },
  flex: { label: "통합", range: "hybrid" },
  unknown: { label: "무기 확인 필요", range: "unknown" },
};

function c(id, name, role, tags, damage = "skill", difficulty = 3) {
  return { id, name, role, tags, damage, difficulty };
}

export const characters = [
  c("garnet", "가넷", "frontline", ["durable", "initiate", "cc"], "hybrid", 3),
  c("nadine", "나딘", "ranged", ["sustained", "range", "objective"], "basic", 4),
  c("nathapon", "나타폰", "mage", ["poke", "zone", "cc"], "skill", 4),
  c("nia", "니아", "mage", ["poke", "burst", "focus"], "skill", 3),
  c("nicky", "니키", "frontline", ["initiate", "cc", "durable"], "hybrid", 3),
  c("daniel", "다니엘", "assassin", ["burst", "dive", "focus", "pick"], "skill", 4),
  c("darko", "다르코", "frontline", ["initiate", "cc", "durable"], "hybrid", 3),
  c("debi_marlene", "데비&마를렌", "bruiser", ["dive", "sustained", "mobility"], "basic", 4),
  c("tia", "띠아", "mage", ["poke", "zone", "cc"], "skill", 4),
  c("laura", "라우라", "bruiser", ["dive", "burst", "focus"], "skill", 4),
  c("lenox", "레녹스", "frontline", ["initiate", "peel", "cc", "durable"], "skill", 2),
  c("leni", "레니", "support", ["peel", "cc", "utility", "speedBoost"], "skill", 3),
  c("leon", "레온", "bruiser", ["dive", "cc", "durable"], "hybrid", 2),
  c("rozzi", "로지", "ranged", ["sustained", "mobility", "burst"], "basic", 4),
  c("lucia", "루치아", "mage", ["poke", "range", "burst", "cc"], "skill", 4),
  c("luke", "루크", "bruiser", ["dive", "sustained", "duel"], "basic", 2),
  c("lenore", "르노어", "mage", ["poke", "zone", "utility"], "skill", 4),
  c("li_dailin", "리 다이린", "bruiser", ["dive", "cc", "duel"], "hybrid", 3),
  c("rio", "리오", "ranged", ["sustained", "range", "objective"], "basic", 4),
  c("martina", "마르티나", "ranged", ["range", "objective", "utility"], "basic", 4),
  c("mai", "마이", "frontline", ["peel", "shield", "durable"], "skill", 3),
  c("markus", "마커스", "frontline", ["initiate", "cc", "durable"], "hybrid", 3),
  c("magnus", "매그너스", "frontline", ["initiate", "cc", "durable"], "hybrid", 2),
  c("meissa", "메이사", "ranged", ["sustained", "range", "poke", "mobility"], "hybrid", 3),
  c("mirka", "미르카", "bruiser", ["dive", "burst", "mobility"], "hybrid", 3),
  c("vanya", "바냐", "mage", ["poke", "selfShield", "zone", "mobility"], "skill", 3),
  c("barbara", "바바라", "mage", ["zone", "poke", "objective"], "skill", 4),
  c("bernice", "버니스", "ranged", ["range", "cc", "sustained"], "basic", 3),
  c("blair", "블레어", "bruiser", ["poke", "zone", "burst"], "skill", 3),
  c("bianca", "비앙카", "mage", ["burst", "zone", "sustain"], "skill", 4),
  c("bihyung", "비형", "bruiser", ["burst", "dive", "mobility", "focus"], "skill", 4),
  c("charlotte", "샬럿", "support", ["healing", "shield", "peel"], "skill", 2),
  c("seres", "세레스", "frontline", ["peel", "shield", "utility", "cc", "durable", "mobility"], "skill", 3),
  c("celine", "셀린", "mage", ["burst", "zone", "poke"], "skill", 5),
  c("sho", "쇼우", "frontline", ["durable", "peel", "sustained"], "hybrid", 3),
  c("shoichi", "쇼이치", "assassin", ["burst", "dive", "mobility", "hyperCarry"], "skill", 5),
  c("sua", "수아", "bruiser", ["cc", "durable", "sustained"], "skill", 3),
  c("shirin", "슈린", "bruiser", ["sustain", "duel", "mobility", "zone"], "skill", 3),
  c("sissela", "시셀라", "mage", ["poke", "burst", "zone", "cc"], "skill", 4),
  c("silvia", "실비아", "bruiser", ["mobility", "poke", "dive"], "hybrid", 5),
  c("adela", "아델라", "mage", ["zone", "burst", "cc"], "skill", 5),
  c("adriana", "아드리아나", "mage", ["zone", "poke", "objective"], "skill", 4),
  c("adina", "아디나", "mage", ["poke", "utility", "zone"], "skill", 5),
  c("arda", "아르다", "mage", ["poke", "cc", "zone"], "skill", 3),
  c("abigail", "아비게일", "bruiser", ["dive", "burst", "durable"], "skill", 3),
  c("aya", "아야", "ranged", ["sustained", "range", "objective"], "basic", 1),
  c("isol", "아이솔", "ranged", ["poke", "zone", "objective"], "basic", 3),
  c("isaac", "아이작", "bruiser", ["dive", "sustained", "pick"], "hybrid", 3),
  c("alex", "알렉스", "bruiser", ["dive", "burst", "focus"], "hybrid", 5),
  c("alonso", "알론소", "frontline", ["initiate", "cc", "durable"], "skill", 3),
  c("yan", "얀", "bruiser", ["dive", "cc", "durable"], "hybrid", 3),
  c("estelle", "에스텔", "frontline", ["peel", "shield", "cc", "durable"], "skill", 3),
  c("aiden", "에이든", "bruiser", ["dive", "burst", "mobility"], "hybrid", 4),
  c("echion", "에키온", "bruiser", ["dive", "sustained", "durable"], "skill", 4),
  c("elena", "엘레나", "frontline", ["initiate", "cc", "durable"], "skill", 3),
  c("emma", "엠마", "mage", ["poke", "cc", "utility"], "skill", 4),
  c("johann", "요한", "support", ["healing", "shield", "peel", "utility", "speedBoost"], "skill", 2),
  c("william", "윌리엄", "ranged", ["sustained", "poke", "objective"], "basic", 4),
  c("yumin", "유민", "mage", ["utility", "poke", "focus"], "skill", 3),
  c("justina", "유스티나", "mage", ["range", "burst", "mobility"], "skill", 3),
  c("yuki", "유키", "bruiser", ["engage", "cc", "burst", "duel"], "hybrid", 2),
  c("irem", "이렘", "mage", ["poke", "mobility", "utility"], "skill", 4),
  c("eva", "이바", "mage", ["poke", "range", "zone"], "skill", 3),
  c("istvan", "이슈트반", "bruiser", ["dive", "durable", "sustained"], "hybrid", 3),
  c("ian", "이안", "bruiser", ["burst", "dive", "focus"], "skill", 4),
  c("eleven", "일레븐", "frontline", ["initiate", "cc", "durable"], "skill", 2),
  c("zahir", "자히르", "mage", ["poke", "cc", "range"], "skill", 4),
  c("jackie", "재키", "bruiser", ["dive", "sustained", "mobility"], "basic", 2),
  c("jenny", "제니", "ranged", ["poke", "burst", "mobility"], "skill", 3),
  c("tsubame", "츠바메", "ranged", ["burst", "mobility", "focus"], "skill", 5),
  c("camilo", "카밀로", "bruiser", ["dive", "sustained", "mobility"], "basic", 4),
  c("katja", "카티야", "ranged", ["range", "burst", "pick"], "basic", 3),
  c("karla", "칼라", "mage", ["poke", "range", "cc"], "skill", 4),
  c("cathy", "캐시", "assassin", ["burst", "dive", "mobility", "pick"], "skill", 3),
  c("kenneth", "케네스", "bruiser", ["dive", "durable", "sustained"], "hybrid", 3),
  c("coreline", "코렐라인", "mage", ["poke", "zone", "utility"], "skill", 4),
  c("chloe", "클로에", "ranged", ["poke", "sustained", "utility"], "skill", 4),
  c("craver", "크레이버", "mage", ["poke", "burst", "mobility", "focus"], "skill", 4),
  c("chiara", "키아라", "bruiser", ["dive", "durable", "sustained"], "skill", 3),
  c("tazia", "타지아", "mage", ["poke", "zone", "burst"], "skill", 4),
  c("theodore", "테오도르", "ranged", ["poke", "shield", "range", "utility"], "skill", 3),
  c("fenrir", "펜리르", "bruiser", ["dive", "sustained", "durable"], "hybrid", 3),
  c("felix", "펠릭스", "bruiser", ["dive", "sustained", "mobility"], "basic", 4),
  c("priya", "프리야", "support", ["shield", "healing", "cc", "utility"], "skill", 3),
  c("fiora", "피오라", "bruiser", ["dive", "duel", "sustained"], "basic", 3),
  c("piolo", "피올로", "bruiser", ["dive", "cc", "mobility"], "hybrid", 4),
  c("hart", "하트", "ranged", ["sustained", "poke", "mobility"], "basic", 3),
  c("haze", "헤이즈", "mage", ["poke", "burst", "range"], "skill", 3),
  c("henry", "헨리", "mage", ["range", "poke", "objective"], "skill", 3),
  c("hyunwoo", "현우", "bruiser", ["initiate", "cc", "durable", "focus"], "hybrid", 2),
  c("hyejin", "혜진", "mage", ["poke", "cc", "burst"], "skill", 4),
  c("hisui", "히스이", "bruiser", ["burst", "dive", "focus"], "skill", 4),
];

export const characterWeapons = {
  abigail: ["axe"],
  adela: ["rapier", "bat"],
  adriana: ["throw"],
  adina: ["arcana"],
  aiden: ["two_handed_sword"],
  alex: ["flex"],
  alonso: ["glove"],
  arda: ["arcana"],
  aya: ["pistol", "assault_rifle", "sniper_rifle"],
  barbara: ["pistol"],
  bernice: ["sniper_rifle"],
  bianca: ["arcana"],
  bihyung: ["bat"],
  blair: ["dual_swords"],
  camilo: ["dual_swords", "rapier"],
  cathy: ["dagger", "dual_swords"],
  celine: ["throw"],
  charlotte: ["arcana"],
  chiara: ["rapier"],
  chloe: ["shuriken"],
  coreline: ["arcana"],
  craver: ["pistol"],
  daniel: ["dagger"],
  darko: ["bat"],
  debi_marlene: ["two_handed_sword"],
  echion: ["vf_prosthetic"],
  eleven: ["hammer"],
  elena: ["rapier"],
  emma: ["shuriken", "arcana"],
  estelle: ["axe"],
  eva: ["throw"],
  felix: ["spear"],
  fenrir: ["glove"],
  fiora: ["two_handed_sword", "rapier", "spear"],
  garnet: ["bat"],
  hart: ["guitar"],
  haze: ["assault_rifle"],
  henry: ["shuriken"],
  hisui: ["two_handed_sword"],
  hyejin: ["shuriken", "bow"],
  hyunwoo: ["glove", "tonfa"],
  ian: ["dagger"],
  irem: ["throw"],
  isaac: ["tonfa"],
  isol: ["pistol", "assault_rifle"],
  istvan: ["spear"],
  jackie: ["dagger", "two_handed_sword", "axe", "dual_swords"],
  jenny: ["pistol"],
  johann: ["arcana"],
  justina: ["crossbow"],
  karla: ["crossbow"],
  katja: ["sniper_rifle"],
  kenneth: ["axe"],
  laura: ["whip"],
  leni: ["pistol"],
  lenore: ["guitar"],
  lenox: ["whip"],
  leon: ["glove", "tonfa"],
  li_dailin: ["glove", "nunchaku"],
  lucia: ["sniper_rifle"],
  luke: ["bat"],
  magnus: ["hammer", "bat"],
  mai: ["whip"],
  markus: ["axe", "hammer"],
  martina: ["camera"],
  meissa: ["bow"],
  mirka: ["hammer"],
  nadine: ["bow", "crossbow"],
  nathapon: ["camera"],
  nia: ["pistol"],
  nicky: ["glove"],
  piolo: ["nunchaku"],
  priya: ["guitar"],
  rio: ["bow"],
  rozzi: ["pistol"],
  seres: ["two_handed_sword"],
  shirin: ["rapier"],
  sho: ["dagger", "spear"],
  shoichi: ["dagger"],
  silvia: ["pistol"],
  sissela: ["throw", "shuriken"],
  sua: ["hammer", "bat"],
  tazia: ["shuriken"],
  theodore: ["sniper_rifle"],
  tia: ["bat"],
  tsubame: ["shuriken"],
  vanya: ["arcana"],
  william: ["throw"],
  yan: ["glove", "tonfa"],
  yuki: ["two_handed_sword", "dual_swords"],
  yumin: ["arcana"],
  zahir: ["throw", "shuriken"],
};

const emptyCcProfile = {
  targeted: 0,
  nonTarget: 0,
  single: 0,
  veryNarrow: 0,
  narrow: 0,
  medium: 0,
  wide: 0,
  conditional: 0,
};

function cc(profile) {
  return { ...emptyCcProfile, ...profile };
}

export const ccProfiles = {
  // Q2: directional stun (5m x 1.3m). W: radial knockback + slow (3.75m).
  // Count W once; its slow and displacement share a cast. E targets an ally,
  // and R shields allies, so neither is targeted enemy CC.
  seres: cc({ nonTarget: 2, narrow: 1, medium: 1 }),
  garnet: cc({ nonTarget: 3, medium: 1, single: 2 }),
  nathapon: cc({ nonTarget: 3, medium: 2, single: 1 }),
  nia: cc({ nonTarget: 2, narrow: 2 }),
  nicky: cc({ targeted: 1, nonTarget: 1, single: 1, medium: 1 }),
  darko: cc({ targeted: 1, nonTarget: 1, single: 1, medium: 1 }),
  debi_marlene: cc({ nonTarget: 2, medium: 1, narrow: 1 }),
  tia: cc({ nonTarget: 2, wide: 1, medium: 1 }),
  laura: cc({ nonTarget: 2, narrow: 1, medium: 1 }),
  lenox: cc({ nonTarget: 2, medium: 1, single: 1 }),
  leni: cc({ nonTarget: 2, narrow: 2 }),
  leon: cc({ nonTarget: 2, narrow: 1, wide: 1 }),
  lucia: cc({ nonTarget: 2, narrow: 1, single: 1 }),
  luke: cc({ nonTarget: 1, veryNarrow: 1 }),
  lenore: cc({ nonTarget: 3, medium: 2, single: 1 }),
  li_dailin: cc({ nonTarget: 1, single: 1 }),
  martina: cc({ nonTarget: 2, narrow: 1, medium: 1 }),
  mai: cc({ nonTarget: 1, medium: 1 }),
  markus: cc({ nonTarget: 2, single: 1, medium: 1 }),
  magnus: cc({ targeted: 1, single: 1, conditional: 1 }),
  mirka: cc({ nonTarget: 3, medium: 3 }),
  vanya: cc({ nonTarget: 1, wide: 1 }),
  barbara: cc({ nonTarget: 2, medium: 2 }),
  bernice: cc({ nonTarget: 2, veryNarrow: 1, medium: 1 }),
  bianca: cc({ nonTarget: 1, single: 1 }),
  bihyung: cc({ nonTarget: 1, medium: 1 }),
  celine: cc({ nonTarget: 1, medium: 1 }),
  sho: cc({ nonTarget: 1, medium: 1 }),
  sua: cc({ nonTarget: 2, single: 1, narrow: 1 }),
  sissela: cc({ nonTarget: 1, single: 1 }),
  silvia: cc({ nonTarget: 1, narrow: 1 }),
  adela: cc({ nonTarget: 2, narrow: 2 }),
  adina: cc({ nonTarget: 1, narrow: 1 }),
  arda: cc({ nonTarget: 3, medium: 2, narrow: 1 }),
  aya: cc({ nonTarget: 1, wide: 1 }),
  isol: cc({ nonTarget: 1, single: 1 }),
  isaac: cc({ nonTarget: 1, narrow: 1 }),
  alex: cc({ nonTarget: 2, narrow: 1, medium: 1 }),
  alonso: cc({ targeted: 2, nonTarget: 1, single: 2, wide: 1 }),
  yan: cc({ nonTarget: 2, narrow: 2 }),
  estelle: cc({ targeted: 1, nonTarget: 2, single: 2, wide: 1 }),
  aiden: cc({ nonTarget: 2, medium: 2 }),
  echion: cc({ nonTarget: 1, medium: 1, conditional: 1 }),
  elena: cc({ nonTarget: 1, wide: 1, conditional: 1 }),
  emma: cc({ targeted: 1, nonTarget: 1, medium: 1, narrow: 1 }),
  johann: cc({ nonTarget: 1, medium: 1 }),
  william: cc({ nonTarget: 1, narrow: 1 }),
  yumin: cc({ nonTarget: 2, medium: 1, wide: 1 }),
  yuki: cc({ targeted: 1, single: 1 }),
  irem: cc({ nonTarget: 2, narrow: 1, medium: 1 }),
  eva: cc({ nonTarget: 1, medium: 1 }),
  istvan: cc({ nonTarget: 1, medium: 1 }),
  ian: cc({ nonTarget: 2, narrow: 1, medium: 1 }),
  eleven: cc({ nonTarget: 2, medium: 2 }),
  zahir: cc({ nonTarget: 1, medium: 1 }),
  jenny: cc({ nonTarget: 1, medium: 1 }),
  camilo: cc({ nonTarget: 1, medium: 1, conditional: 1 }),
  cathy: cc({ nonTarget: 1, narrow: 1 }),
  kenneth: cc({ nonTarget: 2, medium: 2 }),
  coreline: cc({ nonTarget: 1, medium: 1 }),
  chloe: cc({ nonTarget: 1, medium: 1 }),
  craver: cc({ nonTarget: 2, narrow: 2, conditional: 1 }),
  chiara: cc({ nonTarget: 1, single: 1 }),
  tazia: cc({ nonTarget: 1, narrow: 1 }),
  theodore: cc({ nonTarget: 1, medium: 1 }),
  fenrir: cc({ targeted: 1, nonTarget: 1, single: 2 }),
  felix: cc({ nonTarget: 2, narrow: 1, medium: 1 }),
  priya: cc({ nonTarget: 1, wide: 1 }),
  fiora: cc({ nonTarget: 1, narrow: 1 }),
  piolo: cc({ nonTarget: 1, single: 1 }),
  haze: cc({ nonTarget: 1, narrow: 1 }),
  henry: cc({ nonTarget: 2, wide: 1, medium: 1 }),
  hyunwoo: cc({ nonTarget: 1, medium: 1 }),
  hyejin: cc({ nonTarget: 2, medium: 2 }),
  hisui: cc({ nonTarget: 1, single: 1 }),
};

// 이니시에이터 강도 (0–5): 높을수록 먼저 교전을 열 수 있는 능력이 강함
// 2 이상이면 "initiate" 태그가 자동으로 추가됨
const initiateStrengths = {
  seres: 2, // Short Q dash + Q2 stun; primarily protects allies with W/E/R.
  lenox: 5,
  garnet: 4, alonso: 4, elena: 4,
  nicky: 3, darko: 3, markus: 3, magnus: 3, mirka: 3, eleven: 3, laura: 3, hyunwoo: 3,
  debi_marlene: 2, tia: 2, nathapon: 2, nia: 2, barbara: 2, bernice: 2, bianca: 2,
  bihyung: 2, sua: 2, sissela: 2, adela: 2, arda: 2, alex: 2, yan: 2, estelle: 2,
  ian: 2, cathy: 2, kenneth: 2, theodore: 2, mai: 2, martina: 2, leni: 2, leon: 2,
  daniel: 2, jackie: 1,
};

// 탈출 강도 (0–5): 교전 진입 후 빠져나오는 능력
const escapeStrengths = {
  meissa: 3, // Energy Shift
  daniel: 4, shoichi: 3, jackie: 2, cathy: 2,
};

const shortRangeDealerIds = new Set([
  "rozzi",
  "bernice",
  "barbara",
  // silvia는 bruiser — ranged 원딜이 아니므로 제외 (weaponBalance 과도 보너스 방지)
  "henry",
  "hart",
  "tazia",
  "karla",
  "tsubame",
  "jenny",
]);

// 사거리 점수 도출 (역할 + 무기 기반, 1–5)
function deriveRangeScore(role, weapon, characterId) {
  if (role === "ranged") {
    if (shortRangeDealerIds.has(characterId)) return 2;
    if (weapon === "sniper_rifle") return 5;
    return 4;
  }
  if (role === "mage") return 3;
  if (role === "support") return 2;
  return 1; // frontline, bruiser, assassin
}

const tankVariantIds = new Set([
  "seres:two_handed_sword",
  "estelle:axe",
  "alonso:glove",
  "sho:dagger",
  "sho:spear",
  "elena:rapier",
  "lenox:whip",
  "magnus:hammer",
  "mai:whip",
  "eleven:hammer",
  "mirka:hammer",
  "garnet:bat",
  "markus:hammer",
  "markus:axe",
]);

const frontAverageDamageByVariant = {
  "alonso:glove": 11637,
  "estelle:axe": 10725,
  "sho:dagger": 11007,
  "sho:spear": 10402,
  "elena:rapier": 11816,
  "lenox:whip": 9594,
  "mai:whip": 9574,
  "eleven:hammer": 7742,
  "magnus:hammer": 13960,
  "mirka:hammer": 12829,
  "garnet:bat": 9533,
  "markus:axe": 11261,
  "markus:hammer": 11547,
  "magnus:bat": 12836,
};

function frontDamageBucket(variantId) {
  const damage = frontAverageDamageByVariant[variantId];
  if (!damage) return undefined;
  if (damage >= 11000) return "high";
  if (damage < 10000) return "low";
  return "medium";
}

const highAverageDamageFrontVariantIds = new Set([
  "debi_marlene:two_handed_sword",
  "laura:whip",
  "luke:bat",
  "li_dailin:glove",
  "li_dailin:nunchaku",
  "silvia:pistol",
  "isaac:tonfa",
  "alex:flex",
  "aiden:two_handed_sword",
  "echion:vf_prosthetic",
  "yuki:two_handed_sword",
  "yuki:dual_swords",
  "istvan:spear",
  "jackie:two_handed_sword",
  "jackie:axe",
  "jackie:dual_swords",
  "camilo:dual_swords",
  "camilo:rapier",
  "kenneth:axe",
  "chiara:rapier",
  "felix:spear",
  "fiora:two_handed_sword",
  "fiora:rapier",
  "fiora:spear",
  "piolo:nunchaku",
  "hisui:two_handed_sword",
]);

const lowAverageDamageFrontVariantIds = new Set([
  "nicky:glove",
  "darko:bat",
  "leon:glove",
  "leon:tonfa",
  "shirin:rapier",
]);

const highAverageDamageBacklineVariantIds = new Set([
  "nadine:bow",
  "nadine:crossbow",
  "nathapon:camera",
  "nia:pistol",
  "rozzi:pistol",
  "rio:bow",
  "barbara:pistol",
  "celine:throw",
  "sissela:throw",
  "sissela:shuriken",
  "adriana:throw",
  "aya:sniper_rifle",
  "aya:assault_rifle",
  "isol:pistol",
  "isol:assault_rifle",
  "eva:throw",
  "zahir:throw",
  "zahir:shuriken",
  "jenny:pistol",
  "tsubame:shuriken",
  "katja:sniper_rifle",
  "karla:crossbow",
  "tazia:shuriken",
  "haze:assault_rifle",
  "henry:shuriken",
  "hyejin:shuriken",
  "hyejin:bow",
]);

const lowAverageDamageBacklineVariantIds = new Set([
  "lenore:guitar",
  "martina:camera",
  "bernice:sniper_rifle",
  "chloe:shuriken",
  "theodore:sniper_rifle",
  "coreline:arcana",
  "arda:arcana",
  "emma:arcana",
  "emma:shuriken",
  "vanya:arcana",
  "yumin:arcana",
]);

export const variantOverrides = {
  "nadine:bow": { role: "mage", damage: "skill", tags: ["poke", "range", "objective"] },
  "isol:pistol": { role: "mage", damage: "skill", tags: ["poke", "zone", "mobility"] },
  "aya:pistol": { role: "mage", damage: "skill", tags: ["poke", "mobility", "focus"] },
  "aya:sniper_rifle": { role: "mage", damage: "skill", tags: ["range", "burst", "poke"] },
  "aya:assault_rifle": { role: "ranged", damage: "basic", tags: ["sustained", "range", "objective"] },
  "jackie:dagger": { role: "assassin", tags: ["burst", "dive", "focus", "pick"] },
  "magnus:bat": { tags: ["dive", "cc", "durable"] },
  "cathy:dagger": { tags: ["burst", "cc", "initiate", "pick"], initiateStrength: 3 },
  "cathy:dual_swords": { tags: ["burst", "cc", "dive", "pick"], initiateStrength: 1 },
};

characters.forEach((character) => {
  character.weapons = characterWeapons[character.id] ?? ["unknown"];
  character.image = `assets/characters/mini/${character.id}.png`;
  character.imageTemplates = [character.image, ...(skinTemplates[character.id] ?? [])];
  character.ccProfile = ccProfiles[character.id] ?? emptyCcProfile;
});

export const characterVariants = characters.flatMap((character) =>
  character.weapons.map((weapon) => {
    const weaponType = weaponTypes[weapon] ?? weaponTypes.unknown;
    const override = variantOverrides[`${character.id}:${weapon}`] ?? {};
    const variantId = `${character.id}:${weapon}`;
    const role = tankVariantIds.has(variantId)
      ? "frontline"
      : override.role ?? (character.role === "frontline" ? "bruiser" : character.role);
    const frontDamage =
      role === "frontline" || role === "bruiser" || role === "assassin"
        ? frontDamageBucket(variantId) ??
          (highAverageDamageFrontVariantIds.has(variantId)
            ? "high"
            : lowAverageDamageFrontVariantIds.has(variantId)
              ? "low"
              : "medium")
        : undefined;
    const backlineDamage =
      role === "ranged" || role === "mage"
        ? highAverageDamageBacklineVariantIds.has(variantId)
          ? "high"
          : lowAverageDamageBacklineVariantIds.has(variantId)
            ? "low"
            : "medium"
        : undefined;
    const initiateStrength = override.initiateStrength ?? initiateStrengths[character.id] ?? 0;
    const escapeStrength = override.escapeStrength ?? escapeStrengths[character.id] ?? 0;
    const rangeScore = override.rangeScore ?? deriveRangeScore(role, weapon, character.id);
    const baseTags = override.tags ?? character.tags;
    const tags = [
      ...baseTags,
      ...(!baseTags.includes("initiate") && initiateStrength >= 2 ? ["initiate"] : []),
      ...(shortRangeDealerIds.has(character.id) ? ["short_range_dealer"] : []),
    ];
    return {
      ...character,
      ...override,
      variantId,
      characterId: character.id,
      role,
      weapon,
      weaponLabel: weaponType.label,
      weaponStyle: weaponType.style ?? "",
      weaponRange: weaponType.range,
      frontAverageDamage: frontAverageDamageByVariant[variantId],
      frontDamage,
      backlineDamage,
      ccProfile: ccProfiles[character.id] ?? emptyCcProfile,
      roleProfile: { initiate: initiateStrength, escape: escapeStrength, range: rangeScore },
      tags: intrinsicEffectTags(character.id, [...new Set(tags)]),
    };
  }),
);

export const synergyPairs = {
  "lenox:hart": 8.8,
  "lenox:rio": 8.4,
  "lenox:haze": 8.1,
  "hyunwoo:sissela": 8.0,
  "hyunwoo:aya": 7.6,
  "estelle:rio": 8.6,
  "estelle:hart": 8.2,
  "estelle:shoichi": 7.8,
  "hart:yuki": 7.9,
  "hart:cathy": 7.5,
  "aya:chiara": 7.7,
  "rio:yuki": 8.0,
  "sissela:jackie": 7.9,
  "haze:jackie": 7.8,
  "adriana:hyunwoo": 8.1,
  "theodore:jackie": 7.8,
  "theodore:chiara": 7.7,
};

export const roleNames = Object.fromEntries(roles.map((role) => [role.id, role.label]));
