import {calibratedRankScore, rankBaseline, isValidRankStat} from './rankQuality.js';
import {preseasonTeamExamples} from './preseason.js';
import {currentSeason, setSeasonState, isCurrentSeason, isRankedOpeningWeek} from './seasonContext.js';
import {mountDraftAssist} from './draftAssist.js';
import { metaMovementRows, movementBar } from "./metaMovement.js";
import { hasFullRankedBaseline } from "./characterAvailability.js";
import { metaTrends as bundledMetaTrends } from "./metaTrends.js";
import {preseasonReference, recentCohort, recentCoreRows, recentCoreUsage, recentMetaVersion, recentRankingEvidence, recentStrengthCorrection, PRESEASON_META_POLICY} from './recentMeta.js';
import {renderRecentEvidence, renderRecentDashboard} from './recentMetaView.js';
import { characterVariants, roleNames, roles } from "./data.js";
import {
  feedbackWindowKey,
  getFeedbackEntry,
  hasRecentFeedback,
  loadPendingRemoteFeedback,
  markRecentFeedback,
  queueRemoteFeedback,
  recordFeedback,
  recoverLocalFeedbackToPendingQueue,
  removePendingRemoteFeedback,
  updatePendingRemoteFeedback,
} from "./feedback.js";
import { matchesKoreanSearch } from "./koreanSearch.js";
import { DAK_META_SOURCE, rankerCandidateStats, rankerCompositionStats } from "./metaData.js";
import { evaluateCandidate, recommend, teamFitScore, updateOfficialStats, effectiveCombatTeam, updateTournamentStats, updateRecentMeta } from "./recommender.js";
import { tournamentBuilds as bundledTournamentBuilds } from "./tournamentMeta.js";
import { matchupGuidance, createMatchupRotation } from "./matchupGuidance.js";
import { combatRangeOf } from "./combatEffects.js";
import { teamCombatPlan } from "./teamConcepts.js";
import { characterSynergies } from "./characterSynergies.js";
import { pairSynergyLiftMeta } from "./pairSynergyLift.js";
import { characterDescription } from "./characterDescriptions.js";
import { observedCharacterCompositions } from "./characterCompositions.js";
import { loadRosterPresets, saveRosterPresets, escapePresetName } from "./rosterPresets.js";
import {
  OFFICIAL_MATCH_SOURCE as bundledOfficialSource,
  officialCandidateStatsByTier as bundledOfficialCandidateStatsByTier,
  officialCompositionStatsByTier as bundledOfficialCompositionStatsByTier,
  officialTraitBuildStatsByTier as bundledOfficialTraitBuildStatsByTier,
} from "./officialMatchStats.js";
import { coreIconPath, topCoreRowsForVariant, normalizeCoreName } from "./traitMeta.js";
import { officialPairSynergyLift } from "./pairSynergyLift.js";
import { teamMetricProfile, teamMetricTags } from "./characterMetrics.js";
import { renderSkillAnalysis, renderSkillCatalog, renderSkillComparison, renderTraitReference } from "./skillAnalysisView.js";
import {rankedTeamBucket, rankedTeamTrends, rankedTeamVersion, rankedTrioEvidence, setRankedTeamSnapshot, topRankedTrios} from "./rankedTeams.js";
import {
  helpsMeleeEngage,
  isCounterOnlyRanged,
  isFirstEngageStyle,
  isGuardOnly,
  isGuardSometimesEngage,
  isPokeThenEngage,
  likesDiveFollow,
} from "./combatProfiles.js";
import { applyTranslations, getLanguage, hasStoredLanguage, setLanguage, t } from "./i18n/index.js";
import { loadPopularFeedback, loadRemoteFeedback, recordRemoteFeedback, submitContactMessage } from "./supabaseFeedback.js";
import { appVersion, releaseConfig } from "./updateConfig.js?v=0.3.9";
import { createViewScheduler } from "./viewScheduler.js";
import { personalPickEvidence, playerComparisonSeason } from "./playerHistory.js";

const isElectron = /electron/i.test(navigator.userAgent);

const selectedIds = new Set();
let activeRole = "all";
let activeRankRole = "all";
let activeTrendSize = 2;
let officialStatsSource = bundledOfficialSource;
let metaTrends = bundledMetaTrends;
let officialCandidateStatsByTier = bundledOfficialCandidateStatsByTier;
let officialCompositionStatsByTier = bundledOfficialCompositionStatsByTier;
let officialTraitBuildStatsByTier = bundledOfficialTraitBuildStatsByTier;

// ── Trait (core) helpers ──────────────────────────────────────────────────────
// Each character realistically runs only 1–3 cores; derive them from collected
// trait-build stats so the picker can default to the meta core and offer choices.
const CORE_MAX_CHOICES = 3;
const CORE_MIN_GAMES = 30;

function traitBuildRowsForVariant(variantId, tier) {
  if (!isCurrentSeason(officialStatsSource)) return [];
  const bucket = officialBucketForTier(tier);
  const byBucket = officialTraitBuildStatsByTier?.[bucket] ?? {};
  const all = officialTraitBuildStatsByTier?.all ?? {};
  const characterId = String(variantId).split(":")[0];
  const rows = byBucket[variantId] ?? all[variantId] ?? byBucket[characterId] ?? all[characterId];
  return Array.isArray(rows) ? rows : [];
}

function topCoresForVariant(variantId, tier, { limit = CORE_MAX_CHOICES, minGames = CORE_MIN_GAMES } = {}) {
  const rows = traitBuildRowsForVariant(variantId, tier);
  const usage = recentCoreUsage(variantId, tier);
  return topCoreRowsForVariant(variantId, recentCoreRows(variantId, tier, rows), { limit: usage ? Infinity : limit, minGames })
    .sort((a,b) => usage ? (usage.get(String(b.core)) ?? 0) - (usage.get(String(a.core)) ?? 0) : b.games - a.games)
    .slice(0, limit)
    .map((row) => ({
      core: row.core,
      name: row.name,
      games: row.games,
      winRate: row.winRate,
      top3Rate: row.top3Rate,
      basicShare: row.basicDamageShare,
      skillShare: row.skillDamageShare,
      avgCcTime: row.avgCcTime,
      avgDmgFrom: row.avgDamageFromPlayer,
    }));
}

function defaultCoreForVariant(variantId, tier) {
  return topCoresForVariant(variantId, tier, { limit: 1 })[0] ?? null;
}

// Korean core-trait name -> icon slug in assets/traits/ (run tools/import_trait_images.mjs once)
const TRAIT_IMAGE = {
  "취약": "frailty-infliction", "흡혈마": "vampiric-bloodline", "아드레날린": "adrenaline", "액셀러레이터": "accelerator",
  "스텔라 차지": "stellar-charge", "도깨비불": "ghost-light", "벽력": "red-sprite", "와류": "siphon-maelstrom",
  "금강": "diamond-shard", "불괴": "ironclad", "빛의 수호": "heavy-kneepads", "응징": "bitter-retribution",
  "초재생": "healing-factor", "증폭 드론": "amplification-drone", "치유 드론": "healing-drone", "헌신": "sentinel",
};

function traitImage(name) {
  return coreIconPath(name);
}

function clampNumber(value, min, max) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

function compositionQualityScore(rawScore, { divisor = 1 } = {}) {
  const normalized = (Number(rawScore) || 0) / Math.max(1, divisor);
  // 70+x*9는 바닥이 70 근처라 거의 모든 조합이 B에 몰렸다. 중심을 낮추고
  // 기울기를 키워 등급 변별을 넓힘(약한 조합은 C/D/E까지 내려갈 수 있게).
  const quality = 66 + normalized * 12;
  return Math.round(clampNumber(quality, 0, 100));
}

function compositionQualityGrade(score) {
  if (score >= 85) return "S";
  if (score >= 75) return "A";
  if (score >= 65) return "B";
  if (score >= 55) return "C";
  if (score >= 45) return "D";
  return "E";
}

function compositionQualityTone(score) {
  if (score >= 75) return "good";
  if (score >= 55) return "ok";
  return "weak";
}

function qualityBadge(rawScore, { divisor = 1, compact = false } = {}) {
  const score = compositionQualityScore(rawScore, { divisor });
  const grade = compositionQualityGrade(score);
  const tone = compositionQualityTone(score);
  const raw = Number.isFinite(Number(rawScore)) ? Number(rawScore).toFixed(1) : "-";
  const compactClass = compact ? " compact" : "";
  return `
    <strong class="quality-score quality-${tone}${compactClass}" title="내부 점수 ${raw}">
      <span>${score}</span>
      <small>${grade}</small>
    </strong>
  `;
}

// Small "recommended core" chip (icon + name) for recommendation cards.
function traitChip(variantId, tier, preferredCore = null) {
  const core = preferredCore?.name ? preferredCore : defaultCoreForVariant(variantId, tier);
  if (!core?.name) return "";
  const img = traitImage(core.name);
  const icon = img ? `<img src="${img}" alt="">` : "";
  return `<span class="rec-core">${icon}<span>${core.name}</span></span>`;
}

function coreButtonsForSlot(slotIndex, variant, tier, extraClass = "", selectedCoreOverride = undefined) {
  if (!variant) return "";
  const cores = topCoresForVariant(variant.variantId, tier);
  if (cores.length === 0) return "";
  const selectedCore = selectedCoreOverride ?? slotCores[slotIndex] ?? cores[0]?.core ?? null;
  const className = ["chip-core-row", extraClass].filter(Boolean).join(" ");
  return `<span class="${className}">${cores
    .map((core) => {
      const img = traitImage(core.name);
      const active = String(core.core) === String(selectedCore) ? " active" : "";
      const title = core.name ?? "";
      const inner = `${img ? `<img src="${img}" alt="">` : ""}<span>${title}</span>`;
      return `<button type="button" class="chip-core-icon${active}" data-core-slot="${slotIndex}" data-core="${core.core}" aria-pressed="${Boolean(active)}" aria-label="${title}" title="${title}">${inner}</button>`;
    })
    .join("")}</span>`;
}

const characterGrid = document.querySelector("#character-grid");
const selectedTeam = document.querySelector("#selected-team");
const matchFeedback = document.querySelector("#match-feedback");
const recommendations = document.querySelector("#recommendations");
const playerHistoryForm = document.querySelector("#player-history-form");
const playerHistoryNickname = document.querySelector("#player-history-nickname");
const playerHistorySearch = document.querySelector("#player-history-search");
const playerHistoryClear = document.querySelector("#player-history-clear");
const playerHistoryStatus = document.querySelector("#player-history-status");
const playerHistoryEndpoint = isElectron
  ? "https://er-team-picker-app.vercel.app/api/player-history"
  : "/api/player-history";
let playerHistory = null;
let playerHistoryRequest = null;
let playerHistoryRevision = 0;
let playerHistoryMessage = null;
const recommendTitle = document.querySelector("#recommend-section h2");
const selectedCount = document.querySelector("#selected-count");
const clearButton = document.querySelector("#clear-button");
const searchInput = document.querySelector("#search-input");
const roleFilters = document.querySelector("#role-filters");
const detectedTeam = document.querySelector("#detected-team");
const tierSelect = document.querySelector("#tier-select");
const syncStatus = document.querySelector("#sync-status");
const manualSlots = document.querySelector("#manual-slots");
const settingsOpenButton = document.querySelector("#settings-open-button");
const settingsModal = document.querySelector("#settings-modal");
const settingsThemeToggle = document.querySelector("#settings-theme-toggle");
const settingsContactButton = document.querySelector("#settings-contact-button");
const playableModeButton = document.querySelector("#playable-mode-button");
const clearPlayableButton = document.querySelector("#clear-playable-button");
const playableStatus = document.querySelector("#playable-status");
const presetNameInput = document.querySelector("#playable-preset-name");
const presetSelect = document.querySelector("#playable-preset-select");
const savePresetButton = document.querySelector("#save-playable-preset-button");
const loadPresetButton = document.querySelector("#load-playable-preset-button");
const deletePresetButton = document.querySelector("#delete-playable-preset-button");
const contactModal = document.querySelector("#contact-modal");
const supportModal = document.querySelector("#support-modal");
const contactForm = document.querySelector("#contact-form");
const contactReply = document.querySelector("#contact-reply");
const contactMessage = document.querySelector("#contact-message");
const contactStatus = document.querySelector("#contact-status");
const updateCheckButton = document.querySelector("#update-check-button");
const updateStatus = document.querySelector("#update-status");
const appMain = document.querySelector(".app-main");
const sideTabs = document.querySelectorAll("[data-view]");
const topbarEyebrow = document.querySelector(".topbar .eyebrow");
const topbarTitle = document.querySelector(".topbar h1");
const unionPlayerGrid = document.querySelector("#union-player-grid");
const unionCharacterGrid = document.querySelector("#union-character-grid");
const unionRoleFilters = document.querySelector("#union-role-filters");
const unionSearchInput = document.querySelector("#union-search-input");
const unionResults = document.querySelector("#union-results");
const unionSummary = document.querySelector("#union-summary");
const unionClearButton = document.querySelector("#union-clear-button");
const unionConfirmButton = document.querySelector("#union-confirm-button");
const unionPresetPanel = document.querySelector("#union-preset-panel");
const languageGate = document.querySelector("#language-gate");
const tierGuideModal = document.querySelector("#tier-guide-modal");
const tierGuideSelect = document.querySelector("#tier-guide-select");
const tierGuideApply = document.querySelector("#tier-guide-apply");
const walkthroughOverlay = document.querySelector("#walkthrough-overlay");
const walkthroughSpotlight = document.querySelector("#walkthrough-spotlight");
const walkthroughCard = document.querySelector("#walkthrough-card");
const walkthroughStep = document.querySelector("#walkthrough-step");
const walkthroughTitle = document.querySelector("#walkthrough-title");
const walkthroughBody = document.querySelector("#walkthrough-body");
const walkthroughPrev = document.querySelector("#walkthrough-prev");
const walkthroughSkip = document.querySelector("#walkthrough-skip");
const walkthroughNext = document.querySelector("#walkthrough-next");

let activeSlot = null;
let recentlyAssignedVariantId = null;
let remoteFeedback = {};
let popularFeedback = [];
let isRefreshingRemote = false;
let isRefreshingPopular = false;
let isFlushingPendingFeedback = false;
let popularFeedbackLoaded = false;
let lastRemoteFeedbackKey = "";
let lastPromptedUpdateVersion = null;
let chosenPickId = null;
const submittedFeedbackKeys = new Set();
const slotAssignments = [null, null, null];
const slotCores = [null, null, null]; // per-slot chosen core code; null = use the meta default

function selectSlotCoreButton(button) {
  const slotIndex = Number(button.dataset.coreSlot);
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= slotCores.length) return;
  const variantId = slotAssignments[slotIndex];
  const core = String(button.dataset.core);
  if (!variantId || !topCoresForVariant(variantId, tierSelect.value, {limit:6,minGames:0}).some(row=>String(row.core)===core)) return;
  const scope = button.closest('#match-feedback') ? matchFeedback : detectedTeam;
  slotCores[slotIndex] = core;
  completeWalkthroughAction("trait");
  renderDetectedTeam();
  renderMatchFeedback();
  scheduleRenderRecommendations();
  scope.querySelector(`[data-core-slot="${slotIndex}"][data-core="${core}"]`)?.focus({preventScroll:true});
}

detectedTeam.addEventListener("click", (event) => {
  const btn = event.target.closest(".chip-core-icon");
  if (!btn) return;
  event.preventDefault();
  event.stopPropagation();
  selectSlotCoreButton(btn);
});

// Map of assigned variantId -> chosen core code (only user-overridden cores)
function selectedCoresMap() {
  const map = {};
  slotAssignments.forEach((variantId, i) => {
    if (variantId && slotCores[i]) map[variantId] = slotCores[i];
  });
  return map;
}

function coreInfoForSlot(slotIndex) {
  const variantId = slotAssignments[slotIndex];
  if (!variantId) return null;
  const tier = tierSelect?.value ?? "all";
  const core = slotCores[slotIndex] ?? defaultCoreForVariant(variantId, tier)?.core ?? null;
  if (!core) return null;
  return topCoresForVariant(variantId, tier, { limit: 6, minGames: 0 })
    .find((row) => String(row.core) === String(core)) ?? { core, name: String(core) };
}

function feedbackCandidateIdForSlot(slotIndex) {
  const variantId = slotAssignments[slotIndex];
  const core = slotCores[slotIndex] ?? coreInfoForSlot(slotIndex)?.core ?? null;
  return variantId && core ? `${variantId}#${core}` : variantId;
}

function coreInfoForMatchFeedback() {
  return coreInfoForSlot(0);
}

function feedbackCandidateIdForMatchFeedback() {
  const variantId = slotAssignments[0];
  const core = coreInfoForMatchFeedback()?.core ?? null;
  return variantId && core ? `${variantId}#${core}` : variantId;
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function dataSignature(value) {
  return hashString(stableJson(value ?? null));
}

function clearRecommendationCache() {
  recommendationCacheKey = "";
  recommendationCacheResults = null;
}

function scheduleRenderRecommendations(delay = 180) {
  if (recommendationDebounceTimer) {
    clearTimeout(recommendationDebounceTimer);
  }
  if (activeView === "setup" && selectedIds.size > 0 && recommendations.childElementCount === 0) {
    recommendations.innerHTML = `<div class="show-more-loading"><span class="show-more-spinner"></span>${t("recommend.calculating")}</div>`;
  }
  recommendationDebounceTimer = setTimeout(() => {
    recommendationDebounceTimer = 0;
    renderRecommendations();
  }, delay);
}

function matchFeedbackCoresMap() {
  return selectedCoresMap();
}

function baseFeedbackVariantId(id) {
  return String(id ?? "").trim().split("#")[0].split("@")[0];
}
const savedTheme = localStorage.getItem("er-team-picker-theme");
const tierGuideStorageKey = "er-team-picker-tier-guide-seen";
const walkthroughStorageKey = "er-team-picker-walkthrough-seen";
const walkthroughDisabledStorageKey = "er-team-picker-walkthrough-disabled";
const legacyPlayableStorageKey = "er-team-picker-playable-characters";
const playableStorageKey = "er-team-picker-playable-variants";
const unionStorageKey = "er-team-picker-union-rosters";
const savedPlayableVariants = JSON.parse(localStorage.getItem(playableStorageKey) ?? "[]");
const savedPlayableCharacters = JSON.parse(localStorage.getItem(legacyPlayableStorageKey) ?? "[]");
const playableVariantIds = new Set(savedPlayableVariants.length > 0
  ? savedPlayableVariants
  : characterVariants
    .filter((character) => savedPlayableCharacters.includes(character.characterId))
    .map((character) => character.variantId));
let playableEditMode = false;
const playablePresets = loadRosterPresets(localStorage, characterVariants.map(c => c.variantId));
// Both screens edit the same collection; applying a preset remains screen-specific.
const unionPresets = playablePresets;
let activeView = appMain?.dataset.view ?? "setup";
const navigationRenderer = createViewScheduler();
const selectionRenderer = createViewScheduler();
let translatedLanguage = null;
let recommendationSurfaceView = "setup";
const recommendationSurfaces = new Map();

function selectRecommendationSurface(view) {
  if (view === "union" || view === recommendationSurfaceView) return;
  const scrollTop = recommendations.scrollTop;
  const previous = document.createDocumentFragment();
  while (recommendations.firstChild) previous.appendChild(recommendations.firstChild);
  recommendationSurfaces.set(recommendationSurfaceView, { fragment: previous, scrollTop });
  const next = recommendationSurfaces.get(view);
  recommendations.replaceChildren(next?.fragment ?? document.createDocumentFragment());
  recommendations.scrollTop = next?.scrollTop ?? 0;
  recommendationSurfaceView = view;
  if (!recommendations.childElementCount) {
    recommendations.innerHTML = `<div class="show-more-loading" role="status">${t("recommend.calculating")}</div>`;
  }
}
let activeUnionPlayer = 0;
let activeUnionRole = "all";
let isUnionCalculating = false;
let recommendLimit = 12;
let fullTeamLimit = 5;
let unionComboLimit = 5;
let officialStatsVersion = "bundled";
let tournamentStatsVersion = "bundled";
let tournamentBuilds = bundledTournamentBuilds;
let recommendationDebounceTimer = 0;
let recommendationCacheKey = "";
let recommendationCacheResults = null;

// Lazy computation caches
let _fullTeamState = { status: "idle", compositions: [], anchorId: null };
let _unionComboCache = [];
let _unionResultKey = "";
const unionParticipatingPlayers = new Set([0, 1, 2]);
const savedUnionRosters = JSON.parse(localStorage.getItem(unionStorageKey) ?? "[]");
const unionRosters = Array.from({ length: 4 }, (_, index) => new Set(savedUnionRosters[index] ?? []));
const walkthroughSteps = [
  {
    view: "setup",
    selector: "#character-grid",
    completeSelector: "#recommendations",
    avoidSelector: "#character-grid",
    completeAvoidSelector: "#recommendations",
    title: "tutorial.step1.title",
    body: "tutorial.step1.body",
    isComplete: () => Boolean(slotAssignments[1] && slotAssignments[2]),
  },
  {
    view: "setup",
    selector: ".manual-slot.self-slot",
    completeSelector: "#recommendations",
    avoidSelector: ".manual-slot.self-slot",
    completeAvoidSelector: "#recommendations",
    title: "tutorial.step2.title",
    body: "tutorial.step2.body",
    isComplete: () => Boolean(slotAssignments[0]),
  },
  {
    view: "setup",
    selector: ".chosen-core-select, .detected-chip .chip-core-row",
    avoidSelector: ".chosen-core-select, .detected-chip .chip-core-row",
    placement: "top",
    title: "tutorial.step3.title",
    body: "tutorial.step3.body",
    isComplete: () => !document.querySelector(".chosen-core-select, .detected-chip .chip-core-row") || walkthroughCompletedActions.has("trait"),
  },
  {
    view: "setup",
    selector: "#feedback-section",
    avoidSelector: "#match-feedback [data-match-feedback]",
    title: "tutorial.step4.title",
    body: "tutorial.step4.body",
    isComplete: () => !document.querySelector("#match-feedback [data-match-feedback]") || walkthroughCompletedActions.has("feedback"),
  },
  {
    view: "setup",
    selector: "#playable-mode-button",
    avoidSelector: "#playable-mode-button",
    title: "tutorial.step5.title",
    body: "tutorial.step5.body",
    isComplete: () => playableEditMode || walkthroughCompletedActions.has("playable"),
  },
  {
    view: "setup",
    selector: ".playable-presets",
    avoidSelector: "#save-playable-preset-button",
    title: "tutorial.step6.title",
    body: "tutorial.step6.body",
    isComplete: () => walkthroughCompletedActions.has("preset"),
  },
  {
    view: "setup",
    selector: "[data-view='recommendations']",
    avoidSelector: "[data-view='recommendations']",
    title: "tutorial.step7.title",
    body: "tutorial.step7.body",
    isComplete: () => activeView === "recommendations",
  },
  {
    view: "recommendations",
    selector: "[data-view='union']",
    avoidSelector: "[data-view='union']",
    title: "tutorial.step8.title",
    body: "tutorial.step8.body",
    isComplete: () => activeView === "union",
  },
];
let walkthroughActive = false;
let walkthroughIndex = 0;
let walkthroughTarget = null;
let walkthroughAvoidTarget = null;
let walkthroughRefreshFrame = 0;
const walkthroughCompletedActions = new Set();
let characterRenderKey = "";
let setupRecommendationRenderKey = "";
let matchFeedbackRenderKey = "";

applyTranslations();
const splashEl = document.getElementById("splash-screen");
splashEl.classList.add("hidden");
setTimeout(() => { splashEl.hidden = true; }, 380);
document.getElementById("app-shell").style.opacity = "1";
if (!isElectron) {
  updateCheckButton.hidden = true;
  updateStatus.innerHTML = `
    <a class="web-download-btn" href="https://github.com/${releaseConfig.owner}/${releaseConfig.repo}/releases/latest" target="_blank" rel="noopener noreferrer">${t("web.downloadApp")}</a>
    <small>v${appVersion} · web</small>
  `;
}
if (!hasStoredLanguage()) {
  languageGate.hidden = false;
}

function openTierGuideModal() {
  if (!tierGuideModal || localStorage.getItem(tierGuideStorageKey) === "true") return;
  const body = tierGuideModal.querySelector('[data-i18n="tierGuide.body"]');
  if (body) body.textContent = t(currentSeason().phase === 'preseason' ? 'season.tierGuide' : 'tierGuide.body');
  tierGuideSelect.value = tierSelect.value;
  tierGuideModal.hidden = false;
  window.setTimeout(() => tierGuideSelect.focus(), 40);
}

function closeTierGuideModal({ remember = true } = {}) {
  if (!tierGuideModal) return;
  tierGuideModal.hidden = true;
  if (remember) localStorage.setItem(tierGuideStorageKey, "true");
  requestInitialWalkthrough();
}

function applyTierGuideSelection() {
  if (!tierGuideSelect) return;
  tierSelect.value = tierGuideSelect.value;
  closeTierGuideModal();
  renderRecommendations();
  refreshRemoteFeedbackIfNeeded();
}

function clearWalkthroughHighlight() {
  walkthroughTarget?.classList.remove("walkthrough-highlight");
  walkthroughTarget = null;
  walkthroughAvoidTarget = null;
  if (walkthroughSpotlight) walkthroughSpotlight.hidden = true;
}

function positionWalkthroughSpotlight(target) {
  if (!walkthroughSpotlight || !target) return;
  const rect = target.getBoundingClientRect();
  const pad = 3;
  walkthroughSpotlight.hidden = false;
  walkthroughSpotlight.style.left = `${Math.max(8, rect.left - pad)}px`;
  walkthroughSpotlight.style.top = `${Math.max(8, rect.top - pad)}px`;
  walkthroughSpotlight.style.width = `${Math.max(24, rect.width + pad * 2)}px`;
  walkthroughSpotlight.style.height = `${Math.max(24, rect.height + pad * 2)}px`;
}

function positionWalkthroughCard(target, avoidTarget = target, placement = "auto") {
  if (!walkthroughCard || !target) return;
  positionWalkthroughSpotlight(target);
  const rect = (avoidTarget ?? target).getBoundingClientRect();
  const margin = 14;
  const cardWidth = Math.min(360, window.innerWidth - margin * 2);
  walkthroughCard.style.width = `${cardWidth}px`;
  const cardHeight = walkthroughCard.offsetHeight || 220;

  const autoCandidates = [
    { left: rect.right + margin, top: rect.top },
    { left: rect.left - cardWidth - margin, top: rect.top },
    { left: rect.left, top: rect.bottom + margin },
    { left: rect.left, top: rect.top - cardHeight - margin },
    { left: window.innerWidth - cardWidth - margin, top: Math.max(margin, window.innerHeight * 0.16) },
    { left: margin, top: Math.max(margin, window.innerHeight * 0.16) },
    { left: window.innerWidth - cardWidth - margin, top: margin },
    { left: window.innerWidth - cardWidth - margin, top: window.innerHeight - cardHeight - margin },
    { left: margin, top: margin },
  ];
  const topCandidates = [
    { left: rect.left, top: rect.top - cardHeight - margin },
    { left: rect.right - cardWidth, top: rect.top - cardHeight - margin },
    { left: window.innerWidth - cardWidth - margin, top: margin },
    { left: margin, top: margin },
    { left: rect.right + margin, top: rect.top },
    { left: rect.left - cardWidth - margin, top: rect.top },
  ];
  const candidates = (placement === "top" ? topCandidates : autoCandidates).map((candidate) => ({
    left: Math.max(margin, Math.min(window.innerWidth - cardWidth - margin, candidate.left)),
    top: Math.max(margin, Math.min(window.innerHeight - cardHeight - margin, candidate.top)),
  }));

  const overlapsTarget = (candidate) => (
    candidate.left < rect.right &&
    candidate.left + cardWidth > rect.left &&
    candidate.top < rect.bottom &&
    candidate.top + cardHeight > rect.top
  );
  const chosen = candidates.find((candidate) => !overlapsTarget(candidate)) ?? candidates[0];

  walkthroughCard.style.left = `${chosen.left}px`;
  walkthroughCard.style.top = `${chosen.top}px`;
}

function walkthroughTargetInfo(step) {
  const completed = isWalkthroughStepComplete(step);
  const selector = completed && step.completeSelector ? step.completeSelector : step.selector;
  const avoidSelector = completed && step.completeAvoidSelector
    ? step.completeAvoidSelector
    : step.avoidSelector;
  const target = document.querySelector(selector);
  const avoidTarget = avoidSelector ? document.querySelector(avoidSelector) ?? target : target;
  return { target, avoidTarget };
}

function positionWalkthroughCardFallback() {
  if (!walkthroughCard) return;
  const margin = 14;
  const cardWidth = Math.min(360, window.innerWidth - margin * 2);
  walkthroughCard.style.width = `${cardWidth}px`;
  walkthroughCard.style.left = `${Math.max(margin, (window.innerWidth - cardWidth) / 2)}px`;
  walkthroughCard.style.top = `${Math.max(margin, (window.innerHeight - (walkthroughCard.offsetHeight || 220)) / 2)}px`;
}

function isWalkthroughStepComplete(step = walkthroughSteps[walkthroughIndex]) {
  return step?.isComplete ? Boolean(step.isComplete()) : true;
}

function updateWalkthroughControls() {
  if (!walkthroughActive || !walkthroughNext || !walkthroughPrev) return;
  walkthroughPrev.disabled = walkthroughIndex === 0;
  walkthroughNext.disabled = !isWalkthroughStepComplete();
}

function completeWalkthroughAction(action) {
  if (!walkthroughActive) return;
  walkthroughCompletedActions.add(action);
  updateWalkthroughControls();
}

function tutorialVariantWithCores() {
  return characterVariants.find((variant) => topCoresForVariant(variant.variantId, tierSelect.value).length > 1)
    ?? characterVariants.find((variant) => topCoresForVariant(variant.variantId, tierSelect.value).length > 0)
    ?? characterVariants[0];
}

function tutorialDistinctVariants(count = 3) {
  const chosen = [];
  const seenCharacters = new Set();
  characterVariants.forEach((variant) => {
    if (chosen.length >= count || seenCharacters.has(variant.characterId)) return;
    chosen.push(variant);
    seenCharacters.add(variant.characterId);
  });
  return chosen;
}

function resetWalkthroughTeamState() {
  selectedIds.clear();
  slotAssignments.fill(null);
  slotCores.fill(null);
  chosenPickId = null;
  activeSlot = null;
}

function prepareWalkthroughStep(index) {
  if (!walkthroughActive) return false;
  if ([0, 1, 4, 5, 6].includes(index)) {
    resetWalkthroughTeamState();
  }

  if (index === 0) {
    playableEditMode = false;
  }

  if (index === 1) {
    playableEditMode = false;
    activeSlot = 0;
  }

  if (index === 2) {
    const variant = characterById(slotAssignments[0]) ?? tutorialVariantWithCores();
    resetWalkthroughTeamState();
    slotAssignments[0] = variant?.variantId ?? null;
    chosenPickId = variant?.variantId ?? null;
    activeSlot = null;
  }

  if (index === 3) {
    const variants = tutorialDistinctVariants(3);
    resetWalkthroughTeamState();
    slotAssignments[0] = variants[0]?.variantId ?? null;
    slotAssignments[1] = variants[1]?.variantId ?? null;
    slotAssignments[2] = variants[2]?.variantId ?? null;
    chosenPickId = slotAssignments[0];
    activeSlot = null;
  }

  if (index === 4) {
    playableEditMode = false;
  }

  if (index === 5) {
    playableEditMode = false;
    if (presetNameInput && !presetNameInput.value.trim()) {
      presetNameInput.value = t("preset.autoName", { n: playablePresets.length + 1 });
    }
  }

  return true;
}

function refreshWalkthroughStep() {
  walkthroughRefreshFrame = 0;
  if (!walkthroughActive || !walkthroughOverlay) return;
  const step = walkthroughSteps[walkthroughIndex];
  clearWalkthroughHighlight();

  walkthroughStep.textContent = t("tutorial.progress", {
    current: walkthroughIndex + 1,
    total: walkthroughSteps.length,
  });
  walkthroughTitle.textContent = t(step.title);
  walkthroughBody.textContent = t(step.body);
  walkthroughPrev.textContent = t("tutorial.prev");
  walkthroughSkip.textContent = t("tutorial.skip");
  walkthroughNext.textContent = walkthroughIndex === walkthroughSteps.length - 1
    ? t("tutorial.finish")
    : t("tutorial.next");
  updateWalkthroughControls();

  requestAnimationFrame(() => {
    if (!walkthroughActive || walkthroughSteps[walkthroughIndex] !== step) return;
    const { target, avoidTarget } = walkthroughTargetInfo(step);
    if (!target) {
      positionWalkthroughCardFallback();
      updateWalkthroughControls();
      return;
    }
    walkthroughTarget = target;
    walkthroughAvoidTarget = avoidTarget;
    target.classList.add("walkthrough-highlight");
    const rect = target.getBoundingClientRect();
    const outOfView = rect.top < 24 || rect.bottom > window.innerHeight - 24 || rect.left < 24 || rect.right > window.innerWidth - 24;
    if (outOfView) {
      target.scrollIntoView({ behavior: "auto", block: "center", inline: "nearest" });
    }
    requestAnimationFrame(() => {
      if (!walkthroughActive || walkthroughSteps[walkthroughIndex] !== step) return;
      positionWalkthroughCard(target, walkthroughAvoidTarget, step.placement);
      updateWalkthroughControls();
    });
  });
}

function scheduleWalkthroughRefresh() {
  if (!walkthroughActive || walkthroughRefreshFrame) return;
  walkthroughRefreshFrame = requestAnimationFrame(refreshWalkthroughStep);
}

function showWalkthroughStep(index, { prepare = true } = {}) {
  walkthroughIndex = Math.max(0, Math.min(walkthroughSteps.length - 1, index));
  if (prepare) {
    prepareWalkthroughStep(walkthroughIndex);
  }
  const step = walkthroughSteps[walkthroughIndex];
  if (activeView !== step.view) {
    setupRecommendationRenderKey = "";
    matchFeedbackRenderKey = "";
    activeView = step.view;
    render();
    return;
  }
  if (activeView === "setup") {
    renderDetectedTeam();
    renderManualSlots();
    renderPlayableTools();
    renderCharacters();
    renderRecommendations();
    renderMatchFeedback();
  } else if (activeView === "recommendations") {
    renderRecommendations();
  } else if (activeView === "union") {
    renderUnion();
    ensureUnionPresetPanel();
  }
  scheduleWalkthroughRefresh();
}

function shouldShowInitialWalkthrough() {
  return localStorage.getItem(walkthroughStorageKey) !== "true"
    && localStorage.getItem(walkthroughDisabledStorageKey) !== "true";
}

function draftFitBadge(fit) {
  if (!fit) return "";
  const label=t(`draftFit.${fit.primary ?? "limited"}`);
  return `<span class="draft-fit-badge" title="${t("draftFit.hint")}">${label}</span>`;
}

function scoreAxisChips(scoreAxes,draftFit=null) {
  if (!scoreAxes) return "";
  const chip = (key, value, kind) => {
    const numeric = Number(value) || 0;
    const signed = `${numeric >= 0 ? "+" : ""}${numeric.toFixed(draftFit?2:1)}`;
    const tone = numeric >= 0.2 ? "positive" : numeric <= -0.2 ? "negative" : "neutral";
    return `<span class="score-axis score-axis-${kind} score-axis-${tone}">${t(key)} ${signed}</span>`;
  };
  return `<div class="recommendation-score-axes">
    ${chip("recommend.compositionScore", scoreAxes.composition, "composition")}
    ${chip("recommend.individualScore", scoreAxes.individual, "individual")}
  </div>`;
}

function requestInitialWalkthrough() {
  if (!shouldShowInitialWalkthrough() || walkthroughActive) return;
  if (languageGate && !languageGate.hidden) return;
  if (tierGuideModal && !tierGuideModal.hidden) {
    return;
  }
  window.setTimeout(() => {
    if (!shouldShowInitialWalkthrough() || walkthroughActive) return;
    if (languageGate && !languageGate.hidden) return;
    if (tierGuideModal && !tierGuideModal.hidden) return;
    openWalkthrough({ initial: true });
  }, 300);
}

function openWalkthrough({ initial = false } = {}) {
  if (!walkthroughOverlay) return;
  walkthroughCompletedActions.clear();
  closeMobileMore();
  closeSettingsModal();
  closeContactModal();
  closeSupportModal();
  closeTierGuideModal({ remember: false });
  if (initial) localStorage.setItem(walkthroughStorageKey, "true");
  walkthroughActive = true;
  walkthroughOverlay.hidden = false;
  showWalkthroughStep(0);
}

function closeWalkthrough({ disableFuture = false } = {}) {
  walkthroughActive = false;
  localStorage.setItem(walkthroughStorageKey, "true");
  if (disableFuture) localStorage.setItem(walkthroughDisabledStorageKey, "true");
  clearWalkthroughHighlight();
  if (walkthroughOverlay) walkthroughOverlay.hidden = true;
}

function nextWalkthroughStep({ force = false } = {}) {
  if (!force && !isWalkthroughStepComplete()) return;
  if (walkthroughIndex >= walkthroughSteps.length - 1) {
    closeWalkthrough();
    return;
  }
  showWalkthroughStep(walkthroughIndex + 1);
}

function previousWalkthroughStep() {
  showWalkthroughStep(walkthroughIndex - 1);
}

function skipWalkthroughStep() {
  closeWalkthrough({ disableFuture: true });
}

languageGate?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-language-option]");
  if (!button) return;
  setLanguage(button.dataset.languageOption);
  applyTranslations();
  languageGate.hidden = true;
  render();
  openTierGuideModal();
  requestInitialWalkthrough();
});

function characterName(characterIdOrVariantId) {
  const found = characterById(characterIdOrVariantId);
  return found ? t(`char.${found.id}`) : characterIdOrVariantId;
}

function characterById(characterIdOrVariantId) {
  const normalized = baseFeedbackVariantId(characterIdOrVariantId);
  // Static roster: preserve the first weapon fallback for character-only IDs.
  if (!characterById.index) {
    characterById.index = new Map();
    for (const character of characterVariants) {
      if (!characterById.index.has(character.characterId)) characterById.index.set(character.characterId, character);
      characterById.index.set(character.variantId, character);
    }
  }
  return characterById.index.get(normalized);
}

function characterRolesById(characterIdOrVariantId) {
  const variant = characterVariants.find((character) => character.variantId === characterIdOrVariantId);
  if (variant) return [variant.role];
  return [...new Set(characterVariants
    .filter((character) => character.characterId === characterIdOrVariantId)
    .map((character) => character.role))];
}

function roleLabel(roleId) {
  const normalized = {
    tank: "frontline",
    tanker: "frontline",
    "탱커": "frontline",
    "브루저": "bruiser",
    dealer: "ranged",
    ranged_dealer: "ranged",
    "원거리 딜러": "ranged",
    assassin: "assassin",
    "암살자": "assassin",
    skill_dealer: "mage",
    skillDealer: "mage",
    "skill dealer": "mage",
    "스킬 딜러": "mage",
    mage: "mage",
    support: "support",
    supporter: "support",
    "서포터": "support",
  }[roleId] ?? roleId;
  const label = t(`role.${normalized}`);
  return label === `role.${normalized}` ? String(roleId ?? "") : label;
}

function unionPlayerName(index) {
  return t("player.name", { n: index + 1 });
}

function characterBrief(characterId) {
  const character = characterById(characterId);
  if (!character) return { name: characterId, image: "", role: "", weapon: "" };
  return {
    name: t(`char.${character.id}`),
    image: character.image,
    role: roleLabel(character.role),
    weapon: t(`weapon.${character.weapon}`),
  };
}

function characterSubtitle(character) {
  return [roleLabel(character.role), t(`weapon.${character.weapon}`), character.weaponStyle].filter(Boolean).join(" · ");
}

// Faces of the teammates this pick has *measured* synergy with. Only the 161
// character pairs that cleared FDR appear here - the rest have data but no verdict,
// and inventing a verdict for them would be the thing this whole app tries not to do.
function hasCurrentPairEvidence() {
  return isCurrentSeason({seasonId:pairSynergyLiftMeta.maxSeason ?? pairSynergyLiftMeta.minSeason});
}

function synergyFaces(candidate) {
  if (!hasCurrentPairEvidence()) return "";
  const rows = [];
  for (const variantId of selectedIds) {
    const mate = variantById(variantId);
    if (!mate || mate.characterId === candidate.characterId) continue;
    const key = [candidate.characterId, mate.characterId].sort().join("|");
    const lift = officialPairSynergyLift[key]?.lift;
    if (!Number.isFinite(lift) || lift === 0) continue;
    const good = lift > 0;
    const name = t(`char.${mate.id}`);
    const sign = good ? "+" : "";
    rows.push(
      `<span class="rec-syn ${good ? "rec-syn-good" : "rec-syn-bad"}" title="${name} ${sign}${lift.toFixed(2)}">`
      + `<img src="${mate.image}" alt="${name}" loading="lazy">`
      + `</span>`,
    );
  }
  return rows.length ? `<span class="rec-syn-row">${rows.join("")}</span>` : "";
}

// Placing top-3 and winning outright are not the same property, and the data says
// so plainly: across builds with 3,000+ games the two rates correlate at only
// r=0.617. charlotte:arcana is 114th of 115 on top-3 rate and 14th on win rate;
// daniel:dagger is 11th on top-3 and 92nd on win. One survives, the other spikes.
//
// The ratio win/top-3 averages 0.333 over the whole pool, with the middle half
// between 0.318 and 0.350, so ±5% off the pool ratio is roughly the quartile line
// and is what gets a label. Below that band a build places safely and converts
// rarely; above it, it converts what it reaches.
const PLAYSTYLE_POOL_RATIO = 0.3334;
const PLAYSTYLE_BAND = 0.05;

// Official placement rates for a build, in the bucket the tier selector is on.
function officialRatesForVariant(variantId) {
  if (currentSeason().phase==="preseason" || !isCurrentSeason(officialStatsSource)) {
    const evidence=recentRankingEvidence(variantId,tierSelect.value);
    const min=evidence?.cohort.key==="unrank"?PRESEASON_META_POLICY.minGames:300;
    return evidence?.row.games>=min? { top3Rate:evidence.top3Rate,winRate:evidence.winRate } : {};
  }
  const bucket = officialBucketForTier(tierSelect.value);
  const row = officialCandidateStatsByTier?.[bucket]?.[variantId]
    ?? officialCandidateStatsByTier?.all?.[variantId];
  return { top3Rate: row?.top3Rate ?? null, winRate: row?.winRate ?? null };
}

function playstyleTag(top3Rate, winRate) {
  if (!Number.isFinite(top3Rate) || !Number.isFinite(winRate) || top3Rate <= 0) return null;
  const delta = (winRate / top3Rate) / PLAYSTYLE_POOL_RATIO - 1;
  if (delta >= PLAYSTYLE_BAND) return { key: "ceiling", label: t("recommend.styleCeiling") };
  if (delta <= -PLAYSTYLE_BAND) return { key: "steady", label: t("recommend.styleSteady") };
  return null;
}

// Drawn rather than written with an emoji: emoji render at different sizes and
// weights per platform, and this sits in a 41px row next to 10px text.
const PLAYSTYLE_ICONS = {
  ceiling: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1 9 8H1z" fill="currentColor"/></svg>',
  steady: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1 8.5 2.4v3.1C8.5 7.2 7 8.6 5 9.2 3 8.6 1.5 7.2 1.5 5.5V2.4z" fill="currentColor"/></svg>',
};

function playstyleChip(top3Rate, winRate) {
  const tag = playstyleTag(top3Rate, winRate);
  if (!tag) return "";
  const detail = `${tag.label} · ${t("recommend.top3Rate")} ${(top3Rate * 100).toFixed(1)}%`
    + ` · ${t("recommend.winRate")} ${(winRate * 100).toFixed(1)}%`;
  return `<span class="rec-style rec-style-${tag.key}" title="${detail}">`
    + `${PLAYSTYLE_ICONS[tag.key] ?? ""}<span>${tag.label}</span></span>`;
}

// A build's cores no longer score the same: leanCoreStrengthScore gives each one
// its own measured placement, anchored so the best core sits at the build's own
// score. What that term deliberately does not know is the team - it is part of
// `individual`, so it is the same core whoever else is picked.
//
// That is what this adds. Restricted to the cores that are not significantly worse
// on placement, pick the one that fits the team in front of us.
//
// Restricted to the cores the app actually offers, which is what candidateCoreOptions
// already filters to - the top core plus anything with 12% of its games. Across the
// 54 builds that offer two or more, the spread between best and worst is 1.5 points
// of top-3 rate at the median and 6.8 at the maximum, and the most-played core is
// also the best-placing one 28 times out of 54.
//
// The most-played core is the default and only loses to a challenger that clears a
// two-proportion z-test. An earlier version shrank toward the build's average with a
// fixed alpha, which let a core with a thousand games outrank one with forty thousand
// on a couple of points; a test that reports its own confidence does not.
const CORE_PREFER_Z = 2;
// How much better a core has to fit before it displaces the one people actually run.
const CORE_FIT_MARGIN = 0.05;

function coreProportionZ(a, b) {
  const na = a.games ?? 0;
  const nb = b.games ?? 0;
  const pa = a.top3Rate;
  const pb = b.top3Rate;
  if (!na || !nb || !Number.isFinite(pa) || !Number.isFinite(pb)) return 0;
  const pooled = (pa * na + pb * nb) / (na + nb);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / na + 1 / nb));
  return se > 0 ? (pa - pb) / se : 0;
}

// Which core to show is not only a question of which one places best. The same
// character is a different thing on different cores - Fiora on 증폭 드론 picks up
// durable and peel and drops to medium front damage, on 흡혈마 she is high damage -
// and the model already knows it: 26 of the 53 builds that offer a choice change
// tags with the core, 28 fire a role override, and the profile axes move by 0.36
// (damage) and 0.38 (durability) at the median.
//
// It knows and then discards it. Against a team of two ranged picks, Fiora's cores
// score teamShape 0.712 / 0.118 / 0.118 and coverage 1.396 / 0.496 / 1.396, and
// stage 2 zeroes fitWeight so none of that reaches the total. Since the ranking of
// characters is measured and the choice between a build's cores is not part of it,
// the fit term can be used here without touching what is ranked where.
//
// Rule: drop cores that are significantly worse on top-3 rate than the build's best,
// then among what survives take the one that fits this team. With nothing picked the
// fit term is 0 for every core and this falls back to placement and pick rate.
function coreRanked(group) {
  const all = [group.best, ...group.alts].filter((row) => row.recommendedCore?.name);
  // The engine already scored current outcomes and this team's fit. Render the
  // same winning core that ranks the card, preserving explicit user choices.
  if (all.some(row => row.recommendedCore?.source === 'recent-meta')) {
    return {all: [...all].sort((a,b)=>b.total-a.total), played: all.reduce((a,b)=>b.recommendedCore.games>a.recommendedCore.games?b:a), fitChosen:null};
  }
  if (all.length < 2) return { all, played: all[0] ?? null, fitChosen: null };

  const played = all.reduce((a, b) => ((b.recommendedCore.games ?? 0) > (a.recommendedCore.games ?? 0) ? b : a));
  const bestRate = all.reduce((a, b) => ((b.recommendedCore.top3Rate ?? 0) > (a.recommendedCore.top3Rate ?? 0) ? b : a));

  const eligible = all.filter((row) => row === bestRate
    || coreProportionZ(bestRate.recommendedCore, row.recommendedCore) < CORE_PREFER_Z);

  const fitOf = (row) => {
    try { return teamFitScore(row.scores ?? {}) ?? 0; } catch { return 0; }
  };
  // Default to what people actually run among the cores that are not significantly
  // worse, and let fit override it only by a margin. leanFitTerm clamps at 0.95, so
  // near-ties at the ceiling are common and a bare argmax would flip the displayed
  // core on differences of 0.003.
  const fallback = eligible.reduce((a, b) => ((b.recommendedCore.games ?? 0) > (a.recommendedCore.games ?? 0) ? b : a));
  const fallbackFit = fitOf(fallback);
  const better = eligible
    .filter((row) => row !== fallback && fitOf(row) - fallbackFit >= CORE_FIT_MARGIN)
    .sort((a, b) => fitOf(b) - fitOf(a))[0];
  const chosen = better ?? fallback;
  const spread = better ? fitOf(better) - fallbackFit : 0;

  const rest = all
    .filter((row) => row !== chosen)
    .sort((a, b) => (b.recommendedCore.top3Rate ?? 0) - (a.recommendedCore.top3Rate ?? 0));
  return {
    all: [chosen, ...rest],
    played,
    fitChosen: better ?? null,
  };
}

// The chips are built from the trait table, not from the scored rows, because
// once the user picks a trait recommend() is asked for that core alone and the
// others stop being evaluated. They used to be rendered off group.alts, so
// choosing a trait deleted every chip for switching away from it - a dead end
// nobody hit while the choice changed nothing, and a trap the moment it did.
function altCoreChips(group, tier) {
  const { all, played, fitChosen } = coreRanked(group);
  const scoredByCode = new Map(all.map((row) => [String(row.recommendedCore.core), row]));
  const table = topCoresForVariant(group.best.character.variantId, tier);
  const byCode = new Map(all.map(row => [String(row.recommendedCore.core), row.recommendedCore]));
  for (const core of table) byCode.set(String(core.core), core);
  const usage = recentCoreUsage(group.best.character.variantId, tier);
  const ordered = [...byCode.values()].sort((a,b) => usage
    ? (usage.get(String(b.core)) ?? 0) - (usage.get(String(a.core)) ?? 0)
    : (b.games ?? 0) - (a.games ?? 0));
  if (ordered.length < 2) return "";
  const currentCode = String(group.display?.recommendedCore?.core ?? "");
  const totalGames = ordered.reduce((sum, core) => sum + (core.games ?? 0), 0);
  const chips = ordered.slice(0, 4).map((core) => {
    const row = scoredByCode.get(String(core.core)) ?? null;
    const img = traitImage(core.name);
    const icon = img ? `<img src="${img}" alt="">` : "";
    const rate = Number.isFinite(core.top3Rate) ? `${(core.top3Rate * 100).toFixed(1)}%` : "";
    const share = usage ? usage.has(String(core.core)) ? (100 * usage.get(String(core.core))).toFixed(1) : null
      : totalGames > 0 ? Math.round(100 * (core.games ?? 0) / totalGames) : null;
    const current = String(core.core) === currentCode ? " rec-alt-current" : "";
    // Both numbers, because they disagree often enough to matter: the core most
    // people run is the best-placing one on about half of the builds that offer a
    // choice, and hiding the pick rate would make the other half look arbitrary.
    const win = Number.isFinite(core.winRate) ? `${(core.winRate * 100).toFixed(1)}%` : "";
    const style = playstyleTag(core.top3Rate, core.winRate);
    const title = `${core.name} · ${t("recommend.top3Rate")} ${rate}`
      + (win ? ` · ${t("recommend.winRate")} ${win}` : "")
      + (share === null ? "" : ` · ${t("recommend.pickShare")} ${share}%`)
      + (style ? ` · ${style.label}` : "")
      + (core === ordered[0] && (usage?.has(String(core.core)) ?? Boolean(played)) ? ` · ${t("recommend.mostPlayedCore")}` : "")
      + (row && row === fitChosen ? ` · ${t("recommend.fitsTeam")}` : "");
    return `<button type="button" class="rec-alt${current}" data-choose-pick="${group.best.character.variantId}" data-choose-core="${core.core ?? ""}" title="${title}">`
      + `${icon}<span>${core.name}</span>${rate ? `<small>${rate}</small>` : ""}`
      + `${share === null ? "" : `<em>${share}%</em>`}`
      + `${row && row === fitChosen ? `<i class="rec-alt-fit" title="${t("recommend.fitsTeam")}"></i>` : ""}</button>`;
  }).join("");
  return `<div class="rec-alts">${chips}</div>`;
}

function compactReasonLabels(reasons = []) {
  const joined = reasons.join(" ");
  const labels = [];
  const add = (label) => {
    if (!labels.includes(label)) labels.push(label);
  };

  if (/앞라인|탱커|진입|받아치|front.?line|\btank\b|initiat|counter.fight/i.test(joined)) add(t("compact.frontlineNeeded"));
  // A CC/engage shortage in another reason is not a damage shortage.
  const warningTemplates = ['tankLowDamageWithAvg', 'tankLowDamage', 'utilityOverDamage',
    'aggravatesDamageLack', 'tankLowDamagePenalty', 'supporterLowDamage',
    'allLowDamage', 'tooManyLowDamage', 'notEnoughDamageDealer', 'tankSupportNoDamage'].map(key =>
    t(`recommender.reason.${key}`, { name: '__name__', nameSubject: '__name__', nameObject: '__name__', avgDamage: '__value__' })
      .split(/__name__|__value__/).filter(part => part.trim()));
  const damageShortage = reasons.some(reason =>
    warningTemplates.some(parts => parts.length && parts.every(part => reason.includes(part)))
    || (!/화력을 채워|데미지 기여가 충분|fills.*(?:firepower|damage)/i.test(reason)
      && /(?:마무리\s*화력|화력|데미지(?:\s*기여)?).{0,16}(?:부족|모자|낮)|low[ .-]damage|(?:damage|firepower).{0,18}(?:short|insufficient)|lacks?.{0,12}damage/i.test(reason)));
  if (damageShortage || /마무리|킬캐치|화력|데미지|딜러 자리|damage|firepower|dealer/.test(joined)) add(damageShortage ? t("compact.damageLow") : t("compact.damageNeeded"));
  if (/CC|이니시|교전 시작|진입각|initiat|engage/.test(joined)) add(t("compact.initiateNeeded"));
  if (/보호|세이브|받아치|안정|protect|peel|alive|stable|counter.fight/.test(joined)) add(t("compact.peelNeeded"));
  if (/사거리|포킹|대치|poke|standoff|range/.test(joined)) add(t("compact.pokeNeeded"));
  if (!damageShortage && /데미지 기여가 충분|화력을 보탤|화력을 채워|high.damage|fills.*firepower|fills.*damage/.test(joined)) add(t("compact.damageOk"));
  if (damageShortage) add(t("compact.damageCaution"));
  if (/평가 데이터|좋게 기록|랭커|전적|feedback.*data|ranker|tournament|good synergy/.test(joined)) add(t("compact.dataOk"));
  if (/감점|낮게 잡힐|위험|penalty|drag.*score|lower.*score/.test(joined)) add(t("compact.caution"));

  return labels.slice(0, 3);
}

function renderReasonTag(label) {
  const negativeKeys = ['compact.damageLow', 'compact.damageCaution', 'compact.caution',
    'metric.tag.damageLow', 'metric.tag.defenseLow', 'metric.tag.ccLow', 'metric.tag.mobilityLow'];
  const negative = negativeKeys.some(key => t(key) === label);
  return `<span class="${negative ? 'tag-negative' : 'tag-neutral'}">${label}</span>`;
}

function displayCombatTeam(team, cores = {}) {
  const tier = tierSelect.value;
  const ownCores = Object.fromEntries(team.map(character => [character.variantId,
    cores[character.variantId] ?? defaultCoreForVariant(character.variantId, tier)?.core]));
  return effectiveCombatTeam(team, ownCores, tier);
}

function renderTeamConcepts(team, cores = {}) {
  if (team.length !== 3) return '';
  const { primary, supports } = teamCombatPlan(displayCombatTeam(team, cores));
  if (!primary) return '';
  return `<section class="team-concepts" aria-label="${t('concept.title')}">
    <strong>${t('concept.title')}</strong>
    <div class="recommendation-tags"><span class="tag-concept">${t(`concept.${primary}.label`)}</span></div>
    ${supports.length ? `<div class="team-concept-support"><span>${t('concept.supportTitle')}</span> ${supports.map(key => `<span class="tag-neutral">${t(`concept.support.${key}`)}</span>`).join(' ')}</div>` : ''}
    <details class="team-concept-plan"><summary>${t("concept.planTitle")}</summary>
    <p>${t(`concept.${primary}.plan`)}</p></details></section>`;
}

function compactReasonText(reasons = []) {
  const labels = compactReasonLabels(reasons);
  if (labels.length > 0) return labels.join(" · ");
  return t("recommend.stageBody");
}

function archetypeDisplayLabel(arch) {
  if (!arch?.skeleton) return arch?.label ?? "";
  const key = `recommend.archetype.${arch.skeleton}`;
  const localized = t(key);
  return localized === key ? (arch.label ?? arch.skeleton) : localized;
}

function feedbackCTABanner() {
  if (!chosenPickId) return "";
  const feedbackTeamIds = slotAssignments.slice(1).filter(Boolean);
  const candidateFeedbackId = feedbackCandidateIdForMatchFeedback();
  if (!canSubmitMatchFeedback(feedbackTeamIds, candidateFeedbackId)) return "";
  const key = feedbackWindowKey(feedbackTeamIds, candidateFeedbackId, tierSelect.value);
  const alreadyDone =
    submittedFeedbackKeys.has(key) ||
    hasRecentFeedback(feedbackTeamIds, candidateFeedbackId, tierSelect.value);
  if (alreadyDone) return "";
  return `
    <button class="feedback-cta-banner" type="button" data-feedback-cta-goto>
      <span>${t("feedback.ctaBanner")}</span>
      <strong>${t("feedback.ctaGoTo")} →</strong>
    </button>
  `;
}

// Replaced a two-line paragraph about which stage of the draft you are in. The row
// markers need explaining and the paragraph did not, so this takes that space.
function seasonRecommendationNotice() {
  if (currentSeason().phase === 'preseason') return `<p class="season-status" role="status">${t('season.normalRecommendation')}</p>`;
  return isRankedOpeningWeek() ? `<p class="season-status" role="status">${t('season.openingRecommendation')}</p>` : '';
}
function recommendationStageNotice() {
  if (selectedIds.size === 0) return "";
  return `
    <div class="rec-legend">
      ${(currentSeason().phase==="preseason" || isRankedOpeningWeek() || !isCurrentSeason(officialStatsSource)) ? `<small>${t("draftFit.hint")}</small>` : ""}
      <span class="rec-style rec-style-ceiling">${PLAYSTYLE_ICONS.ceiling}<span>${t("recommend.styleCeiling")}</span></span>
      <small>${t("recommend.legendCeiling")}</small>
      <span class="rec-style rec-style-steady">${PLAYSTYLE_ICONS.steady}<span>${t("recommend.styleSteady")}</span></span>
      <small>${t("recommend.legendSteady")}</small>
      ${hasCurrentPairEvidence()?`<span class="rec-legend-syn"><i class="rec-syn rec-syn-good"></i><i class="rec-syn rec-syn-bad"></i></span>
      <small>${t("recommend.legendSynergy")}</small>`:""}
    </div>
  `;
}

function setTheme(theme) {
  const nextTheme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = nextTheme;
  localStorage.setItem("er-team-picker-theme", nextTheme);
  settingsThemeToggle.textContent = nextTheme === "dark" ? t("button.darkMode") : t("button.lightMode");
  settingsThemeToggle.setAttribute("aria-pressed", String(nextTheme === "dark"));
}

setTheme(savedTheme ?? "dark");


function openContactModal() {
  contactModal.hidden = false;
  contactStatus.textContent = "";
  contactMessage.focus();
}

function closeContactModal() {
  contactModal.hidden = true;
  contactStatus.textContent = "";
}

function openSupportModal() {
  if (!supportModal) return;
  supportModal.hidden = false;
}

function closeSupportModal() {
  if (supportModal) supportModal.hidden = true;
}

function updateSettingsLanguageCards() {
  const current = getLanguage();
  settingsModal.querySelectorAll("[data-language-option]").forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.languageOption === current));
  });
}

function openSettingsModal() {
  settingsModal.hidden = false;
  setTheme(document.documentElement.dataset.theme);
  updateSettingsLanguageCards();
  const st = document.querySelector("#settings-tier-select");
  if (st) st.value = tierSelect.value;
}

function closeSettingsModal() {
  settingsModal.hidden = true;
}

function normalizeVersion(version) {
  return String(version ?? "")
    .trim()
    .replace(/^v/i, "")
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);
}

function compareVersions(a, b) {
  const left = normalizeVersion(a);
  const right = normalizeVersion(b);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function releaseInstallerUrl(release) {
  const asset = release.assets?.find((item) => releaseConfig.installerPattern.test(item.name));
  return asset?.browser_download_url ?? release.html_url;
}

function renderUpdateAvailable(release, latestVersion) {
  const installerUrl = releaseInstallerUrl(release);
  updateStatus.innerHTML = `
    <strong>${t("update.new", { version: latestVersion })}</strong>
    <a href="${installerUrl}" target="_blank" rel="noreferrer">${t("update.install")}</a>
    <small>${t("update.installNote")}</small>
  `;
  return installerUrl;
}

// ── electron-updater (packaged build) ──────────────────────
let _manualUpdateCheck = false;

function setupErUpdater() {
  if (!window.erUpdater) return;
  window.erUpdater.onStatus((payload) => {
    const manual = _manualUpdateCheck;
    switch (payload.type) {
      case "checking":
        if (manual) updateStatus.innerHTML = t("update.checking");
        break;
      case "not-available":
        if (manual) updateStatus.innerHTML = `${t("update.latest")} <small>v${appVersion}</small>`;
        _manualUpdateCheck = false;
        updateCheckButton.disabled = false;
        break;
      case "available":
        updateStatus.innerHTML = t("update.downloading", { percent: 0 });
        break;
      case "progress":
        updateStatus.innerHTML = t("update.downloading", { percent: payload.percent });
        break;
      case "downloaded":
        updateStatus.innerHTML = `
          <strong>${t("update.new", { version: payload.version })}</strong>
          <button class="ghost-button" type="button" id="update-restart-btn">${t("update.restartNow")}</button>
          <small>${t("update.restartNote")}</small>
        `;
        _manualUpdateCheck = false;
        updateCheckButton.disabled = false;
        break;
      case "error":
        if (manual) updateStatus.innerHTML = `${t("update.failed")} <small>${payload.message ?? t("update.failedNetwork")}</small>`;
        _manualUpdateCheck = false;
        updateCheckButton.disabled = false;
        break;
      case "dev":
      case "unavailable":
        // dev 환경이거나 모듈 없음 → GitHub API fallback
        if (manual) {
          checkForUpdatesFallback({ silent: false }).finally(() => { _manualUpdateCheck = false; });
        } else {
          checkForUpdatesFallback({ silent: true });
        }
        break;
    }
  });
}

async function triggerErUpdate({ manual = false } = {}) {
  if (!window.erUpdater) {
    if (manual) checkForUpdatesFallback({ silent: false });
    else checkForUpdatesFallback({ silent: true });
    return;
  }
  _manualUpdateCheck = manual;
  if (manual) {
    updateCheckButton.disabled = true;
    updateStatus.innerHTML = t("update.checking");
  }
  try {
    await window.erUpdater.check();
  } catch (_) {
    if (manual) {
      updateStatus.innerHTML = t("update.failed");
      updateCheckButton.disabled = false;
    }
    _manualUpdateCheck = false;
  }
}

updateStatus.addEventListener("click", (event) => {
  if (event.target.closest("#update-restart-btn")) {
    window.erUpdater?.install();
  }
});

// ── GitHub API fallback (dev / no updater) ──────────────────
async function checkForUpdatesFallback({ silent = false } = {}) {
  if (!silent) {
    updateCheckButton.disabled = true;
    updateStatus.innerHTML = t("update.checking");
  }
  try {
    const release = await fetchLatestRelease();
    const latestVersion = release.tag_name ?? release.name ?? "";
    if (compareVersions(latestVersion, appVersion) <= 0) {
      if (!silent) updateStatus.innerHTML = `${t("update.latest")} <small>v${appVersion}</small>`;
      return false;
    }
    const installerUrl = renderUpdateAvailable(release, latestVersion);
    if (!silent && latestVersion !== lastPromptedUpdateVersion) {
      lastPromptedUpdateVersion = latestVersion;
      const wantsUpdate = window.confirm(t("update.confirm", { current: appVersion, latest: latestVersion }));
      if (wantsUpdate) window.open(installerUrl, "_blank", "noopener,noreferrer");
    }
    return true;
  } catch (error) {
    if (!silent) updateStatus.innerHTML = `${t("update.failed")} <small>${error.message ?? t("update.failedNetwork")}</small>`;
    return false;
  } finally {
    if (!silent) updateCheckButton.disabled = false;
  }
}

async function fetchLatestRelease() {
  const response = await fetch(`https://api.github.com/repos/${releaseConfig.owner}/${releaseConfig.repo}/releases/latest`, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error(t("update.apiError", { status: response.status }));
  return response.json();
}

async function checkForUpdatesOnStartup() {
  await triggerErUpdate({ manual: false });
}

function startPeriodicUpdateChecks() {
  window.setInterval(() => {
    triggerErUpdate({ manual: false });
  }, 60 * 60 * 1000);
}

function startPeriodicPendingFeedbackSync() {
  window.setInterval(() => {
    flushPendingRemoteFeedback().then((remaining) => {
      if (remaining > 0) {
        syncStatus.textContent = t("sync.pending", { count: remaining });
        syncStatus.dataset.state = "error";
      }
    });
  }, 10 * 60 * 1000);
}
function renderRoleFilters() {
  const filters = [{ id: "all" }, ...roles];
  roleFilters.innerHTML = filters
    .map((role) => {
      const pressed = role.id === activeRole ? "true" : "false";
      return `<button class="filter-button" type="button" data-role="${role.id}" aria-pressed="${pressed}">${roleLabel(role.id)}</button>`;
    })
    .join("");
}

function renderCharacters({ preserveScroll = true } = {}) {
  const previousScrollTop = characterGrid.scrollTop;
  const query = searchInput.value.trim().toLowerCase();
  const nextRenderKey = JSON.stringify({
    language: getLanguage(),
    role: activeRole,
    query,
    selected: [...selectedIds].sort(),
    chosen: chosenPickId,
    playableEditMode,
    playable: [...playableVariantIds].sort(),
    recent: recentlyAssignedVariantId,
  });
  if (nextRenderKey === characterRenderKey) {
    if (!preserveScroll) characterGrid.scrollTop = 0;
    return;
  }
  characterRenderKey = nextRenderKey;
  const filtered = characterVariants.filter((character) => {
    const matchesRole = activeRole === "all" || character.role === activeRole;
    const matchesQuery = matchesKoreanSearch(character.name, query) || character.id.toLowerCase().includes(query) || t(`char.${character.id}`).toLowerCase().includes(query);
    return matchesRole && matchesQuery;
  });

  characterGrid.innerHTML = filtered
    .map((character) => {
      const selected = selectedIds.has(character.variantId) || chosenPickId === character.variantId;
      const playable = playableVariantIds.has(character.variantId);
      const popClass = character.variantId === recentlyAssignedVariantId ? " pick-pop" : "";
      return `
        <button class="character-card${popClass}" type="button" data-id="${character.variantId}" data-playable="${playable}" aria-pressed="${selected}">
          <span class="avatar">
            <img src="${character.image}" alt="" loading="lazy" onerror="this.hidden = true; this.nextElementSibling.hidden = false;">
            <span hidden>${t(`char.${character.id}`).slice(0, 1)}</span>
          </span>
          <span class="character-info">
            <strong>${t(`char.${character.id}`)}</strong>
            <small class="char-role">${roleLabel(character.role)}</small><small class="char-weapon">${[t("weapon." + character.weapon), character.weaponStyle].filter(Boolean).join(" · ")}</small>
          </span>
          ${playable ? `<span class="playable-mark">${t("playable.mark")}</span>` : ""}
        </button>
      `;
    })
    .join("");
  if (preserveScroll) characterGrid.scrollTop = previousScrollTop;
}

function markRecentlyAssigned(id) {
  recentlyAssignedVariantId = id;
  window.setTimeout(() => {
    if (recentlyAssignedVariantId === id) {
      recentlyAssignedVariantId = null;
      characterGrid.querySelector(`[data-id="${CSS.escape(id)}"]`)?.classList.remove("pick-pop");
    }
  }, 260);
}

function isTextSelectionActive() {
  const selection = window.getSelection?.();
  return Boolean(selection && selection.type === "Range" && selection.toString().trim());
}

function shouldIgnoreSelectionClick(event) {
  if (!(event.target instanceof Element)) return false;
  if (event.target.closest(".recommendation-details summary")) return false;

  return isTextSelectionActive() &&
    Boolean(event.target.closest(".recommendation-summary, .recommendation-details ul, .union-combo-card p, .helper-text, .guide-strip span, .empty-state, .setup-recommendation-empty, .recommendation-stage-notice"));
}

let detailsSummaryPointerStart = null;

function trackDetailsSummaryPointer(event) {
  if (!(event.target instanceof Element)) return;
  if (!event.target.closest(".recommendation-details summary")) {
    detailsSummaryPointerStart = null;
    return;
  }
  detailsSummaryPointerStart = { x: event.clientX, y: event.clientY };
}

function handleDetailsSummaryClick(event) {
  if (!(event.target instanceof Element)) return;
  const summary = event.target.closest(".recommendation-details summary");
  if (!summary) return;

  const moved = detailsSummaryPointerStart &&
    (Math.abs(event.clientX - detailsSummaryPointerStart.x) > 5 ||
      Math.abs(event.clientY - detailsSummaryPointerStart.y) > 5);
  detailsSummaryPointerStart = null;

  event.preventDefault();
  event.stopPropagation();

  if (moved) return;

  const details = summary.closest("details");
  if (details) details.open = !details.open;
}

function renderUnionRoleFilters() {
  const filters = [{ id: "all" }, ...roles];
  unionRoleFilters.innerHTML = filters
    .map((role) => {
      const pressed = role.id === activeUnionRole ? "true" : "false";
      return `<button class="filter-button" type="button" data-union-role="${role.id}" aria-pressed="${pressed}">${roleLabel(role.id)}</button>`;
    })
    .join("");
}

function unionRosterLabel(index) {
  const count = unionRosters[index].size;
  return count > 0 ? t("union.rosterCount", { count }) : t("union.rosterEmpty");
}

function saveUnionRosters() {
  localStorage.setItem(unionStorageKey, JSON.stringify(unionRosters.map((roster) => [...roster])));
}

function unionRosterPlayers() {
  return Array.from({ length: 4 }, (_, index) => index).filter((index) => unionRosters[index].size > 0);
}

function activeUnionPlayers() {
  const rosterPlayers = unionRosterPlayers();
  if (rosterPlayers.length <= 3) return rosterPlayers;
  return [...unionParticipatingPlayers]
    .filter((player) => rosterPlayers.includes(player))
    .sort((a, b) => a - b);
}

function normalizeUnionPlayers() {
  const rosterPlayers = unionRosterPlayers();
  if (rosterPlayers.length <= 3) {
    unionParticipatingPlayers.clear();
    rosterPlayers.forEach((player) => unionParticipatingPlayers.add(player));
    return;
  }

  [...unionParticipatingPlayers].forEach((player) => {
    if (!rosterPlayers.includes(player)) unionParticipatingPlayers.delete(player);
  });
  rosterPlayers.forEach((player) => {
    if (unionParticipatingPlayers.size < 3) unionParticipatingPlayers.add(player);
  });
  while (unionParticipatingPlayers.size > 3) {
    unionParticipatingPlayers.delete([...unionParticipatingPlayers].sort((a, b) => b - a)[0]);
  }
}

function renderUnionPlayers() {
  normalizeUnionPlayers();
  const rosterPlayers = unionRosterPlayers();
  const needsSelection = rosterPlayers.length >= 4;
  unionPlayerGrid.dataset.memberCount = "4";
  unionPlayerGrid.innerHTML = Array.from({ length: 4 }, (_, index) => index)
    .map((index) => {
      const name = unionPlayerName(index);
      const active = activeUnionPlayer === index ? " active" : "";
      const participating = unionParticipatingPlayers.has(index);
      const hasRoster = unionRosters[index].size > 0;
      const participantControl = needsSelection && hasRoster
        ? `
          <label class="union-player-check">
            <input type="checkbox" data-union-participate="${index}" ${participating ? "checked" : ""}>
            <span>${t("union.participate")}</span>
          </label>
        `
        : `<span class="union-player-fixed">${hasRoster ? t("union.autoJoin") : t("union.noMember")}</span>`;
      return `
        <article class="union-player-card${active}${hasRoster ? "" : " empty"}${hasRoster && !participating ? " inactive" : ""}">
          ${participantControl}
          <button class="union-player-select" type="button" data-union-player="${index}">
            <strong>${name}</strong>
            <small>${unionRosterLabel(index)}</small>
          </button>
        </article>
      `;
    })
    .join("");
}

function renderUnionCharacters({ preserveScroll = true } = {}) {
  const previousScrollTop = unionCharacterGrid.scrollTop;
  const query = unionSearchInput.value.trim().toLowerCase();
  const currentRoster = unionRosters[activeUnionPlayer];
  const filtered = characterVariants.filter((character) => {
    const matchesRole = activeUnionRole === "all" || character.role === activeUnionRole;
    const matchesQuery = matchesKoreanSearch(character.name, query) || character.id.toLowerCase().includes(query) || t(`char.${character.id}`).toLowerCase().includes(query);
    return matchesRole && matchesQuery;
  });

  unionCharacterGrid.innerHTML = filtered
    .map((character) => {
      const selected = currentRoster.has(character.variantId);
      return `
        <button class="character-card union-character-card" type="button" data-union-pick="${character.variantId}" aria-pressed="${selected}">
          <span class="avatar">
            <img src="${character.image}" alt="" loading="lazy" onerror="this.hidden = true; this.nextElementSibling.hidden = false;">
            <span hidden>${t(`char.${character.id}`).slice(0, 1)}</span>
          </span>
          <span class="character-info">
            <strong>${t(`char.${character.id}`)}</strong>
            <small class="char-role">${roleLabel(character.role)}</small><small class="char-weapon">${[t("weapon." + character.weapon), character.weaponStyle].filter(Boolean).join(" · ")}</small>
          </span>
        </button>
      `;
    })
    .join("");
  if (preserveScroll) unionCharacterGrid.scrollTop = previousScrollTop;
}

function variantById(variantId) {
  return characterVariants.find((character) => character.variantId === variantId);
}

function unionComboScore(combo, context) {
  const [first, second, third] = combo;
  const evaluations = [
    evaluateCandidate([second.variantId, third.variantId], first.variantId, context.tier, context.feedback, context.relationships),
    evaluateCandidate([first.variantId, third.variantId], second.variantId, context.tier, context.feedback, context.relationships),
    evaluateCandidate([first.variantId, second.variantId], third.variantId, context.tier, context.feedback, context.relationships),
  ].filter(Boolean);
  const average = evaluations.reduce((sum, evaluation) => sum + evaluation.score, 0) / evaluations.length;
  return {
    score: Number(average.toFixed(1)),
    reasons: evaluations
      .flatMap((evaluation) => evaluation.reasons)
      .filter((reason, index, reasons) => reasons.indexOf(reason) === index)
      .slice(0, 2),
  };
}

function unionComboReason(combo, reasons) {
  const rolesInCombo = new Set(combo.map((character) => character.role));
  const tags = new Set(combo.flatMap((character) => character.tags));
  const metricTags = teamMetricTags(combo, { omitDamage: true });
  const backlineCount = combo.filter((character) => character.role === "ranged" || character.role === "mage").length;
  const meleeCount = combo.filter((character) => character.role === "bruiser" || character.role === "assassin" || character.role === "frontline").length;
  const hasLeni = combo.some((character) => character.characterId === "leni");
  const hasInitiate = tags.has("initiate");
  const hasCc = tags.has("cc") || metricTags.includes(t("metric.tag.ccHigh"));
  const hasPeel = tags.has("peel") || tags.has("shield") || tags.has("healing") || metricTags.includes(t("metric.tag.utilityHigh"));
  const hasDamage = teamMetricTags(combo).includes(t("metric.tag.damageHigh"));

  if (hasLeni && meleeCount >= 2 && (hasInitiate || hasCc || hasPeel)) {
    return t("union.reason.leniSustain");
  }
  if (backlineCount === 3 && (hasCc || hasPeel) && hasDamage) {
    return t("union.reason.backlineCC");
  }
  if (meleeCount === 3 && hasInitiate && hasCc && hasDamage) {
    return t("union.reason.meleeInitiate");
  }
  if (rolesInCombo.has("frontline") && (rolesInCombo.has("ranged") || rolesInCombo.has("mage"))) {
    return t("union.reason.frontlineRanged");
  }
  if ((rolesInCombo.has("bruiser") || rolesInCombo.has("assassin")) && tags.has("focus")) {
    return t("union.reason.bruiserFocus");
  }
  if (hasInitiate && hasCc) {
    return t("union.reason.initiateCC");
  }
  if (metricTags.length > 0) {
    return t("union.reason.metricTags", { tags: metricTags.slice(0, 2).join(" · ") });
  }
  return reasons[0] ?? t("union.reason.default");
}
const matchupReferenceCache = new Map();
const matchupPages = new Map();
let rotateMatchupExamples = createMatchupRotation();
function renderMatchupGuidance(team, cores = {}, refresh = false) {
  if (team.length !== 3) return "";
  const tier = tierSelect.value;
  if (!matchupReferenceCache.has(tier)) {
    const resolved = new Map(tournamentBuilds.map(row => {
      const members = row.members.map(member => characterById(member.variantId)).filter(Boolean);
      const coreMap = Object.fromEntries(row.members.map(member => [member.variantId, member.core]));
      return [row, effectiveCombatTeam(members, coreMap, tier)];
    }));
    matchupReferenceCache.set(tier, resolved);
  }
  const ownCores = Object.fromEntries(team.map(character => [character.variantId,
    cores[character.variantId] ?? defaultCoreForVariant(character.variantId, tier)?.core]));
  const context = encodeURIComponent(JSON.stringify([tier, team.map(c => [c.variantId, ownCores[c.variantId]]).sort()]));
  let page = matchupPages.get(context);
  if (!page || refresh) {
    const rows = matchupGuidance(effectiveCombatTeam(team, ownCores, tier), tournamentBuilds,
      row => matchupReferenceCache.get(tier).get(row),
      (reason, examples) => rotateMatchupExamples(`${context}:${reason}`, examples));
    page = { team, cores: ownCores, rows };
    matchupPages.set(context, page);
    if (matchupPages.size > 100) matchupPages.delete(matchupPages.keys().next().value);
  }
  const rows = page.rows;
  const items = rows.map(row => {
    const formatMember = member => {
      const character = characterById(member.variantId);
      const coreName = normalizeCoreName(member.core);
      const icon = coreIconPath(coreName);
      const core = icon ? ` <img class="matchup-core" src="${icon}" alt="${coreName}" title="${coreName}" loading="lazy">` : "";
      return `<span class="matchup-member"><img src="${character.image}" alt="" width="24" height="24" loading="lazy"><span><b>${t(`char.${character.id}`)}</b><small>${t(`weapon.${character.weapon}`)}${core}</small></span></span>`;
    };
    const actorNames = ids => ids.map(id => {
      const character = characterById(id);
      return character ? `${t(`char.${character.id}`)} (${t(`weapon.${character.weapon}`)})` : "";
    }).filter(Boolean).join(" · ");
    const examples = row.examples.map(example => `<li><div class="matchup-lineup">${example.members.map(formatMember).join('')}</div><p>${t(`matchup.detail.${row.reason}`, {
      own: actorNames(example.ownActors), enemy: actorNames(example.enemyActors),
    })}</p></li>`).join("");
    return `<li class="matchup-${row.kind}"><strong>${t(`matchup.${row.kind}`)}</strong>
      <p>${t(`matchup.${row.reason}`)}</p><ol class="matchup-examples">${examples}</ol></li>`;
  }).join("");
  return `<section class="matchup-guidance" data-matchup-context="${context}" aria-label="${t("matchup.title")}"><strong>${t("matchup.title")}</strong>
    <small>${t("matchup.basis")}</small>
    ${items ? `<ul>${items}</ul>` : `<p>${t("matchup.insufficient")}</p>`}</section>`;
}

function refreshMatchupSection(section) {
  const page = matchupPages.get(section.dataset.matchupContext);
  if (page) section.outerHTML = renderMatchupGuidance(page.team, page.cores, true);
}
function renderLazyMatchupGuidance(team, cores = {}) {
  if (team.length !== 3) return '';
  const payload = encodeURIComponent(JSON.stringify([team.map(member => member.variantId), cores]));
  return `<details class="lazy-matchup" data-lazy-matchup="${payload}"><summary>${t('matchup.title')}</summary><div class="lazy-matchup-content"></div></details>`;
}
function populateLazyMatchup(details) {
  if (!details.dataset.lazyMatchup || details.dataset.matchupLoaded) return;
  const [ids, cores] = JSON.parse(decodeURIComponent(details.dataset.lazyMatchup));
  details.querySelector('.lazy-matchup-content').innerHTML = renderMatchupGuidance(ids.map(characterById).filter(Boolean), cores, true);
  details.dataset.matchupLoaded = 'true';
}
document.addEventListener("toggle", event => {
  if (event.target.tagName !== 'DETAILS' || !event.target.open) return;
  populateLazyMatchup(event.target);
  if (event.target.dataset.matchupViewed) {
    event.target.querySelectorAll('.matchup-guidance').forEach(refreshMatchupSection);
  }
  event.target.dataset.matchupViewed = 'true';
}, true);

function unionSubjectName(character) {
  const name = t(`char.${character.id}`);
  if (getLanguage() !== "ko") return name;
  const finalCode = name.charCodeAt(name.length - 1) - 0xac00;
  return name + (finalCode >= 0 && finalCode <= 11171 && finalCode % 28 !== 0 ? "이" : "가");
}

function unionComboPlan(combo) {
  const { primary } = teamCombatPlan(displayCombatTeam(combo));
  if (primary) return t(`concept.${primary}.plan`);
  const tags = new Set(combo.flatMap((character) => character.tags));
  const { total, average } = teamMetricProfile(combo);
  const backlineCount = combo.filter((character) => character.role === "ranged" || character.role === "mage").length;
  const meleeCount = combo.filter((character) => character.role === "bruiser" || character.role === "assassin" || character.role === "frontline").length;
  const tankCount = combo.filter((character) => character.role === "frontline").length;
  const supportCount = combo.filter((character) => character.role === "support").length;
  const hasLeni = combo.some((character) => character.characterId === "leni");
  const hasLenox = combo.some((character) => character.characterId === "lenox");
  const hasCoreline = combo.some((character) => character.characterId === "coreline");
  const hasVanya = combo.some((character) => character.characterId === "vanya");
  const hasInitiate = tags.has("initiate") || total.crowdControl >= 9;
  const hasFocus = tags.has("focus") || tags.has("burst");
  const hasPeel = tags.has("peel") || tags.has("shield") || tags.has("healing") || total.utility >= 8;
  const hasZone = tags.has("zone") || tags.has("poke") || tags.has("range");
  const hasDive = tags.has("dive") || tags.has("mobility") || average.mobility >= 3.6;
  const hasObjective = tags.has("objective");
  const firstEngagers = combo.filter(isFirstEngageStyle);
  const rangedHelpers = combo.filter(helpsMeleeEngage);
  const diveFollowers = combo.filter(likesDiveFollow);
  const counterOnly = combo.filter(isCounterOnlyRanged);
  const pokeThenEngage = combo.filter(isPokeThenEngage);
  const guardOnly = combo.filter(isGuardOnly);

  // Shield/utility tanks can open a fight, but with two ranged allies the plan
  // should emphasize protection instead of telling them to dive immediately.
  const protectionTank = combo.some((character) => character.role === "frontline"
    && isGuardSometimesEngage(character) && character.tags.includes("shield")
    && character.tags.includes("utility"));
  if (protectionTank && backlineCount >= 2) {
    return t("union.plan.shieldGuardBackline");
  }

  if (hasLeni && meleeCount >= 2 && (hasInitiate || hasPeel || total.crowdControl >= 6)) {
    return t("union.plan.leniFrontball");
  }
  if (firstEngagers.length >= 1 && meleeCount >= 2) {
    return t("union.plan.meleeEngage", { first: unionSubjectName(firstEngagers[0]) });
  }
  if (firstEngagers.length >= 1 && rangedHelpers.length >= 1) {
    return t("union.plan.engageWithRanged", { first: unionSubjectName(firstEngagers[0]), ranged: unionSubjectName(rangedHelpers[0]) });
  }
  if (firstEngagers.length >= 1 && diveFollowers.length >= 1) {
    return t("union.plan.engageWithDive", { first: unionSubjectName(firstEngagers[0]) });
  }
  if (guardOnly.length >= 1 && backlineCount >= 2) {
    return t("union.plan.guardBackline", { guard: unionSubjectName(guardOnly[0]) });
  }
  if (counterOnly.length >= 2 || (counterOnly.length >= 1 && pokeThenEngage.length >= 1)) {
    return t("union.plan.counterOnly");
  }

  if (hasLenox && backlineCount >= 2) {
    return t("union.plan.lenoxGuard");
  }
  if (tankCount === 1 && meleeCount === 2 && backlineCount === 0) {
    return t("union.plan.tankMelee");
  }
  if (supportCount >= 1 && total.damage >= 10) {
    return t("union.plan.supportDamage");
  }
  if (hasCoreline && meleeCount >= 1) {
    return t("union.plan.corelineAssist");
  }
  if (hasVanya) {
    return t("union.plan.vanya");
  }
  if (meleeCount >= 2 && hasInitiate && hasFocus) {
    return t("union.plan.meleeInitiateCC");
  }
  if (meleeCount === 3 && hasDive) {
    return t("union.plan.meleeDive");
  }
  if (backlineCount === 3 && hasPeel) {
    return t("union.plan.backlinePeel");
  }
  if (backlineCount >= 2 && hasZone) {
    return t("union.plan.backlineZone");
  }
  if (hasObjective && hasZone) {
    return t("union.plan.objectiveZone");
  }
  if (hasInitiate && total.crowdControl >= 8) {
    return t("union.plan.initiateCC");
  }
  if (hasPeel && total.damage >= 10) {
    return t("union.plan.peelDamage");
  }
  if (average.mobility >= 3.6) {
    return t("union.plan.mobility");
  }
  return t("union.plan.default");
}

function yieldToUi() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function updateUnionCalculateButton() {
  if (!unionConfirmButton) return;
  unionConfirmButton.disabled = isUnionCalculating;
  unionConfirmButton.setAttribute("aria-busy", String(isUnionCalculating));
  unionConfirmButton.textContent = isUnionCalculating ? t("button.unionCalculating") : t("button.unionConfirm");
}

async function buildUnionCombos(players, rosters) {
  // Pre-rank each player's roster by individual score (solo evaluate), keep top 12
  const tier = tierSelect.value;
  const context = { tier, feedback: remoteFeedback, relationships: currentRelationshipRows() };
  const ranked = rosters.map((roster) => {
    if (roster.length <= 12) return roster;
    const scored = roster.map((character) => {
      const ev = evaluateCandidate([], character.variantId, tier, context.feedback, context.relationships);
      return { character, score: ev?.score ?? 0 };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 12).map((x) => x.character);
  });

  const combos = [];
  let checked = 0;

  for (const first of ranked[0]) {
    for (const second of ranked[1]) {
      for (const third of ranked[2]) {
        checked += 1;
        if (checked % 200 === 0) await yieldToUi();
        const uniqueCharacters = new Set([first.characterId, second.characterId, third.characterId]);
        if (uniqueCharacters.size < 3) continue;
        const scoreInfo = unionComboScore([first, second, third], context);
        combos.push({ players, combo: [first, second, third], ...scoreInfo });
      }
    }
  }

  return combos.sort((a, b) => b.score - a.score).slice(0, 24);
}

function renderUnionComboResults() {
  const combos = _unionComboCache;
  unionSummary.removeAttribute("data-state");
  unionSummary.textContent = t("union.comboCount", { count: combos.length });
  if (combos.length === 0) {
    unionResults.innerHTML = `<p class="empty-state">${t("union.noCombo")}</p>`;
    return;
  }

  const visible = combos.slice(0, unionComboLimit);
  const hasMore = combos.length > unionComboLimit;

  const cards = visible
    .map((item, index) => {
      return `
        <article class="union-combo-card">
          <div class="combo-card-head">
            <span class="recommendation-rank">${t("union.comboLabel", { index: index + 1 })}</span>
            ${qualityBadge(item.score, { compact: true })}
          </div>
          <div class="union-combo-members">
            ${item.combo
              .map((character) => `
                <span class="combo-face">
                  <img src="${character.image}" alt="">
                  <span>
                    <strong>${t(`char.${character.id}`)}</strong>
                    <small>${t(`weapon.${character.weapon}`)}</small>
                  </span>
                </span>
              `)
              .join("")}
          </div>
          <p>${unionComboPlan(item.combo)}</p>
          ${renderTeamConcepts(item.combo)}
          ${renderLazyMatchupGuidance(item.combo)}
        </article>
      `;
    })
    .join("");

  const showMoreBtn = hasMore
    ? `<button class="show-more-button" type="button" data-show-more-union>${t("recommend.showMore", { remaining: combos.length - unionComboLimit })}</button>`
    : "";

  unionResults.innerHTML = cards + showMoreBtn;
}

function renderUnionResultPrecheck() {
  normalizeUnionPlayers();
  const rosterPlayers = unionRosterPlayers();
  const players = activeUnionPlayers();
  unionSummary.removeAttribute("data-state");
  if (rosterPlayers.length < 3) {
    unionSummary.textContent = t("union.registered", { count: rosterPlayers.length });
    unionResults.innerHTML = `
      <div class="setup-recommendation-empty">
        <strong>${t("union.minPlayers")}</strong>
        <span>${t("union.minPlayersDesc")}</span>
      </div>
    `;
    return false;
  }

  if (players.length !== 3) {
    unionSummary.textContent = t("union.players", { count: players.length });
    unionResults.innerHTML = `
      <div class="setup-recommendation-empty">
        <strong>${t("union.selectPlayers")}</strong>
        <span>${t("union.selectPlayersDesc")}</span>
      </div>
    `;
    return false;
  }

  const emptyPlayer = players.find((player) => unionRosters[player].size === 0);
  if (emptyPlayer !== undefined) {
    unionSummary.textContent = t("union.waiting");
    unionResults.innerHTML = `
      <div class="setup-recommendation-empty">
        <strong>${t("union.emptyRoster", { name: unionPlayerName(emptyPlayer) })}</strong>
        <span>${t("union.emptyRosterDesc")}</span>
      </div>
    `;
    return false;
  }

  return true;
}

function unionRecommendationKey() {
  const players = activeUnionPlayers();
  return JSON.stringify({
    players,
    rosters: players.map((player) => [...unionRosters[player]].sort()),
    tier: tierSelect.value,
    language: getLanguage(),
    stats: [officialStatsVersion, recentMetaVersion(), rankedTeamVersion()],
    tournament: tournamentStatsVersion,
    feedback: dataSignature(remoteFeedback),
    relationships: dataSignature(currentRelationshipRows()),
  });
}

async function renderUnionResults() {
  if (isUnionCalculating) return;
  if (!renderUnionResultPrecheck()) return;

  const players = activeUnionPlayers();
  const rosters = players.map((player) => [...unionRosters[player]].map(variantById).filter(Boolean));
  const inputKey = unionRecommendationKey();

  isUnionCalculating = true;
  unionComboLimit = 5;
  _unionComboCache = [];
  updateUnionCalculateButton();
  unionSummary.dataset.state = "loading";
  unionSummary.textContent = t("union.calculating");
  unionResults.innerHTML = `<div class="union-loading" role="status">${t("union.calculatingDesc")}</div>`;

  try {
    await yieldToUi();
    const combos = await buildUnionCombos(players, rosters);
    if (unionRecommendationKey() !== inputKey) {
      _unionResultKey = "";
      unionSummary.removeAttribute("data-state");
      unionSummary.textContent = t("union.waiting");
      unionResults.innerHTML = "";
      renderUnionResultPrecheck();
      return;
    }
    _unionComboCache = combos;
    _unionResultKey = inputKey;
    renderUnionComboResults();
  } finally {
    isUnionCalculating = false;
    updateUnionCalculateButton();
  }
}

function renderUnion() {
  renderUnionPlayers();
  renderUnionRoleFilters();
  renderUnionCharacters();
  if (_unionResultKey && _unionResultKey !== unionRecommendationKey() && !isUnionCalculating) {
    _unionResultKey = "";
    _unionComboCache = [];
    unionSummary.textContent = t("union.waiting");
    unionResults.innerHTML = "";
    renderUnionResultPrecheck();
  }
}

function savePlayableCharacters() {
  localStorage.setItem(playableStorageKey, JSON.stringify([...playableVariantIds]));
}

function savePresetsToStorage() {
  saveRosterPresets(localStorage, playablePresets);
  renderPresetSelect();
  updateUnionPresetDropdowns();
}

// ── Union presets ──────────────────────────────────────────
let _unionPresetSaveTimer = null;

function saveUnionPresetsToStorage() {
  savePresetsToStorage();
}

function getUnionAutoPresetName() {
  let n = 1;
  const existingNames = new Set(unionPresets.map((p) => p.name));
  while (existingNames.has(t("preset.autoName", { n }))) n++;
  return t("preset.autoName", { n });
}

function buildUnionPresetDropdownHTML() {
  const items = unionPresets.map((p, i) => `<button class="updd-item" type="button" data-preset-index="${i}">${escapePresetName(p.name)}</button>`).join("");
  const isEmpty = unionPresets.length === 0;
  const displayText = isEmpty ? t("preset.empty") : t("preset.selectPlaceholder");
  return `
    <div class="union-preset-dropdown${isEmpty ? " updd-empty" : ""}" data-selected-index="">
      <button class="updd-trigger ghost-button" type="button" aria-expanded="false"${isEmpty ? " disabled" : ""}>
        <span class="updd-value">${displayText}</span>
        <span class="updd-arrow">v</span>
      </button>
      <div class="updd-list">${items}</div>
    </div>
  `;
}

function renderUnionPresetPanel() {
  const previousName = unionPresetPanel.querySelector("#union-preset-name-input")?.value ?? "";
  const playerRows = Array.from({ length: 4 }, (_, playerIndex) => `
    <div class="union-preset-row" data-preset-player="${playerIndex}">
      <span class="union-preset-row-label">${unionPlayerName(playerIndex)}</span>
      ${buildUnionPresetDropdownHTML()}
      <button class="ghost-button union-preset-load-btn" type="button" disabled>${t("button.load")}</button>
      <button class="ghost-button union-preset-delete-btn" type="button" disabled>${t("button.delete")}</button>
    </div>
  `).join("");

  unionPresetPanel.innerHTML = `
    <p class="preset-shared-hint">${t("preset.sharedHint")}</p>
    <div class="union-preset-save-row">
      <input id="union-preset-name-input" type="text" maxlength="18" placeholder="${t("preset.namePlaceholder")}">
      <button class="ghost-button union-preset-save-btn" type="button">${t("button.save")}</button>
      <span class="union-preset-saved-msg" id="union-preset-saved-msg" aria-live="polite"></span>
    </div>
    ${playerRows}
  `;
  const nameInput = unionPresetPanel.querySelector("#union-preset-name-input");
  if (nameInput) nameInput.value = previousName;
}

function ensureUnionPresetPanel() {
  if (!unionPresetPanel.querySelector("#union-preset-name-input")) {
    renderUnionPresetPanel();
    return;
  }
  updateUnionPresetDropdowns();
}

function updateUnionPresetDropdowns() {
  const hint = unionPresetPanel.querySelector(".preset-shared-hint");
  if (hint) hint.textContent = t("preset.sharedHint");
  const nameInput = unionPresetPanel.querySelector("#union-preset-name-input");
  if (nameInput) nameInput.placeholder = t("preset.namePlaceholder");
  unionPresetPanel.querySelector(".union-preset-save-btn")?.replaceChildren(document.createTextNode(t("button.save")));

  unionPresetPanel.querySelectorAll("[data-preset-player]").forEach((row) => {
    const playerIndex = Number(row.dataset.presetPlayer ?? 0);
    const label = row.querySelector(".union-preset-row-label");
    if (label) label.textContent = unionPlayerName(playerIndex);
    row.querySelector(".union-preset-load-btn")?.replaceChildren(document.createTextNode(t("button.load")));
    row.querySelector(".union-preset-delete-btn")?.replaceChildren(document.createTextNode(t("button.delete")));

    const dropdown = row.querySelector(".union-preset-dropdown");
    const loadBtn = row.querySelector(".union-preset-load-btn");
    const deleteBtn = row.querySelector(".union-preset-delete-btn");
    if (!dropdown) return;

    const previousName = dropdown.dataset.selectedIndex === "" ? null : dropdown.querySelector(".updd-value").textContent;
    const matchedIndex = unionPresets.findIndex(p => p.name === previousName);
    const prevIndex = matchedIndex >= 0 ? String(matchedIndex) : "";
    const list = dropdown.querySelector(".updd-list");
    list.innerHTML = unionPresets.map((p, i) => `<button class="updd-item" type="button" data-preset-index="${i}">${escapePresetName(p.name)}</button>`).join("");

    const trigger = dropdown.querySelector(".updd-trigger");
    const valueEl = dropdown.querySelector(".updd-value");
    const validPrev = prevIndex !== "" && unionPresets[Number(prevIndex)];
    if (validPrev) {
      dropdown.dataset.selectedIndex = prevIndex;
      valueEl.textContent = unionPresets[Number(prevIndex)].name;
      list.querySelectorAll(".updd-item").forEach((btn) => {
        btn.classList.toggle("selected", btn.dataset.presetIndex === prevIndex);
      });
    } else {
      dropdown.dataset.selectedIndex = "";
      valueEl.textContent = unionPresets.length === 0 ? t("preset.empty") : t("preset.selectPlaceholder");
      list.querySelectorAll(".updd-item").forEach((btn) => btn.classList.remove("selected"));
    }

    const empty = unionPresets.length === 0;
    dropdown.classList.toggle("updd-empty", empty);
    trigger.disabled = empty;
    if (loadBtn) loadBtn.disabled = empty || dropdown.dataset.selectedIndex === "";
    if (deleteBtn) deleteBtn.disabled = empty || dropdown.dataset.selectedIndex === "";
  });
}

function renderPresetSelect() {
  const previousName = presetSelect.value === "" ? null : presetSelect.selectedOptions[0]?.textContent;
  const matchedIndex = playablePresets.findIndex(p => p.name === previousName);
  const currentValue = matchedIndex >= 0 ? String(matchedIndex) : "";
  // 기존 동적 option만 제거 (value="" 인 기본 option 유지)
  while (presetSelect.options.length > 1) {
    presetSelect.remove(1);
  }
  playablePresets.forEach((preset, index) => {
    const opt = document.createElement("option");
    opt.value = String(index);
    opt.textContent = preset.name;
    presetSelect.appendChild(opt);
  });
  // 이전 선택 복원 시도
  presetSelect.value = currentValue;
  if (presetSelect.value !== currentValue) presetSelect.value = "";
  loadPresetButton.disabled = presetSelect.value === "";
  deletePresetButton.disabled = presetSelect.value === "";
}

function getAutoPresetName() {
  let n = 1;
  const existingNames = new Set(playablePresets.map((p) => p.name));
  while (existingNames.has(t("preset.autoName", { n }))) n++;
  return t("preset.autoName", { n });
}

function savePreset() {
  const rawName = presetNameInput.value.trim();
  const name = rawName || getAutoPresetName();
  // An empty setup filter means all variants, whereas an empty Union roster means none.
  const variants = playableVariantIds.size ? [...playableVariantIds] : characterVariants.map(c => c.variantId);
  // 동일 이름이 있으면 덮어쓰기
  const existing = playablePresets.findIndex((p) => p.name === name);
  if (existing >= 0) {
    playablePresets[existing].variants = variants;
  } else {
    playablePresets.push({ name, variants });
  }
  savePresetsToStorage();
  presetNameInput.value = "";
  renderPresetSelect();
  // 방금 저장한 프리셋 선택 상태로 설정
  const savedIndex = playablePresets.findIndex((p) => p.name === name);
  if (savedIndex >= 0) presetSelect.value = String(savedIndex);
  loadPresetButton.disabled = presetSelect.value === "";
  deletePresetButton.disabled = presetSelect.value === "";
  completeWalkthroughAction("preset");
}

function loadPreset() {
  const index = Number(presetSelect.value);
  const preset = playablePresets[index];
  if (!preset) return;
  playableVariantIds.clear();
  preset.variants.forEach((id) => playableVariantIds.add(id));
  savePlayableCharacters();
  renderPlayableTools();
  renderCharacters();
  scheduleRenderRecommendations();
}

function deletePreset() {
  const index = Number(presetSelect.value);
  if (!playablePresets[index]) return;
  playablePresets.splice(index, 1);
  savePresetsToStorage();
  presetSelect.value = "";
  renderPresetSelect();
}

function renderPlayableTools() {
  const count = playableVariantIds.size;
  playableModeButton.classList.toggle("active", playableEditMode);
  playableModeButton.textContent = playableEditMode ? t("playable.done") : t("button.playableMode");
  playableModeButton.setAttribute("aria-pressed", String(playableEditMode));
  clearPlayableButton.disabled = count === 0;
  playableStatus.textContent = count > 0 ? t("playable.limited", { count }) : t("playable.status.all");
}

function togglePlayableCharacter(variantId) {
  const variant = characterVariants.find((character) => character.variantId === variantId);
  if (!variant) return;

  if (playableVariantIds.has(variant.variantId)) {
    playableVariantIds.delete(variant.variantId);
  } else {
    playableVariantIds.add(variant.variantId);
  }

  savePlayableCharacters();
  renderCharacters();
  renderPlayableTools();
  scheduleRenderRecommendations();
}

function syncSelectedFromSlots() {
  selectedIds.clear();
  slotAssignments.slice(1).forEach((variantId) => {
    if (variantId) selectedIds.add(variantId);
  });
  chosenPickId = slotAssignments[0];
  recommendLimit = 12;
  fullTeamLimit = 5;
  _fullTeamState = { status: "idle", compositions: [], anchorId: null };
  setupRecommendationRenderKey = "";
  matchFeedbackRenderKey = "";
}

function assignSlot(slotIndex, id) {
  const characterId = id.split(":")[0];
  for (let index = 0; index < slotAssignments.length; index += 1) {
    if (index === slotIndex) continue;
    if (slotAssignments[index]?.split(":")[0] === characterId) {
      slotAssignments[index] = null;
      slotCores[index] = null;
    }
  }

  slotAssignments[slotIndex] = id;
  slotCores[slotIndex] = null;
  syncSelectedFromSlots();
}

function clearSlot(slotIndex) {
  slotAssignments[slotIndex] = null;
  slotCores[slotIndex] = null;
  syncSelectedFromSlots();
}

function assignNextPick(id) {
  const characterId = id.split(":")[0];
  const existingSlot = slotAssignments.findIndex((variantId) => variantId?.split(":")[0] === characterId);
  if (existingSlot >= 0) {
    // Clicking an already-picked character takes it back out of the team.
    clearSlot(existingSlot);
    return;
  }

  const emptySlot = [1, 2, 0].find((slotIndex) => !slotAssignments[slotIndex]);
  assignSlot(emptySlot ?? 0, id);
}

function renderSelectedTeam() {
  const selected = [...selectedIds].map((id) => characterVariants.find((character) => character.variantId === id));
  selectedCount.textContent = selected.length;

  if (selected.length === 0) {
    selectedTeam.innerHTML = `<p class="empty-state">${t("team.emptyHint")}</p>`;
    return;
  }

  selectedTeam.innerHTML = selected
    .map((character) => `<span class="team-chip">${t(`char.${character.id}`)}<small>${[t(`weapon.${character.weapon}`), character.weaponStyle].filter(Boolean).join(" · ")}</small></span>`)
    .join("");
}

function primaryVariantForCharacter(characterId, weapon) {
  return (
    characterVariants.find((character) => character.characterId === characterId && character.weapon === weapon) ??
    characterVariants.find((character) => character.characterId === characterId)
  );
}

function renderDetectedTeam(matches = [], status = "") {
  if (status) {
    detectedTeam.innerHTML = `<p class="detected-status">${status}</p>`;
    return;
  }

  const assigned = slotAssignments
    .map((variantId, slotIndex) => ({
      slotIndex,
      variant: characterVariants.find((character) => character.variantId === variantId),
    }))
    .filter((item) => item.variant);

  if (assigned.length === 0 && matches.length === 0) {
    detectedTeam.innerHTML = `<p class="detected-status">${t("team.autoHint")}</p>`;
    return;
  }

  const shown = assigned;

  const manualChips = shown
    .map(({ slotIndex, variant }) => {
      const slotText = slotIndex === 0 ? t("slot.self") : t(`slot.teammate${slotIndex}`);
      const coreEl = coreButtonsForSlot(slotIndex, variant, tierSelect.value);
      return `
        <span class="detected-chip">
          <img src="${variant.image}" alt="">
          <strong>${t(`char.${variant.id}`)}</strong>
          <small>${slotText} · ${t(`weapon.${variant.weapon}`)}</small>
          ${coreEl}
        </span>
      `;
    })
    .join("");

  const detectedChips = matches.length > 0 && assigned.length === 0
    ? matches
        .map((match) => {
          const percent = Math.round(match.confidence * 100);
          const weaponLabel = match.weapon ? (primaryVariantForCharacter(match.character.id, match.weapon)?.weapon ?? match.weapon) : null;
          const weaponText = weaponLabel ? ` · ${t(`weapon.${weaponLabel}`)}` : "";
          const slotText = match.isSelf ? t("slot.self") : t("slot.detectedTeammate");
          return `
            <span class="detected-chip">
              <img src="${match.character.image}" alt="">
              <strong>${t(`char.${match.character.id}`)}</strong>
              <small>${slotText}${weaponText} · ${percent}%</small>
            </span>
          `;
        })
        .join("")
    : "";

  detectedTeam.innerHTML = manualChips || detectedChips;
}

function popularFeedbackRows(sortMode = "overall") {
  const rows = new Map();
  popularFeedback.forEach((row) => {
    if (!row.team_key || !row.candidate_id) return;
    const key = compositionCanonicalKey(row);
    if (!key) return;
    const previous = rows.get(key) ?? { teamKey: row.team_key, candidateId: row.candidate_id, likes: 0, dislikes: 0, total: 0, updatedAt: "" };
    previous.likes += row.likes ?? 0;
    previous.dislikes += row.dislikes ?? 0;
    previous.total += row.total ?? 0;
    if (!previous.updatedAt || (row.updated_at ?? "") > previous.updatedAt) previous.updatedAt = row.updated_at ?? "";
    rows.set(key, previous);
  });

  const sorter = sortMode === "recent"
    ? (a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") || b.score - a.score || b.likes - a.likes
    : (a, b) => b.score - a.score || b.likes - a.likes || b.total - a.total;

  return [...rows.values()]
    .map((row) => ({ ...row, score: row.likes - row.dislikes }))
    .filter((row) => row.likes > 0)
    .sort(sorter)
    .slice(0, 14);
}

function currentRelationshipRows() {
  return Array.isArray(popularFeedback) ? popularFeedback : [];
}

function officialBucketForTier(tier = "all", fallback = "all") {
  const bucketMap = {
    all: "all",
    iron_gold: "iron_gold",
    iron_bronze: "iron_gold",
    silver_gold: "iron_gold",
    platinum_diamond: "platinum_diamond",
    meteor_mithril: "meteor_mithril",
    demigod_eternity: "demigod_eternity",
    diamond: "platinum_diamond",
    mithril_plus: "meteor_mithril",
  };
  const preferred = bucketMap[tier] ?? tier ?? "all";
  return officialCandidateStatsByTier?.[preferred] || officialCompositionStatsByTier?.[preferred]
    ? preferred
    : fallback;
}

function placementRankingScore(row) {
  return (
    (row.winRate ?? 0) * 240 +
    (row.top3Rate ?? 0) * 150 +
    (4.5 - (row.avgPlacement ?? 4.5)) * 16
  );
}

function userFeedbackBonus(likes = 0, dislikes = 0, totalOverride = undefined) {
  const total = totalOverride ?? likes + dislikes;
  if (total <= 0) return 0;
  const sentiment = (likes - dislikes) / Math.max(1, total);
  const confidence = Math.min(1, Math.log2(total + 1) / 5);
  return sentiment * confidence * 42;
}

// Bounded form of userFeedbackBonus for the ranking tab, where it sits next to a
// score built from tens of thousands of games and must not be able to move it far.
const RANKING_VOTE_CAP = 3;
const RANKING_VOTE_HALF = 20;

function rankingVoteBonus(likes = 0, dislikes = 0, totalOverride = undefined) {
  const total = totalOverride ?? likes + dislikes;
  if (total <= 0) return 0;
  const sentiment = (likes - dislikes) / Math.max(1, total);
  const shrink = total / (total + RANKING_VOTE_HALF);
  return sentiment * shrink * RANKING_VOTE_CAP;
}

function compositionMembers(row) {
  if (!row) return [];
  if (row.teamKey && row.candidateId) return [...row.teamKey.split("+"), row.candidateId].map(baseFeedbackVariantId).filter(Boolean);
  if (row.team_key && row.candidate_id) return [...String(row.team_key).split("+"), row.candidate_id].map(baseFeedbackVariantId).filter(Boolean);
  if (row.teammates?.length && row.candidate) return [...row.teammates, row.candidate].map(baseFeedbackVariantId).filter(Boolean);
  return [];
}

function compositionCanonicalKey(row) {
  return [...new Set(compositionMembers(row))].sort().join("+");
}

function characterFeedbackRows() {
  const rows = new Map();
  popularFeedback.forEach((row) => {
    if (!row.candidate_id) return;
    const candidateId = baseFeedbackVariantId(row.candidate_id);
    const character = characterById(candidateId);
    const statId = candidateId.includes(":")
      ? character?.variantId ?? candidateId
      : character?.characterId ?? candidateId;
    const previous = rows.get(statId) ?? { likes: 0, dislikes: 0, total: 0 };
    previous.likes += row.likes ?? 0;
    previous.dislikes += row.dislikes ?? 0;
    previous.total += row.total ?? 0;
    rows.set(statId, previous);
  });
  return rows;
}

// Fixed cut-offs at 76/66/55/44 against a score that actually spans 47 to 67: 98 of
// 115 builds came out B, one came out A, and no build in the game could reach S.
// A tier badge that says the same thing about everything is not a tier badge.
//
// Tiers are relative standing, so they are cut by rank instead: top 10% S, next 20%
// A, middle 40% B, next 20% C, bottom 10% D. The absolute score is still shown and
// still orders the list; this only decides where the lines fall.
const RANK_TIER_BANDS = [
  { tier: "S", upTo: 0.10 },
  { tier: "A", upTo: 0.30 },
  { tier: "B", upTo: 0.70 },
  { tier: "C", upTo: 0.90 },
  { tier: "D", upTo: 1.01 },
];

function rankTierByPercentile(index, total) {
  if (total <= 0) return "B";
  const p = (index + 0.5) / total;
  return (RANK_TIER_BANDS.find((band) => p < band.upTo) ?? RANK_TIER_BANDS.at(-1)).tier;
}

function rankerCompositionRows() {
  const rows = new Map();
  for (const row of rankerCompositionStats) {
    const key = compositionCanonicalKey(row);
    if (!key) continue;
    const previous = rows.get(key);
    if (!previous || (row.games ?? 0) > (previous.games ?? 0)) rows.set(key, row);
  }

  return [...rows.values()]
    .map((row) => {
      const score = (row.top3Rate ?? 0) * 4 + (row.winRate ?? 0) * 5 + Math.min(1.5, (row.games ?? 0) / 8) - (row.avgPlacement ?? 5) * 0.18;
      return { ...row, score: score * 20 };
    })
    .sort((a, b) => {
      return b.score - a.score;
    })
    .slice(0, 16);
}

const officialCompositionRowsCache = new Map();

function officialCompositionRows() {
  if (!isCurrentSeason(officialStatsSource)) return [];
  const bucket = officialBucketForTier(tierSelect.value);
  const bucketRows = officialCompositionStatsByTier?.[bucket];
  const candidateRows = officialCandidateStatsByTier?.[bucket];
  const cached = officialCompositionRowsCache.get(bucket);
  if (cached && cached.bucketRows === bucketRows && cached.candidateRows === candidateRows) return cached.rows;
  const sourceRows = bucketRows ?? [];

  const rows = new Map();
  sourceRows.forEach((row) => {
    if (!isValidRankStat(row) || row.teammates?.length!==2) return;
    const members=[row.candidate,...row.teammates];
    const a=characterById(members[0]),b=characterById(members[1]),c=characterById(members[2]);
    if(!a||!b||!c||a.characterId===b.characterId||a.characterId===c.characterId||b.characterId===c.characterId)return;
    const key=members.sort().join("+");
    const previous = rows.get(key);
    if (!previous || (row.games ?? 0) > (previous.games ?? 0)) {
      rows.set(key, row);
    }
  });

  const limit=24;
  const top=[];
  const prior=rankBaseline(Object.values(candidateRows??{}));
  const compare=(a,b)=>b.score-a.score||b.row.games-a.row.games||a.key.localeCompare(b.key,'en');
  for(const [key,row] of rows){
    const entry={row,key,score:calibratedRankScore(row,prior,120)};
    if(top.length===limit&&compare(entry,top.at(-1))>=0)continue;
    let index=top.findIndex(current=>compare(entry,current)<0);
    if(index<0)index=top.length;
    top.splice(index,0,entry);
    if(top.length>limit)top.pop();
  }
  const result = top.map(({ row, score }) => ({
    ...row, score, teamKey: [...row.teammates].sort().join("+"), candidateId: row.candidate, source: "official",
  }));
  officialCompositionRowsCache.set(bucket, { bucketRows, candidateRows, rows: result });
  return result;
}

function combinedCompositionRows(sortMode = "overall") {
  const officialRows = officialCompositionRows();
  const feedbackRows = popularFeedbackRows(sortMode).map((row) => ({
    ...row,
    source: "feedback",
    score: userFeedbackBonus(row.likes, row.dislikes, row.total) + (sortMode === "recent" ? 18 : 12),
  }));

  const rows = new Map();
  officialRows.forEach((row) => rows.set(compositionCanonicalKey(row), row));
  feedbackRows.forEach((row) => {
    const key = compositionCanonicalKey(row);
    if (!key) return;
    const previous = rows.get(key);
    rows.set(key, previous
      ? {
          ...previous,
          likes: row.likes,
          dislikes: row.dislikes,
          total: row.total,
          updatedAt: row.updatedAt,
          score: previous.score + row.score,
          source: "mixed",
        }
      : row);
  });

  return [...rows.values()]
    .sort((a, b) => {
      if (sortMode === "recent") {
        return (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") || b.score - a.score;
      }
      return b.score - a.score;
    })
    .slice(0, 14);
}

function rankerCharacterRows(role = "all") {
  const tier=tierSelect.value;
  const phase=currentSeason();
  const recentOnly=phase.phase==='preseason'||!isCurrentSeason(officialStatsSource);
  const bucket=recentOnly?'all':officialBucketForTier(tier);
  const officialRows=recentOnly?null:officialCandidateStatsByTier?.[bucket]??{};
  const feedback=recentOnly?null:popularFeedback;
  const version=recentMetaVersion();
  const cache=rankerCharacterRows.cache??=new Map();
  const saved=cache.get(tier);
  const byRole=(rows)=>role==='all'?rows:rows.filter(row=>characterRolesById(row.characterId).includes(role));
  if(saved?.version===version&&saved.stats===officialRows&&saved.feedback===feedback)return byRole(saved.rows);

  let rows;
  if(recentOnly){
    rows=characterVariants.flatMap(c=>{
      const e=recentRankingEvidence(c.variantId,tier);
      if(!e||!e.cohort.transfer||e.row.games<(e.cohort.key==='unrank'?PRESEASON_META_POLICY.minGames:300))return [];
      return [{characterId:c.variantId,score:58+recentStrengthCorrection(c.variantId,tier,0)*46,
        games:e.row.games,top3Rate:e.top3Rate,winRate:e.winRate,avgPlacement:e.avgPlacement}];
    });
  } else {
    const feedbackByCharacter=characterFeedbackRows();
    const prior=rankBaseline(characterVariants.map(c=>officialRows[c.variantId]));
    const variantsPerCharacter=new Map();
    for(const c of characterVariants)variantsPerCharacter.set(c.characterId,(variantsPerCharacter.get(c.characterId)??0)+1);
    const legacyAvailable=DAK_META_SOURCE.seasonKey===phase.seasonKey&&bucket==='all';
    rows=characterVariants.flatMap(c=>{
      const official=officialRows[c.variantId];
      const ranked=legacyAvailable
        ? rankerCandidateStats[c.variantId]??(variantsPerCharacter.get(c.characterId)===1?rankerCandidateStats[c.characterId]:null)
        : null;
      const raw=isValidRankStat(official)?official:isValidRankStat(ranked)&&ranked.games>=30?ranked:null;
      if(!raw)return [];
      const vote=feedbackByCharacter.get(c.variantId)??(variantsPerCharacter.get(c.characterId)===1?feedbackByCharacter.get(c.characterId):null);
      const strength=calibratedRankScore(raw,prior,raw===official?260:520);
      const adjustment=recentStrengthCorrection(c.variantId,tier,strength);
      const score=58+(strength+adjustment*.55)*22;
      const votes=vote?.total??0;
      const tieBreak=vote?rankingVoteBonus(vote.likes,vote.dislikes,votes):0;
      return [{...raw,characterId:c.variantId,score,votes,tieBreak}];
    });
  }
  rows.sort((a,b)=>b.score-a.score||(b.tieBreak??0)-(a.tieBreak??0)||b.games-a.games||a.characterId.localeCompare(b.characterId,'en'));
  let first=0;
  rows=rows.map((row,index,all)=>{
    if(index===0||row.score!==all[index-1].score)first=index;
    return {...row,tierLabel:rankTierByPercentile(first,all.length)};
  });
  if(cache.size>=20&&!cache.has(tier))cache.clear();
  cache.set(tier,{version,stats:officialRows,feedback,rows});
  return byRole(rows);
}

function renderRankRoleFilters() {
  const filters = [{ id: "all" }, ...roles];
  return `
    <div class="rank-filter-row" aria-label="${t("rank.filterLabel")}">
      ${filters
        .map((role) => {
          const pressed = role.id === activeRankRole ? "true" : "false";
          return `<button class="filter-button" type="button" data-rank-role="${role.id}" aria-pressed="${pressed}">${roleLabel(role.id)}</button>`;
        })
        .join("")}
    </div>
  `;
}

function compositionReason(row, isUserFeedback) {
  const members = compositionMembers(row);
  const characters = members.map(characterById).filter(Boolean);
  const roles = new Set(characters.map((character) => character.role));
  const tags = new Set(characters.flatMap((character) => character.tags));
  const ranges = new Set(characters.map(combatRangeOf));

  if (roles.has("frontline") && (roles.has("ranged") || roles.has("mage"))) {
    return t("comp.frontlineRanged");
  }
  if ((roles.has("bruiser") || roles.has("assassin")) && tags.has("focus")) {
    return t("comp.bruiserFocus");
  }
  if (tags.has("initiate") && tags.has("cc")) {
    return t("comp.initiateCC");
  }
  if (tags.has("peel") && (roles.has("ranged") || roles.has("mage"))) {
    return t("comp.peelRanged");
  }
  if (ranges.has("melee") && ranges.has("ranged")) {
    return t("comp.mixedRange");
  }

  const top3 = Math.round((row.top3Rate ?? 0) * 100);
  if (row.source === "official") return t("comp.officialObserved");
  if (isUserFeedback) return t("comp.userFeedback");
  if (top3 >= 70) return t("comp.rankerTop");
  return t("comp.rankerFrequent");
}

function compositionDetailText(row) {
  const top3 = Number.isFinite(row.top3Rate) ? Math.round(row.top3Rate * 100) : null;
  const games = Math.max(0, Math.round(row.games ?? 0));
  const ratings = Math.max(0, Math.round(row.total ?? 0));
  if (row.source === 'ranked-trio') return rankedEvidenceText(row);

  if (row.source === "mixed") {
    return t("rank.comboMixedDetail", {
      games,
      ratings,
      top3: top3 ?? "-",
    });
  }
  if (row.source === "feedback") {
    return t("rank.comboFeedbackDetail", { count: ratings });
  }
  return t("rank.comboOfficialDetail", {
    count: games,
    top3: top3 ?? "-",
  });
}

function rankedEvidenceText(row) {
  return t('rank.trioEvidence', {
    count:row.games.toLocaleString(), top3:(row.top3Rate*100).toFixed(1),
    win:(row.winRate*100).toFixed(1), placement:row.avgPlacement.toFixed(2),
  });
}

function rankedEvidenceNote(row) {
  return `<p class="detail-section-note">${rankedEvidenceText(row)}${row.games < 20 ? ` · ${t('rank.smallTrioSample')}` : ''}</p>`;
}

function renderCharacterFace(characterId) {
  const character = characterBrief(characterId);
  return `
    <span class="combo-face">
      ${character.image ? `<img src="${character.image}" alt="">` : ""}
      <span>
        <strong>${character.name}</strong>
        <small>${[character.role, character.weapon].filter(Boolean).join(" · ")}</small>
      </span>
    </span>
  `;
}

let dashboardRenderKey = "";
const dashboardDetailDialog = document.querySelector('#dashboard-detail-dialog');
let dashboardDetailOwner = null;

function openDashboardDetails(card, body) {
  dashboardDetailOwner = card;
  const title = card.dataset.dashboardCharacter
    ? card.querySelector('.rank-card-main strong').textContent
    : [...card.querySelector('summary').querySelectorAll('.combo-face strong')].map(node => node.textContent).join(' + ');
  document.querySelector('#dashboard-detail-title').textContent = title;
  const content = document.querySelector('#dashboard-detail-content');
  if (card.dataset.matchupPresented) body.querySelectorAll('.matchup-guidance').forEach(refreshMatchupSection);
  card.dataset.matchupPresented = 'true';
  content.innerHTML = body.innerHTML;
  content.scrollTop = 0;
  if (!dashboardDetailDialog.open) dashboardDetailDialog.showModal();
}

function closeDashboardDetails() {
  const owner = dashboardDetailOwner;
  dashboardDetailOwner = null;
  dashboardDetailDialog.close();
  if (owner) {
    owner.open = false;
    owner.querySelector('summary')?.focus({ preventScroll: true });
  }
}
document.querySelector('#dashboard-detail-close').addEventListener('click', closeDashboardDetails);
dashboardDetailDialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeDashboardDetails();
});
let dashboardBackdropPress = false;
function isDashboardBackdrop(event) {
  if (event.target !== dashboardDetailDialog) return false;
  const box = dashboardDetailDialog.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}
dashboardDetailDialog.addEventListener('pointerdown', event => { dashboardBackdropPress = isDashboardBackdrop(event); });
dashboardDetailDialog.addEventListener('click', event => {
  const dismiss = dashboardBackdropPress && isDashboardBackdrop(event);
  dashboardBackdropPress = false;
  if (dismiss) closeDashboardDetails();
});

function renderDashboardCharacterDetails(id) {
  const row = rankerCharacterRows("all").find(row => row.characterId === id);
  const character = characterById(id);
  if (!row || !character) return '';
  const signature = characterDescription(character, t);
  const cores = topCoresForVariant(character.variantId, tierSelect.value);
  const bucket = officialBucketForTier(tierSelect.value);
  const preseason = currentSeason().phase === "preseason";
  const archiveTeams = preseason ? [] : topRankedTrios(tierSelect.value,Date.now(),character.variantId).slice(0,6);
  const hasCurrentRankedTeams = !preseason && (archiveTeams.length > 0 || isCurrentSeason(officialStatsSource));
  const observed = archiveTeams.length ? archiveTeams : !hasCurrentRankedTeams ? [] :
    observedCharacterCompositions(officialCompositionStatsByTier?.[bucket] ?? [], character.variantId)
      .filter(row => compositionMembers(row).every(characterById));
  const teamEmptyKey = preseason ? "rank.preseasonObservedTeams" : !hasCurrentRankedTeams
    ? "rank.pendingObservedTeams" : "rank.noObservedTeams";
  const values = {
    Games: row.games, Top3: `${Math.round(row.top3Rate * 100)}%`, Win: `${Math.round(row.winRate * 100)}%`,
    Placement: Number.isFinite(row.avgPlacement) ? row.avgPlacement.toFixed(2) : '—',
    Damage: row.avgDamageToPlayer ? Math.round(row.avgDamageToPlayer).toLocaleString() : '—',
    DamageTaken: row.avgDamageFromPlayer ? Math.round(row.avgDamageFromPlayer).toLocaleString() : '—',
    Cc: Number.isFinite(row.avgCcTime) ? `${Math.round(row.avgCcTime)}s` : '—', Votes: row.votes,
  };
  const overview = `<div class="detail-identity"><img src="${character.image}" alt=""><div><strong>${roleLabel(character.role)}</strong><small>${t(`weapon.${character.weapon}`)}</small></div>
    <div class="detail-identity-core">${traitChip(character.variantId, tierSelect.value)}</div></div>
    ${signature ? `<p class="detail-brief">${signature}</p>` : ''}
    ${renderRecentEvidence(character.variantId,tierSelect.value,null,t)}
    <p class="detail-section-note">${t("rank.displayScore", { score: row.score.toFixed(1) })}</p>
    <dl class="detail-stat-grid">${Object.entries(values).filter(([key,value])=>value!=null&&(currentSeason().phase!=='preseason'||['Games','Top3','Win','Placement'].includes(key))).map(([key, value]) => `<div><dt>${t(`rank.detail${key}`)}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  const coreDetails = `${cores.length ? `<table class="dashboard-core-table"><thead><tr>
      <th>${t('rank.coreName')}</th><th>${t('rank.detailGames')}</th><th>${t('rank.detailTop3')}</th><th>${t('rank.detailWin')}</th>
      </tr></thead><tbody>${cores.map(core => `<tr><td>${traitChip(character.variantId, tierSelect.value, core)}</td>
      <td>${core.games.toLocaleString()}</td><td>${(core.top3Rate*100).toFixed(1)}%</td><td>${(core.winRate*100).toFixed(1)}%</td></tr>`).join('')}</tbody></table>` : ''}
    <p class="detail-section-note">${t('rank.coreComparison')}</p>`;
  const teams = `${observed.length ? observed.map(row => {
      const members = compositionMembers(row);
      return `<details class="dashboard-observed-team" data-dashboard-team="${members.join('|')}" data-dashboard-inline="true"><summary>
        <div class="combo-members">${members.map(renderCharacterFace).join('')}</div>
        <p>${compositionDetailText(row.source === 'ranked-trio' ? row : {...row,source:'official'})}</p>
        <span class="dashboard-expand-hint">${t('detail.plan')} <span aria-hidden="true">⌄</span></span>
        </summary><div class="dashboard-detail-body"></div></details>`;
    }).join('') : `<p>${t(teamEmptyKey)}</p>`}`;
  return renderDetailPages([
    {label:t('detail.overview'),html:overview}, {label:t('detail.cores'),html:coreDetails},
    {label:t('skill.title'),html:renderSkillAnalysis(character, cores[0]?.core)},
    {label:t('detail.teams'),html:teams},
    {label:t('detail.synergies'),html:renderCharacterSynergies(character)},
  ]);
}

function renderTrendDetails(ids) {
  if (ids.length === 1) return renderDashboardCharacterDetails(ids[0]);
  if (ids.length === 3) return renderDashboardTeamDetails(ids);
  const seen = new Set();
  const completions = recommend(ids,tierSelect.value,remoteFeedback,undefined,currentRelationshipRows())
    .filter(row=>{const id=row.character.characterId;if(seen.has(id))return false;seen.add(id);return true;}).slice(0,3);
  return `<div class="detail-team-roster">${ids.map(renderCharacterFace).join('')}</div>
    <h3 class="detail-completion-title">${t('trend.complete')}</h3>` + completions.map(row=>{
      const members=[...ids,row.character.variantId];
      return `<details class="dashboard-observed-team" data-dashboard-team="${members.join('|')}" data-dashboard-core="${row.character.variantId}#${row.recommendedCore?.core??''}" data-dashboard-inline="true">
        <summary>${renderCharacterFace(row.character.variantId)}${traitChip(row.character.variantId,tierSelect.value,row.recommendedCore)}
        <span class="dashboard-expand-hint">${t('rank.teamDetails')} ⌄</span></summary><div class="dashboard-detail-body"></div></details>`;
    }).join('');
}

function renderCharacterSynergies(character) {
  const characters = new Map(characterVariants.map(c => [c.characterId,c]));
  if (!isCurrentSeason({seasonId:pairSynergyLiftMeta.maxSeason ?? pairSynergyLiftMeta.minSeason})) return `<p>${t('rank.noSynergy')}</p>`;
  const groups = characterSynergies(character.characterId, officialPairSynergyLift,
    new Set(characters.keys()), { minSamples: pairSynergyLiftMeta.minSamples });
  return `<p class="detail-section-note">${t('rank.synergyBasis')}</p>` +
    ['positive','negative'].map(kind => `<section class="detail-synergy-group ${kind}">
      <h3>${t(kind === 'positive' ? 'rank.synergyPositive' : 'rank.synergyNegative')}</h3>
      ${groups[kind].length ? `<ul>${groups[kind].map(row => {
        const partner = characters.get(row.characterId);
        return `<li><img src="${partner.image}" alt="" loading="lazy"><div><strong>${t(`char.${partner.id}`)}</strong>
          <small>${t(kind === 'positive' ? 'rank.synergyImprovement' : 'rank.synergyDecline',
            {value:Math.abs(row.lift).toFixed(2)})} · ${t('rank.synergySamples',{count:row.games.toLocaleString()})}</small></div></li>`;
      }).join('')}</ul>` : `<p>${t('rank.noSynergy')}</p>`}
    </section>`).join('');
}

function renderDetailPages(pages) {
  return `<div class="detail-pages"><nav class="detail-page-nav" aria-label="${t('recommend.details')}">
    ${pages.map((page,index)=>`<button type="button" data-detail-page="${index}" aria-pressed="${index===0}">${page.label}</button>`).join('')}</nav>
    ${pages.map((page,index)=>`<section class="detail-page" aria-label="${page.label}" data-detail-panel="${index}"${index ? ' hidden' : ''}>${page.html}</section>`).join('')}</div>`;
}

dashboardDetailDialog.addEventListener('click', event => {
  const button = event.target.closest('[data-detail-page]');
  if (!button) return;
  const pages = button.closest('.detail-pages');
  pages.querySelectorAll('.detail-page-nav button').forEach(tab => tab.setAttribute('aria-pressed', String(tab===button)));
  pages.querySelectorAll('.detail-page').forEach(panel => { panel.hidden = panel.dataset.detailPanel !== button.dataset.detailPage; });
});

function renderDashboardTeamDetails(ids, { inline = false, coreOverrides = {} } = {}) {
  const team = ids.map(characterById).filter(Boolean);
  if (team.length !== 3) return '';
  const cores = {...Object.fromEntries(team.map(c => [c.variantId, defaultCoreForVariant(c.variantId, tierSelect.value)?.core])), ...coreOverrides};
  const evaluation = evaluateCandidate(ids.slice(0, 2), ids[2], tierSelect.value,
    remoteFeedback, currentRelationshipRows(), cores);
  const reasons = evaluation?.reasons ?? [];
  const ranked = rankedTrioEvidence(ids,tierSelect.value);
  const plan = teamCombatPlan(displayCombatTeam(team, cores));
  const overview = `<div class="detail-plan-banner"><span>${t('concept.title')}</span>
    ${plan.primary ? `<h3>${t(`concept.${plan.primary}.label`)}</h3>` : ''}
    <p>${plan.primary ? t(`concept.${plan.primary}.plan`) : unionComboPlan(team)}</p></div>
    ${plan.supports.length ? `<div class="detail-support-strip">${plan.supports.map(key=>`<span>${t(`concept.support.${key}`)}</span>`).join('')}</div>` : ''}
    ${ranked ? rankedEvidenceNote(ranked) : ''}
    <div class="detail-diagnosis"><strong>${t('feedback.diagnosis')}</strong>
    <div class="recommendation-tags">${compactReasonLabels(reasons).map(renderReasonTag).join('')}</div></div>
    <details class="detail-evidence"><summary>${t('recommend.details')}</summary>
    <ul class="dashboard-team-reasons">${reasons.slice(0,6).map(reason=>`<li>${reason}</li>`).join('')}</ul></details>`;
  const roles = `<div class="detail-role-list">${team.map(c => {
      const signature = characterDescription(c, t);
      return `<article class="detail-role-card"><div class="detail-role-head"><img src="${c.image}" alt=""><div><strong>${t(`char.${c.id}`)}</strong><small>${characterSubtitle(c)}</small></div>${traitChip(c.variantId,tierSelect.value,{core:cores[c.variantId],name:normalizeCoreName(cores[c.variantId])})}</div>
      ${signature ? `<p>${signature}</p>` : ''}</article>`;
    }).join('')}</div>`;
  const matchup = renderMatchupGuidance(team, cores, true);
  if (inline) return overview + roles + matchup;
  return `<div class="detail-team-roster">${ids.map(renderCharacterFace).join('')}</div>` + renderDetailPages([
    {label:t('detail.plan'),html:overview}, {label:t('detail.roles'),html:roles},
    {label:t('detail.matchups'),html:matchup},
  ]);
}

function renderHomeDashboard() {
  const key = JSON.stringify([getLanguage(), tierSelect.value, officialStatsVersion,
    activeRankRole, activeTrendSize, metaTrends.generatedAt, rankedTeamVersion(), dataSignature(popularFeedback), tournamentStatsVersion, recentMetaVersion(),
    dataSignature(remoteFeedback), dataSignature(currentRelationshipRows())]);
  if (key === dashboardRenderKey && recommendations.querySelector(".recommendation-hub")) return;
  dashboardRenderKey = key;
  const preseason = currentSeason().phase === 'preseason';
  const currentTrends = rankedTeamTrends();
  const trends = currentTrends ?? metaTrends;
  const trendBucket = currentTrends ? rankedTeamBucket(tierSelect.value) : officialBucketForTier(tierSelect.value);
  const stale = preseason || !isCurrentSeason(trends) || !trends.end || !trends.latestMatchAt || Date.now()-Date.parse(trends.latestMatchAt)>4*86400000;
  const eligibleTrendRows = stale ? [] : (trends.byTier?.[trendBucket]?.rows ?? [])
    .filter(row=>row.members.length===activeTrendSize && row.members.every(characterById) && row.members.every(id=>hasFullRankedBaseline(id.split(':')[0],trends.previousStart)));
  const newCharacterNames = (stale?[]:trends.excludedCharacters??[])
    .filter(row=>row.reason==='new-character' && characterById(row.characterId))
    .map(row=>t(`char.${characterById(row.characterId).id}`));
  const trendRows = metaMovementRows(eligibleTrendRows,activeTrendSize,Infinity);
  const trendScale = Math.max(...trendRows.map(row=>Math.abs(row.delta)),0);
  const trendDigits = activeTrendSize===3 ? 3 : 2;
  const trendItems = trendRows.map((row,index)=>{
    const down = row.delta<0;
    const heading = index===0 || down!==(trendRows[index-1].delta<0)
      ? `<h5 class="trend-direction-heading ${down?'trend-direction-down':''}">${down?'▼':'▲'} ${t(down?'trend.decrease':'trend.increase')}</h5>` : '';
    const bar = movementBar(row.delta,trendScale);
    const change = `${down?'':'+'}${(row.delta*100).toFixed(trendDigits)}${t('trend.pointUnit')}`;
    return `${heading}<details class="combo-card trend-card trend-chart-row ${down?'trend-down':'trend-up'}" data-dashboard-trend="${row.members.join('|')}">
    <summary><div class="trend-chart-label"><div class="combo-members">${row.members.map(renderCharacterFace).join('')}</div>
      <strong class="trend-change">${down?'▼':'▲'} ${change} <span aria-hidden="true">⌄</span></strong></div>
    <div class="trend-chart-track" aria-hidden="true"><span class="trend-chart-bar" style="left:${bar.left}%;width:${bar.width}%"></span></div>
    <div class="trend-chart-stats"><span>${t('trend.share',{before:(row.previousShare*100).toFixed(trendDigits),after:(row.recentShare*100).toFixed(trendDigits)})}</span>
    <span>${t('trend.results',{games:row.games,top3:(row.top3Rate*100).toFixed(0)})}</span></div>
    </summary><div class="dashboard-detail-body"></div></details>`;
  }).join('');
  const archivedTrios = preseason ? [] : topRankedTrios(tierSelect.value);
  const overallRows = (preseason?[]:archivedTrios.length ? archivedTrios : officialCompositionRows())
    .filter(row=>compositionMembers(row).length===3 && compositionMembers(row).every(characterById));
  const rankedItems = overallRows
    .map((row,index)=>{
      const members = compositionMembers(row);
      return `<details class="combo-card overall-composition-card" data-dashboard-team="${members.join('|')}">
        <summary><div class="combo-card-head"><span class="recommendation-rank">${index+1}</span><strong>${compositionDetailText(row)}</strong></div>
        <div class="combo-members">${members.map(renderCharacterFace).join('')}</div>
        <p>${compositionReason(row,false)}</p>
        <span class="dashboard-expand-hint">${t('rank.teamDetails')} ⌄</span></summary>
        <div class="dashboard-detail-body"></div></details>`;
    }).join('');
  const currentRankRows = rankerCharacterRows(activeRankRole);
  const reference = !preseason && (!overallRows.length || !currentRankRows.length) ? preseasonReference() : null;
  const allCurrentRankRows = activeRankRole === 'all' ? currentRankRows : rankerCharacterRows('all');
  const showReferenceRanks = Boolean(reference && !allCurrentRankRows.length);
  const rankRows = showReferenceRanks
    ? reference.rows.filter(row => activeRankRole === 'all' || characterRolesById(row.characterId).includes(activeRankRole))
    : currentRankRows;
  const exampleRows = preseason ? allCurrentRankRows : reference?.rows ?? [];
  const showExamples = !overallRows.length && exampleRows.length > 0;
  const examples = showExamples ? preseasonTeamExamples(exampleRows,characterById) : [];
  const overallItems = rankedItems || examples.map(({members,roles})=>`
    <details class="combo-card overall-composition-card" data-dashboard-team="${members.join('|')}">
      <summary><div class="combo-card-head"><strong>${roles.map(roleLabel).join(' · ')}</strong></div>
      <div class="combo-members">${members.map(renderCharacterFace).join('')}</div>
      <span class="dashboard-expand-hint">${t('rank.teamDetails')} ⌄</span></summary>
      <div class="dashboard-detail-body"></div>
    </details>`).join('');
  const rankItems = rankRows
    .map((row, index) => {
      const character = characterBrief(row.characterId);
      const top3 = Math.round(row.top3Rate * 100);
      return `
        <details class="rank-card" data-dashboard-character="${row.characterId}">
          <summary class="rank-card-summary">
            <span class="rank-number">${index + 1}</span>
            ${showReferenceRanks ? `<span class="rank-tier">${t("season.referenceBadge")}</span>` : `<span class="rank-tier rank-tier-${row.tierLabel.toLowerCase()}">${row.tierLabel}</span>`}
            ${character.image ? `<img src="${character.image}" alt="" loading="lazy" decoding="async">` : ""}
            <span class="rank-card-main">
              <strong>${[character.name, character.weapon].filter(Boolean).join(" · ")}</strong>
              <small>${showReferenceRanks
                ? t("season.referenceRow", { count: row.games, top3, share: (row.pickShare * 100).toFixed(2) })
                : t("rank.scoreDetail", { count: row.games, top3 })}</small>
              <span class="dashboard-expand-hint">${t('rank.characterDetails')} <span aria-hidden="true">⌄</span></span>
            </span>
          </summary><div class="dashboard-detail-body"></div>
        </details>
      `;
    })
    .join("");
  const rankRoleLabel = activeRankRole === "all" ? t("rank.allCharacters") : roleLabel(activeRankRole);
  const compositionTitle = preseason ? 'season.practiceTeams' : examples.length ? 'season.referenceTeams' : archivedTrios.length ? 'rank.liveTrios' : 'rank.overallTop';
  const compositionBasis = preseason ? 'season.practiceBasis' : examples.length ? 'season.referenceTeamBasis' : 'rank.overallBasis';
  const rankBasis = showReferenceRanks ? t('season.referenceRankBasis', {
    date: new Date(reference.updatedAt).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }),
  }) : (!preseason && rankRows.length && !isCurrentSeason(officialStatsSource))
    ? t(recentCohort(tierSelect.value).key === 'mithril_plus' ? 'season.mithrilRank' : 'season.diamondOnly')
    : t(preseason ? 'season.normalBasis' : 'rank.characterBasis', { label: rankRoleLabel, count: rankRows.length });

  recommendations.innerHTML = `
    ${!isCurrentSeason(officialStatsSource) || preseason ? `<p class="season-status" role="status">${t(preseason ? 'season.preseason' : showReferenceRanks || examples.length ? 'season.referenceNotice' : 'season.warming')}</p>` : ''}
    <div class="recommendation-hub ranking-dashboard">
      <section class="combo-section composition-overview">
        <div class="section-title-row"><h3>${t('rank.compositionTitle')}</h3></div>
        <div class="combo-split">
          <section class="overall-compositions">
            <h4>${t(compositionTitle)}</h4>
            <p class="trend-period">${archivedTrios.length ? t('rank.liveTriosBasis', {date:new Date(archivedTrios[0].latestMatchAt).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})}) : t(compositionBasis)}</p>
            <div class="combo-grid overall-composition-grid dashboard-scroll" tabindex="0" role="region" aria-label="${t(compositionTitle)}">${overallItems||`<p class="empty-state">${t(isCurrentSeason(officialStatsSource)?'rank.noData':'season.warming')}</p>`}</div>
          </section>
          <section class="trend-section">
        <div class="section-title-row"><h4>${t('trend.title')}</h4></div>
        ${preseason?'':`<div class="trend-period"><p>${stale?t('trend.stale'):t('trend.period',{from:trends.recentStart?new Date(trends.recentStart).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}).slice(5):'—',to:trends.end?new Date(Date.parse(trends.end)-86400000).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}).slice(5):'—'})}</p>${newCharacterNames.length?`<p class="trend-new-character">${t('trend.newCharacterHold',{names:newCharacterNames.join(', ')})}</p>`:''}</div>
        <div class="trend-filters" aria-label="${t('trend.title')}">${[1,2,3].map(size=>`<button type="button" data-trend-size="${size}" aria-pressed="${size===activeTrendSize}">${t(`trend.size${size}`)}</button>`).join('')}</div>`}
        <div class="trend-chart dashboard-scroll" tabindex="0" role="region" aria-label="${t('trend.title')}">
          <div class="combo-grid trend-grid">${trendItems||`<p class="empty-state">${t(preseason?'season.noCompare':stale?'trend.stale':'trend.empty')}</p>`}</div>
        </div>
          </section>
        </div>
      </section>
      ${renderRecentDashboard(tierSelect.value, characterById, t)}
      ${renderSkillCatalog(characterVariants)}
      <section class="rank-section">
        <div class="section-title-row">
          <h3>${t("rank.characterTitle")}</h3>
          <span>${rankBasis}</span>
        </div>
        ${renderRankRoleFilters()}
        <div class="rank-grid dashboard-scroll" tabindex="0" role="region" aria-label="${t('rank.characterTitle')}">${rankItems || `<p class="empty-state">${t(isCurrentSeason(officialStatsSource)?"rank.noData":"season.warming")}</p>`}</div>
      </section>
    </div>
  `;
}

function fullTeamRecommendationKey(anchorId) {
  return JSON.stringify({
    anchorId,
    language: getLanguage(),
    tier: tierSelect.value,
    playable: [...playableVariantIds].sort(),
    cores: selectedCoresMap(),
    stats: [officialStatsVersion, recentMetaVersion(), rankedTeamVersion()],
    tournament: tournamentStatsVersion,
    feedback: dataSignature(remoteFeedback),
    relationships: dataSignature(currentRelationshipRows()),
  });
}

function topDistinctTeammates(results, limit) {
  const seen = new Set();
  return results.filter(row => {
    const id = row.character.characterId;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  }).slice(0, limit);
}

async function renderFullTeamRecommendations() {
  const anchorId = chosenPickId;
  const inputKey = fullTeamRecommendationKey(anchorId);

  // Re-use the result only while all recommendation inputs still match.
  if (_fullTeamState.inputKey === inputKey && _fullTeamState.status !== "idle") {
    if (_fullTeamState.status === "computing") return;
    _renderFullTeamCards();
    return;
  }

  // Fresh computation
  const state = { status: "computing", compositions: [], anchorId, inputKey };
  _fullTeamState = state;
  _renderFullTeamCards();
  await yieldToUi();
  if (_fullTeamState !== state || fullTeamRecommendationKey(chosenPickId) !== inputKey) return;

  const playablePool = playableVariantIds.size > 0 ? [...playableVariantIds] : undefined;
  const tier = tierSelect.value;
  const slot1Results = topDistinctTeammates(recommend([anchorId], tier, remoteFeedback, playablePool, currentRelationshipRows(), selectedCoresMap(), {limit:8,includeAlternates:false}), 8);
  const bestPairs = new Map();

  for (const r1 of slot1Results) {
    await yieldToUi();
    if (_fullTeamState !== state || fullTeamRecommendationKey(chosenPickId) !== inputKey) return;

    const comboCores = { ...selectedCoresMap() };
    if (r1.recommendedCore?.core) comboCores[r1.character.variantId] = r1.recommendedCore.core;
    const slot2Results = topDistinctTeammates(recommend([anchorId, r1.character.variantId], tier, remoteFeedback, playablePool, currentRelationshipRows(), comboCores, {limit:3,includeAlternates:false}), 3);
    for (const r2 of slot2Results) {
      const pairKey = [r1.character.characterId, r2.character.characterId].sort().join("+");
      const combinedRank = (r1.total ?? r1.score) + (r2.total ?? r2.score);
      if ((bestPairs.get(pairKey)?.combinedRank ?? -Infinity) >= combinedRank) continue;
      bestPairs.set(pairKey, {
        teammate1: r1,
        teammate2: r2,
        combinedRank,
        combinedScore: Number(combinedRank.toFixed(1)),
      });
    }
    _fullTeamState.compositions = [...bestPairs.values()].sort((a, b) => b.combinedRank - a.combinedRank);
  }

  _fullTeamState.status = "done";
  _renderFullTeamCards();
}

function _renderFullTeamCards() {
  if (activeView !== "setup") {
    setupRecommendationRenderKey = "";
    return;
  }
  const { compositions, status } = _fullTeamState;
  const header = `
    <div class="full-team-section-header">
      <h3>${t("fullTeam.title")}</h3>
      <span>${t("fullTeam.subtitle")}</span>
    </div>
  `;

  if (compositions.length === 0) {
    recommendations.innerHTML = header + (
      status === "computing"
        ? `<div class="show-more-loading"><span class="show-more-spinner"></span>${t("fullTeam.calculating")}</div>`
        : `<p class="empty-state">${t("recommend.noPlayable")}</p>`
    );
    return;
  }

  const all = compositions; // already sorted, no hard cap — "더 보기" pages through them
  const visible = all.slice(0, fullTeamLimit);
  const moreReady = all.length > fullTeamLimit;

  const cards = visible.map(({ teammate1, teammate2, combinedScore }, index) => {
    const c1 = teammate1.character;
    const c2 = teammate2.character;
    const reasons1 = compactReasonLabels(teammate1.reasons).slice(0, 2).map(renderReasonTag).join("");
    const reasons2 = compactReasonLabels(teammate2.reasons).slice(0, 2).map(renderReasonTag).join("");
    const detailList1 = teammate1.reasons.map((r) => `<li>${r}</li>`).join("");
    const detailList2 = teammate2.reasons.map((r) => `<li>${r}</li>`).join("");
    return `
      <article class="full-team-card">
        <div class="full-team-header">
          <span class="recommendation-rank">${t("fullTeam.rank", { index: index + 1 })}</span>
          ${qualityBadge(combinedScore, { divisor: 2, compact: true })}
        </div>
        <div class="full-team-members">
          <div class="full-team-member">
            <div class="recommendation-avatar">
              <img src="${c1.image}" alt="" loading="lazy" onerror="this.hidden = true; this.nextElementSibling.hidden = false;">
              <span hidden>${t(`char.${c1.id}`).slice(0, 1)}</span>
            </div>
            <div class="full-team-member-info">
              <strong>${t(`char.${c1.id}`)}</strong>
              <small>${characterSubtitle(c1)}</small>
              ${traitChip(c1.variantId, tierSelect.value, teammate1.recommendedCore)}
              <div class="recommendation-tags">${reasons1}</div>
            </div>
          </div>
          <div class="full-team-member">
            <div class="recommendation-avatar">
              <img src="${c2.image}" alt="" loading="lazy" onerror="this.hidden = true; this.nextElementSibling.hidden = false;">
              <span hidden>${t(`char.${c2.id}`).slice(0, 1)}</span>
            </div>
            <div class="full-team-member-info">
              <strong>${t(`char.${c2.id}`)}</strong>
              <small>${characterSubtitle(c2)}</small>
              ${traitChip(c2.variantId, tierSelect.value, teammate2.recommendedCore)}
              <div class="recommendation-tags">${reasons2}</div>
            </div>
          </div>
        </div>
        <details class="recommendation-details full-team-details">
          <summary>${t("recommend.details")}</summary>
          <div class="full-team-detail-body">
            <p class="full-team-detail-name">${t(`char.${c1.id}`)}</p>
            ${renderRecentEvidence(c1.variantId, tierSelect.value, teammate1.recommendedCore?.core, t)}
            <ul>${detailList1}</ul>
            <p class="full-team-detail-name">${t(`char.${c2.id}`)}</p>
            ${renderRecentEvidence(c2.variantId, tierSelect.value, teammate2.recommendedCore?.core, t)}
            <ul>${detailList2}</ul>
          </div>
        </details>
        ${renderTeamConcepts([characterById(chosenPickId), c1, c2].filter(Boolean), {
          ...selectedCoresMap(), [c1.variantId]: teammate1.recommendedCore?.core, [c2.variantId]: teammate2.recommendedCore?.core,
        })}
        ${renderLazyMatchupGuidance([characterById(chosenPickId), c1, c2].filter(Boolean), {
          ...selectedCoresMap(), [c1.variantId]: teammate1.recommendedCore?.core, [c2.variantId]: teammate2.recommendedCore?.core,
        })}
        <div class="full-team-actions">
          <button class="feedback-button" type="button"
            data-apply-combo="${teammate1.character.variantId}|${teammate2.character.variantId}"
            data-combo-core1="${teammate1.recommendedCore?.core ?? ""}"
            data-combo-core2="${teammate2.recommendedCore?.core ?? ""}">
            ${t("fullTeam.applyCombo")}
          </button>
        </div>
      </article>
    `;
  }).join("");

  let footer = "";
  if (moreReady) {
    footer = `<button class="show-more-button" type="button" data-show-more-full-team>${t("recommend.showMore", { remaining: all.length - fullTeamLimit })}</button>`;
  } else if (status === "computing") {
    footer = `<div class="show-more-loading"><span class="show-more-spinner"></span>${t("fullTeam.calculating")}</div>`;
  }

  recommendations.innerHTML = feedbackCTABanner() + seasonRecommendationNotice() + header + cards + footer;
}

function renderPlayerHistoryStatus() {
  playerHistorySearch.disabled = Boolean(playerHistoryRequest);
  playerHistoryClear.hidden = !playerHistoryRequest && !playerHistoryMessage && !playerHistory;
  const message = playerHistoryMessage ? t(playerHistoryMessage, playerHistory ?? {}) : "";
  if (!playerHistory) {
    playerHistoryStatus.textContent = message;
    return;
  }
  const comparison = playerHistoryComparison();
  const hint = tierSelect.value === "all" ? t("playerHistory.selectTier")
    : comparison ? t(comparison.cohort.weight === 1 ? "playerHistory.tierCohort" : "playerHistory.previousCohort", { tier: comparison.label })
      : t("playerHistory.noCohort");
  playerHistoryStatus.textContent = `${message} · ${hint}`;
}

function playerHistoryComparison() {
  const cohort = playerComparisonSeason(currentSeason(), officialStatsSource);
  const tier = tierSelect.value;
  const bucket = tier !== "all" ? officialBucketForTier(tier, null) : null;
  const candidates = officialCandidateStatsByTier?.[bucket];
  if (!cohort || !candidates) return null;
  const label = bucket === "iron_gold" ? t("playerHistory.ironGold") : tierSelect.selectedOptions[0]?.textContent;
  return { cohort, label, candidates, compositions: officialCompositionStatsByTier?.[bucket] };
}

function updatePlayerHistory(message, profile = null) {
  if (playerHistory !== profile) playerHistoryRevision += 1;
  playerHistory = profile;
  playerHistoryMessage = message;
  renderPlayerHistoryStatus();
  if (activeView === "setup") renderRecommendations();
}

playerHistoryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const nickname = playerHistoryNickname.value.trim();
  if (!nickname || playerHistoryRequest) return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  playerHistoryRequest = controller;
  updatePlayerHistory("playerHistory.loading");
  let message = "playerHistory.unavailable";
  let profile = null;
  try {
    const response = await fetch(playerHistoryEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nickname, comparisonSeason: playerComparisonSeason(currentSeason(), officialStatsSource)?.id }),
      signal: controller.signal,
    });
    const body = await response.json();
    if (response.ok && Array.isArray(body.variants)) {
      const hasHistory = body.variants.length > 0;
      if (hasHistory) profile = { ...body, nickname };
      message = hasHistory ? "playerHistory.applied" : "playerHistory.empty";
    } else if (["notFound", "busy", "unconfigured", "invalid"].includes(body.error)) {
      message = `playerHistory.${body.error}`;
    }
  } catch {
    // Keep the draft usable while the profile service is unavailable.
  } finally {
    clearTimeout(timeout);
    if (playerHistoryRequest === controller) {
      playerHistoryRequest = null;
      updatePlayerHistory(message, profile);
    }
  }
});

async function enablePlayerHistoryIfAvailable() {
  try {
    const response = await fetch(playerHistoryEndpoint, { cache: "no-store", signal: AbortSignal.timeout(4500) });
    if (response.ok && (await response.json()).enabled === true) playerHistoryForm.hidden = false;
  } catch { /* Keep the draft screen usable without a history service. */ }
}

playerHistoryClear.addEventListener("click", () => {
  playerHistoryRequest?.abort();
  playerHistoryRequest = null;
  playerHistoryNickname.value = "";
  updatePlayerHistory(null);
  playerHistoryNickname.focus();
});

function playerEvidenceText(evidence) {
  if (!evidence) return "";
  const percent = (rate) => (100 * rate).toFixed(1) + "%";
  const lines = [t("playerHistory.games", { ranked: evidence.rankedGames, normal: evidence.normalGames })];
  for (const [key, result] of [["individual", evidence.individual], ["squad", evidence.squad]]) {
    if (!result) continue;
    lines.push(t(`playerHistory.${key}Compare`, {
      games: result.games, top3: percent(result.top3Rate), tierTop3: percent(result.referenceTop3),
      win: percent(result.winRate), tierWin: percent(result.referenceWin),
    }));
  }
  return lines.map((line) => `<p class="player-history-evidence">${line}</p>`).join("");
}

function renderRecommendations() {
  if (activeView === "union") return;
  if (activeView === "recommendations") {
    setupRecommendationRenderKey = "";
    renderHomeDashboard();
    return;
  }

  renderPlayerHistoryStatus();
  const season = currentSeason();
  const personalKey = playerHistory ? [playerHistoryRevision, season.seasonId, season.phase] : null;
  const recommendationKey = JSON.stringify({
    language: getLanguage(),
    selected: [...selectedIds].sort(),
    chosen: chosenPickId,
    tier: tierSelect.value,
    playable: [...playableVariantIds].sort(),
    cores: selectedCoresMap(),
    limit: recommendLimit,
    personal: personalKey,
    remoteFeedback: dataSignature(remoteFeedback),
    popularFeedback: dataSignature(popularFeedback),
    relationshipRows: dataSignature(currentRelationshipRows()),
    stats: [officialStatsVersion, recentMetaVersion(), rankedTeamVersion()],
    tournament: tournamentStatsVersion,
  });
  if (recommendationKey === setupRecommendationRenderKey && recommendations.childElementCount > 0) return;
  setupRecommendationRenderKey = recommendationKey;

  if (selectedIds.size === 0) {
    if (chosenPickId) {
      renderFullTeamRecommendations();
      return;
    }
    recommendations.innerHTML = `
      <div class="setup-recommendation-empty">
        <strong>${t("recommend.emptyTitle")}</strong>
        <span>${t("recommend.emptyBody")}</span>
      </div>
    `;
    return;
  }

  const playablePool = playableVariantIds.size > 0 ? [...playableVariantIds] : undefined;
  const comparison = playerHistory ? playerHistoryComparison() : null;
  const playerEvidence = playerHistory
    ? personalPickEvidence(playerHistory, comparison?.cohort, comparison?.candidates, comparison?.compositions, [...selectedIds])
    : null;
  const recommendationInputKey = JSON.stringify({
    language: getLanguage(),
    selected: [...selectedIds].sort(),
    tier: tierSelect.value,
    playable: playablePool ? [...playablePool].sort() : null,
    personal: personalKey,
    cores: selectedCoresMap(),
    remoteFeedback: dataSignature(remoteFeedback),
    popularFeedback: dataSignature(popularFeedback),
    relationshipRows: dataSignature(currentRelationshipRows()),
    stats: [officialStatsVersion, recentMetaVersion(), rankedTeamVersion()],
    tournament: tournamentStatsVersion,
  });
  const results = recommendationInputKey === recommendationCacheKey && recommendationCacheResults
    ? recommendationCacheResults
    : recommend([...selectedIds], tierSelect.value, remoteFeedback, playablePool, currentRelationshipRows(), selectedCoresMap(), { playerEvidence });
  if (recommendationInputKey !== recommendationCacheKey) {
    recommendationCacheKey = recommendationInputKey;
    recommendationCacheResults = results;
  }
  if (results.length === 0) {
    recommendations.innerHTML = `<p class="empty-state">${t("recommend.noPlayable")}</p>`;
    return;
  }
  // recommend() returns one entry per (variant, core), so the raw list spends
  // several ranks on the same build: a 12-row list was showing Priya three times
  // and Leon five, six distinct characters in twelve slots. Collapse to one row per
  // build and keep the other cores as alternatives inside it, so twelve rows mean
  // twelve things to actually choose between.
  const byVariant = new Map();
  for (const row of results) {
    const key = row.character.variantId;
    const group = byVariant.get(key);
    if (group) group.alts.push(row);
    else byVariant.set(key, { best: row, alts: [] });
  }
  const unique = [...byVariant.values()];
  // Keep the exact weapon/core pair that earned each rank on its card.
  for (const group of unique) group.display = group.best;
  const visible = unique.slice(0, recommendLimit);
  const hasMore = unique.length > recommendLimit;
  // One compact row per rank, details behind a click. The measurement only supports
  // "these twelve are worth considering" - it does not support the ordering inside
  // them - so the list is built to make twelve readable at once rather than to make
  // one look authoritative.
  const cards = visible
    .map((group, index) => {
      // The row is ordered by group.best but rendered from the core it actually
      // shows. Those used to be interchangeable; now that a core's measured
      // placement moves the score they are not, and reading reasons, axes and the
      // quality badge off `best` would caption one trait's icon with another
      // trait's reasoning.
      const shown = group.display ?? group.best;
      const result = shown;
      const reasonList = result.reasons.map((reason) => `<li>${reason}</li>`).join("");
      const compactLabels = compactReasonLabels(result.reasons)
        .map(renderReasonTag)
        .join("");
      const compactText = compactReasonText(result.reasons);
      const arch = result.archetype;
      const archLabel = archetypeDisplayLabel(arch);
      const archetypeChip = archLabel
        ? `<div class="recommendation-archetype" data-skeleton="${arch.skeleton}" data-top3="${arch.profile?.top3 ?? ""}" data-win="${arch.profile?.win ?? ""}" data-bottom="${arch.profile?.bottom ?? ""}" data-slope="${arch.tierSlope ?? ""}">${archLabel}</div>`
        : "";
      const core = shown.recommendedCore;
      // Best-placing core that also fits this team, shrunk for sample size.
      const coreIcon = core?.name && traitImage(core.name)
        ? `<img class="rec-row-core" src="${traitImage(core.name)}" alt="" title="${core.name} · ${t("recommend.top3Rate")} ${Number.isFinite(core.top3Rate) ? (core.top3Rate * 100).toFixed(1) + "%" : "-"}" loading="lazy">`
        : "";
      const name = t(`char.${result.character.id}`);
      const candidateRates = officialRatesForVariant(result.character.variantId);
      const experience = playerEvidence?.get(result.character.variantId);
      const experienceLabel = playerEvidenceText(experience);
      const personalDirection = experience?.bonus > 0.025 ? t("playerHistory.raised")
        : experience?.bonus < -0.025 ? t("playerHistory.lowered") : "";
      return `
        <li class="rec-item">
          <button class="rec-head" type="button" data-rec-toggle aria-expanded="false">
            <span class="rec-num">${index + 1}</span>
            <span class="rec-face">
              <img src="${result.character.image}" alt="" loading="lazy" onerror="this.hidden = true; this.nextElementSibling.hidden = false;">
              <span hidden>${name.slice(0, 1)}</span>
            </span>
            <span class="rec-id">
              <b>${name}</b>
              <small>${t(`weapon.${result.character.weapon}`)}${personalDirection ? ` · ${personalDirection}` : ""}</small>
            </span>
            ${playstyleChip(candidateRates.top3Rate, candidateRates.winRate) || '<span class="rec-style-slot"></span>'}
            ${synergyFaces(result.character) || '<span class="rec-syn-row"></span>'}
            ${coreIcon || '<span class="rec-core-slot"></span>'}
            ${qualityBadge(result.score, { compact: true })}
            <span class="rec-caret" aria-hidden="true"></span>
          </button>
          <div class="rec-body" hidden>
            <p class="rec-body-role">${characterSubtitle(result.character)}</p>
            ${traitChip(result.character.variantId, tierSelect.value, core)}
            ${archetypeChip}
            ${draftFitBadge(result.draftFit)}
            ${scoreAxisChips(result.scoreAxes,result.draftFit)}
            ${shown.rankedEvidence ? rankedEvidenceNote(shown.rankedEvidence) : ''}
            ${experienceLabel}
            ${renderRecentEvidence(result.character.variantId, tierSelect.value, core?.core, t)}
            <p class="recommendation-summary">${compactText}</p>
            <div class="recommendation-tags">${compactLabels}</div>
            ${renderTeamConcepts([...selectedIds].map(characterById).filter(Boolean).concat(result.character), {
              ...selectedCoresMap(), [result.character.variantId]: core?.core,
            })}
            <ul class="rec-reasons">${reasonList}</ul>
            ${renderLazyMatchupGuidance([...selectedIds].map(characterById).filter(Boolean).concat(result.character), {
              ...selectedCoresMap(), [result.character.variantId]: core?.core,
            })}
            ${altCoreChips(group, tierSelect.value)}
            <details class="combat-reference" data-character-skill="${result.character.variantId}" data-skill-core-code="${core?.core ?? ''}">
              <summary>${t('skill.title')}</summary><div></div>
            </details>
            <div class="feedback-row">
              <button class="feedback-button" type="button" data-choose-pick="${shown.character.variantId}" data-choose-core="${core?.core ?? ""}">${t("recommend.choosePick")}</button>
            </div>
          </div>
        </li>
      `;
    })
    .join("");
  const list = `<ol class="rec-list">${cards}</ol>`;
  const showMoreBtn = hasMore
    ? `<button class="show-more-button" type="button" data-show-more-recommendations>${t("recommend.showMore", { remaining: unique.length - recommendLimit })}</button>`
    : "";
  recommendations.innerHTML = feedbackCTABanner() + seasonRecommendationNotice() + recommendationStageNotice() + list + showMoreBtn;
}

function renderMatchFeedback() {
  const feedbackRenderKey = JSON.stringify({
    language: getLanguage(),
    chosen: chosenPickId,
    selected: [...selectedIds].sort(),
    slotAssignments,
    slotCores,
    tier: tierSelect.value,
    stats: [officialStatsVersion, recentMetaVersion(), rankedTeamVersion()],
    tournament: tournamentStatsVersion,
    submitted: submittedFeedbackKeys.size,
    feedbackBuckets: Object.keys(remoteFeedback ?? {}).length,
    popularCount: popularFeedback.length,
  });
  if (feedbackRenderKey === matchFeedbackRenderKey && matchFeedback.childElementCount > 0) return;
  matchFeedbackRenderKey = feedbackRenderKey;

  const chosen = characterVariants.find((character) => character.variantId === chosenPickId);
  if (!chosen) {
    matchFeedback.dataset.needsRating = "false";
    matchFeedback.innerHTML = `<p class="empty-state">${t("feedback.emptyHint")}</p>`;
    return;
  }

  const feedbackTeamIds = slotAssignments.slice(1).filter(Boolean);
  const chosenFeedbackId = feedbackCandidateIdForMatchFeedback();
  const chosenCore = coreInfoForMatchFeedback();
  const canRateMatch = canSubmitMatchFeedback(feedbackTeamIds, chosenFeedbackId);
  const evaluation = evaluateCandidate([...selectedIds], chosen.variantId, tierSelect.value, remoteFeedback, currentRelationshipRows(), matchFeedbackCoresMap());
  const reasonList = evaluation?.reasons.map((reason) => `<li>${reason}</li>`).join("") ?? "";
  const compactLabels = compactReasonLabels(evaluation?.reasons ?? [])
    .map(renderReasonTag)
    .join("");
  const compactText = compactReasonText(evaluation?.reasons ?? []);
  const score = canRateMatch && evaluation ? qualityBadge(evaluation.score, { compact: true }) : "";
  const currentFeedbackKey = canRateMatch ? feedbackWindowKey(feedbackTeamIds, chosenFeedbackId, tierSelect.value) : "";
  const hasSubmittedFeedback =
    canRateMatch &&
    (submittedFeedbackKeys.has(currentFeedbackKey) ||
      hasRecentFeedback(feedbackTeamIds, chosenFeedbackId, tierSelect.value));
  const doneText = t("feedback.done");
  const feedbackControls = !canRateMatch
    ? `
      <div class="chosen-feedback-done" aria-live="polite">
        <strong>${t("feedback.needFullTeam")}</strong>
      </div>
      <button class="icon-button clear-pick-button" type="button" data-clear-pick aria-label="${t('slot.clearAriaLabel')}" title="${t('slot.clearAriaLabel')}">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m18 6-12 12"></path>
          <path d="m6 6 12 12"></path>
        </svg>
      </button>
    `
    : hasSubmittedFeedback
    ? `
      <div class="chosen-feedback-done" aria-live="polite">
        <strong>${doneText}</strong>
      </div>
      <button class="icon-button clear-pick-button" type="button" data-clear-pick aria-label="${t('slot.clearAriaLabel')}" title="${t('slot.clearAriaLabel')}">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m18 6-12 12"></path>
          <path d="m6 6 12 12"></path>
        </svg>
      </button>
    `
    : `
      <div class="chosen-actions" aria-label="${t('feedback.ariaLabel')}">
        <button class="icon-button feedback-like" type="button" data-match-feedback="1" aria-label="${t('feedback.likeLabel')}" title="${t('feedback.likeLabel')}">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3v11Z"></path>
            <path d="M7 11 11 2a3 3 0 0 1 3 3v4h5a3 3 0 0 1 3 3l-2 7a3 3 0 0 1-3 3H7V11Z"></path>
          </svg>
        </button>
        <button class="icon-button feedback-dislike" type="button" data-match-feedback="-1" aria-label="${t('feedback.dislikeLabel')}" title="${t('feedback.dislikeLabel')}">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3V2Z"></path>
            <path d="M17 13 13 22a3 3 0 0 1-3-3v-4H5a3 3 0 0 1-3-3l2-7a3 3 0 0 1 3-3h10v11Z"></path>
          </svg>
        </button>
        <button class="icon-button clear-pick-button" type="button" data-clear-pick aria-label="${t('slot.clearAriaLabel')}" title="${t('slot.clearAriaLabel')}">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m18 6-12 12"></path>
            <path d="m6 6 12 12"></path>
          </svg>
        </button>
      </div>
    `;

  // 4번: 팀 완성 + 미평가 시 하이라이트 (탭 전환/앱 재진입 포함)
  const needsRating = canRateMatch && !hasSubmittedFeedback;
  matchFeedback.dataset.needsRating = String(needsRating);

  // 5초 후 버튼 무한 바운스 시작
  clearTimeout(_feedbackAttentionTimer);
  matchFeedback.classList.remove("feedback-attention");
  if (needsRating) {
    _feedbackAttentionTimer = setTimeout(() => {
      matchFeedback.classList.add("feedback-attention");
    }, 5000);
  }
  const coreSelector = coreButtonsForSlot(0, chosen, tierSelect.value, "chosen-core-row", chosenCore?.core);

  matchFeedback.innerHTML = `
    <div class="chosen-pick">
      <img src="${chosen.image}" alt="">
      <div>
        <strong>${t(`char.${chosen.id}`)}</strong>
        <small>${[t(`weapon.${chosen.weapon}`), chosen.weaponStyle, chosenCore?.name, feedbackLabel(feedbackTeamIds, chosenFeedbackId)].filter(Boolean).join(" · ")}</small>
      </div>
      ${score}
      ${feedbackControls}
    </div>
    ${coreSelector ? `
      <div class="chosen-core-select">
        <span>${t("feedback.traitSelect")}</span>
        ${coreSelector}
      </div>
    ` : ""}
    <div class="combo-evaluation">
      <div>
        <strong>${t("feedback.diagnosis")}</strong>
        <p>${compactText}</p>
      </div>
      <div class="recommendation-tags">${compactLabels}</div>
      ${renderTeamConcepts([...selectedIds].map(characterById).filter(Boolean).concat(chosen), matchFeedbackCoresMap())}
      <details class="recommendation-details">
        <summary>${t("recommend.details")}</summary>
        <ul>${reasonList}</ul>
      </details>
      ${renderLazyMatchupGuidance([...selectedIds].map(characterById).filter(Boolean).concat(chosen), matchFeedbackCoresMap())}
    </div>
  `;
}

function feedbackLabel(teamIds, candidateId) {
  const entry = getFeedbackEntry(teamIds, candidateId, tierSelect.value);
  const total = entry.likes + entry.dislikes;
  if (total === 0) return t("feedback.none");
  return t("feedback.score", { likes: entry.likes, dislikes: entry.dislikes });
}

function remoteFeedbackKey() {
  return [tierSelect.value, [...selectedIds].sort().join("|")].join("::");
}

function isKnownFeedbackId(id) {
  const normalized = baseFeedbackVariantId(id);
  if (!normalized || ["empty", "null", "undefined", "none"].includes(normalized.toLowerCase())) return false;
  return characterVariants.some((character) => character.variantId === normalized || character.id === normalized);
}

function canSubmitMatchFeedback(teamIds, candidateId) {
  return teamIds.length === 2 && teamIds.every(isKnownFeedbackId) && isKnownFeedbackId(candidateId);
}

function refreshRemoteFeedbackIfNeeded() {
  if (selectedIds.size === 0) {
    remoteFeedback = {};
    lastRemoteFeedbackKey = "";
    return;
  }

  const nextKey = remoteFeedbackKey();
  if (nextKey === lastRemoteFeedbackKey) return;
  lastRemoteFeedbackKey = nextKey;
  refreshRemoteFeedback();
}

async function refreshRemoteFeedback() {
  if (isRefreshingRemote) return;
  isRefreshingRemote = true;
  try {
    syncStatus.textContent = t("sync.checking");
    syncStatus.dataset.state = "loading";
    remoteFeedback = await loadRemoteFeedback([...selectedIds], tierSelect.value);
    const remaining = await flushPendingRemoteFeedback();
    syncStatus.textContent = remaining > 0 ? t("sync.connectedPending", { count: remaining }) : t("sync.connected");
    syncStatus.dataset.state = "ok";
  } catch {
    remoteFeedback = {};
    const pendingCount = loadPendingRemoteFeedback().length;
    syncStatus.textContent = pendingCount > 0 ? t("sync.failedPending", { count: pendingCount }) : t("sync.failed");
    syncStatus.dataset.state = "error";
  } finally {
    isRefreshingRemote = false;
  }
  setupRecommendationRenderKey = "";
  matchFeedbackRenderKey = "";
  if (activeView !== "recommendations") {
    renderRecommendations();
  }
}

async function flushPendingRemoteFeedback() {
  if (isFlushingPendingFeedback) return loadPendingRemoteFeedback().length;
  const pending = loadPendingRemoteFeedback();
  if (pending.length === 0) return 0;

  isFlushingPendingFeedback = true;
  try {
    for (const item of pending) {
      try {
        await recordRemoteFeedback(item.selectedIds, item.candidateId, item.value, item.tier);
        removePendingRemoteFeedback(item.id);
      } catch (error) {
        updatePendingRemoteFeedback(item.id, {
          attempts: (item.attempts ?? 0) + 1,
          lastError: error.message ?? "server failed",
        });
      }
    }
  } finally {
    isFlushingPendingFeedback = false;
  }
  return loadPendingRemoteFeedback().length;
}
async function refreshPopularFeedback() {
  if (isRefreshingPopular || popularFeedbackLoaded) return;
  isRefreshingPopular = true;
  try {
    popularFeedback = await loadPopularFeedback();
  } catch {
    popularFeedback = [];
  } finally {
    isRefreshingPopular = false;
    popularFeedbackLoaded = true;
  }
  setupRecommendationRenderKey = "";
  matchFeedbackRenderKey = "";
  if (selectedIds.size === 0) renderRecommendations();
}

function renderViewChrome() {
  appMain.dataset.view = activeView;
  selectRecommendationSurface(activeView);
  recommendTitle.textContent = activeView === "recommendations" ? t("nav.recommendations") : t("section.recommendation.title");
  sideTabs.forEach((button) => {
    button.classList.toggle("active", button.dataset.view === activeView);
  });
  if (activeView === "union") {
    topbarEyebrow.textContent = t("section.union.kicker");
    topbarTitle.textContent = t("topbar.title.union");
    selectedCount.textContent = unionParticipatingPlayers.size;
    selectedCount.nextElementSibling.textContent = t("topbar.unionSuffix");
  } else {
    topbarEyebrow.textContent = activeView === "recommendations" ? "Meta Dashboard" : "Squad Draft Assistant";
    topbarTitle.textContent = activeView === "recommendations"
      ? t(currentSeason().phase === 'preseason' ? 'season.dashboardTitle' : 'topbar.title.recommendations')
      : t("topbar.title.setup");
    selectedCount.textContent = selectedIds.size;
    selectedCount.nextElementSibling.textContent = t("topbar.selectedSuffix");
  }
}

function render() {
  navigationRenderer.cancel();
  selectionRenderer.cancel();
  if (translatedLanguage !== getLanguage()) {
    applyTranslations();
    translatedLanguage = getLanguage();
  }
  renderViewChrome();
  if (activeView === "union") {
    renderUnion();
    ensureUnionPresetPanel();
    updateUnionCalculateButton();
    selectedCount.textContent = unionParticipatingPlayers.size;
  } else if (activeView === "recommendations") {
    renderRecommendations();
  } else {
    renderRoleFilters();
    renderCharacters();
    renderPlayableTools();
    renderSelectedTeam();
    renderMatchFeedback();
    renderRecommendations();
    renderManualSlots();
  }
  refreshRemoteFeedbackIfNeeded();
  refreshPopularFeedback();
  scheduleWalkthroughRefresh();
}

function renderAfterSelection() {
  // Paint the selected character and slots before scoring or building details.
  renderViewChrome();
  renderCharacters();
  renderSelectedTeam();
  renderManualSlots();
  renderDetectedTeam();
  selectionRenderer.schedule(() => {
    if (activeView !== 'setup') return;
    renderMatchFeedback();
    renderRecommendations();
    scheduleWalkthroughRefresh();
    refreshRemoteFeedbackIfNeeded();
    refreshPopularFeedback();
  });
}

function renderManualSlots() {
  manualSlots.querySelectorAll("[data-manual-slot]").forEach((button) => {
    const slotIndex = Number(button.dataset.manualSlot);
    const variant = characterVariants.find((character) => character.variantId === slotAssignments[slotIndex]);
    button.classList.toggle("active", activeSlot === slotIndex);
    button.classList.toggle("filled", Boolean(variant));
    const slotLabel = slotIndex === 0 ? t("slot.self") : t(`slot.teammate${slotIndex}`);
    button.textContent = variant ? `${slotLabel} · ${t(`char.${variant.id}`)}` : slotLabel;
  });
}

characterGrid.addEventListener("click", (event) => {
  const card = event.target.closest("[data-id]");
  if (!card) return;
  const id = card.dataset.id;

  if (playableEditMode) {
    togglePlayableCharacter(id);
    return;
  }

  if (activeSlot !== null) {
    markRecentlyAssigned(id);
    assignSlot(activeSlot, id);
    activeSlot = null;
    renderAfterSelection();
    return;
  }

  markRecentlyAssigned(id);
  assignNextPick(id);
  renderAfterSelection();
});

roleFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-role]");
  if (!button) return;
  activeRole = button.dataset.role;
  characterGrid.scrollTop = 0;
  render();
});

// ── Post-clear feedback toast ──────────────────────────────────
let _feedbackToastEl = null;
let _feedbackToastTimer = null;
let _feedbackAttentionTimer = null;

function dismissFeedbackToast(animate = true) {
  clearTimeout(_feedbackToastTimer);
  if (!_feedbackToastEl) return;
  if (animate) {
    _feedbackToastEl.classList.add("feedback-toast-out");
    setTimeout(() => { _feedbackToastEl?.remove(); _feedbackToastEl = null; }, 300);
  } else {
    _feedbackToastEl.remove();
    _feedbackToastEl = null;
  }
}

function showPostClearFeedbackToast({ teamIds, candidateId, tier, feedbackKey, character }) {
  dismissFeedbackToast(false);

  const el = document.createElement("div");
  el.className = "feedback-toast";
  el.setAttribute("role", "status");
  el.innerHTML = `
    <img src="${character.image}" alt="" class="feedback-toast-avatar" onerror="this.hidden=true">
    <span class="feedback-toast-text">${t("feedback.ctaBanner")}</span>
    <div class="feedback-toast-actions">
      <button class="icon-button feedback-like" type="button" data-toast-fb="1" aria-label="${t("feedback.likeLabel")}" title="${t("feedback.likeLabel")}">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3v11Z"></path>
          <path d="M7 11 11 2a3 3 0 0 1 3 3v4h5a3 3 0 0 1 3 3l-2 7a3 3 0 0 1-3 3H7V11Z"></path>
        </svg>
      </button>
      <button class="icon-button feedback-dislike" type="button" data-toast-fb="-1" aria-label="${t("feedback.dislikeLabel")}" title="${t("feedback.dislikeLabel")}">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3V2Z"></path>
          <path d="M17 13 13 22a3 3 0 0 1-3-3v-4H5a3 3 0 0 1-3-3l2-7a3 3 0 0 1 3-3h10v11Z"></path>
        </svg>
      </button>
      <button class="icon-button feedback-toast-close" type="button" data-toast-dismiss aria-label="${t("button.cancel")}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m18 6-12 12"></path><path d="m6 6 12 12"></path></svg>
      </button>
    </div>
  `;

  el.addEventListener("click", (event) => {
    if (event.target.closest("[data-toast-dismiss]")) {
      dismissFeedbackToast();
      return;
    }
    const fbBtn = event.target.closest("[data-toast-fb]");
    if (!fbBtn) return;
    const value = Number(fbBtn.dataset.toastFb);
    const pendingItem = queueRemoteFeedback(teamIds, candidateId, value, tier, "new-feedback");
    if (pendingItem) {
      submittedFeedbackKeys.add(feedbackKey);
      recordFeedback(teamIds, candidateId, value, tier);
      markRecentFeedback(teamIds, candidateId, tier);
      syncStatus.textContent = t("sync.saving");
      syncStatus.dataset.state = "loading";
      recordRemoteFeedback(teamIds, candidateId, value, tier)
        .then(() => {
          removePendingRemoteFeedback(pendingItem.id);
          popularFeedbackLoaded = false;
          return refreshPopularFeedback();
        })
        .catch((error) => {
          updatePendingRemoteFeedback(pendingItem.id, {
            attempts: (pendingItem.attempts ?? 0) + 1,
            lastError: error.message ?? "server failed",
          });
          syncStatus.textContent = t("sync.saveFailed");
          syncStatus.dataset.state = "error";
        });
    }
    dismissFeedbackToast();
  });

  // 마우스 올리면 타이머 일시정지, 내리면 재시작
  el.addEventListener("mouseenter", () => clearTimeout(_feedbackToastTimer));
  el.addEventListener("mouseleave", () => {
    _feedbackToastTimer = setTimeout(() => dismissFeedbackToast(), 4000);
  });

  document.body.appendChild(el);
  _feedbackToastEl = el;
  _feedbackToastTimer = setTimeout(() => dismissFeedbackToast(), 8000);
}

clearButton.addEventListener("click", () => {
  // Save context before clearing
  const feedbackTeamIds = slotAssignments.slice(1).filter(Boolean);
  const pendingVariantId = chosenPickId;
  const pendingCandidateId = feedbackCandidateIdForMatchFeedback();
  const pendingTier = tierSelect.value;
  const hasPending = pendingCandidateId && canSubmitMatchFeedback(feedbackTeamIds, pendingCandidateId);
  const feedbackKey = hasPending ? feedbackWindowKey(feedbackTeamIds, pendingCandidateId, pendingTier) : null;
  const alreadyDone = feedbackKey && (
    submittedFeedbackKeys.has(feedbackKey) ||
    hasRecentFeedback(feedbackTeamIds, pendingCandidateId, pendingTier)
  );

  selectedIds.clear();
  slotAssignments.fill(null);
  slotCores.fill(null);
  activeSlot = null;
  chosenPickId = null;
  renderDetectedTeam();
  render();

  if (hasPending && !alreadyDone) {
    const character = characterVariants.find((c) => c.variantId === pendingVariantId);
    if (character) {
      showPostClearFeedbackToast({ teamIds: feedbackTeamIds, candidateId: pendingCandidateId, tier: pendingTier, feedbackKey, character });
    }
  }
});

sideTabs.forEach((button) => {
  button.addEventListener("click", () => {
    if (activeView === button.dataset.view) return;
    activeView = button.dataset.view;
    renderViewChrome();
    navigationRenderer.schedule(render);
  });
});

settingsOpenButton.addEventListener("click", openSettingsModal);
updateCheckButton.addEventListener("click", () => triggerErUpdate({ manual: true }));
document.querySelectorAll("[data-open-tutorial]").forEach((button) => {
  button.addEventListener("click", openWalkthrough);
});
walkthroughPrev?.addEventListener("click", previousWalkthroughStep);
walkthroughSkip?.addEventListener("click", skipWalkthroughStep);
walkthroughNext?.addEventListener("click", nextWalkthroughStep);
window.addEventListener("resize", () => {
  if (walkthroughActive && walkthroughTarget) {
    positionWalkthroughCard(walkthroughTarget, walkthroughAvoidTarget ?? walkthroughTarget, walkthroughSteps[walkthroughIndex]?.placement);
  }
});

tierGuideModal?.addEventListener("click", (event) => {
  if (event.target.closest("[data-tier-guide-close]")) closeTierGuideModal();
});

tierGuideApply?.addEventListener("click", applyTierGuideSelection);

settingsModal.addEventListener("click", (event) => {
  if (event.target.closest("[data-settings-close]")) closeSettingsModal();
});

settingsModal.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-language-option]");
  if (!btn) return;
  setLanguage(btn.dataset.languageOption);
  applyTranslations();
  setTheme(document.documentElement.dataset.theme);
  updateSettingsLanguageCards();
  render();
});

settingsThemeToggle.addEventListener("click", () => {
  const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
  setTheme(current === "dark" ? "light" : "dark");
});

settingsContactButton.addEventListener("click", () => {
  closeSettingsModal();
  openContactModal();
});

const SUPPORT_KOFI_URL = "https://ko-fi.com/U1P821E45U";

function openSupportAsset(path) {
  window.open(path, "_blank", "noopener,noreferrer");
}

document.querySelector("#support-button")?.addEventListener("click", openSupportModal);
document.querySelector("#support-naver")?.addEventListener("click", () => openSupportAsset("assets/support-qr-naver.png"));
document.querySelector("#support-toss")?.addEventListener("click", () => openSupportAsset("assets/support-qr-toss.png"));
document.querySelector("#support-kofi")?.addEventListener("click", () => {
  window.open(SUPPORT_KOFI_URL, "_blank", "noopener,noreferrer");
  closeSupportModal();
});
supportModal?.addEventListener("click", (event) => {
  if (event.target.closest("[data-support-close]")) closeSupportModal();
});

// Settings tier select (mobile) mirrors the topbar tier select
document.querySelector("#settings-tier-select")?.addEventListener("change", (event) => {
  tierSelect.value = event.target.value;
  tierSelect.dispatchEvent(new Event("change"));
});

// Mobile "More" menu (collapses footer actions on small screens)
const mobileMoreButton = document.querySelector("#mobile-more-button");
const mobileMoreMenu = document.querySelector("#mobile-more-menu");
function closeMobileMore() {
  if (mobileMoreMenu) mobileMoreMenu.hidden = true;
  mobileMoreButton?.setAttribute("aria-expanded", "false");
}
mobileMoreButton?.addEventListener("click", (event) => {
  event.stopPropagation();
  if (!mobileMoreMenu) return;
  const willOpen = mobileMoreMenu.hidden;
  mobileMoreMenu.hidden = !willOpen;
  mobileMoreButton.setAttribute("aria-expanded", String(willOpen));
});
document.querySelector("#more-settings")?.addEventListener("click", () => { closeMobileMore(); openSettingsModal(); });
document.querySelector("#more-support")?.addEventListener("click", () => { closeMobileMore(); openSupportModal(); });
document.querySelector("#more-contact")?.addEventListener("click", () => { closeMobileMore(); openContactModal(); });
document.addEventListener("click", (event) => {
  if (mobileMoreMenu && !mobileMoreMenu.hidden &&
      !mobileMoreMenu.contains(event.target) && event.target !== mobileMoreButton) {
    closeMobileMore();
  }
});

contactModal.addEventListener("click", (event) => {
  if (event.target.closest("[data-contact-close]")) closeContactModal();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (walkthroughActive) closeWalkthrough();
    else if (tierGuideModal && !tierGuideModal.hidden) closeTierGuideModal();
    else if (supportModal && !supportModal.hidden) closeSupportModal();
    else if (!contactModal.hidden) closeContactModal();
    else if (!settingsModal.hidden) closeSettingsModal();
  }
});


contactForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const replyTo = contactReply.value.trim();
  const message = contactMessage.value.trim();
  if (!replyTo) {
    contactStatus.textContent = t("contact.validationEmail");
    contactReply.focus();
    return;
  }
  if (!message) {
    contactStatus.textContent = t("contact.validationMessage");
    contactMessage.focus();
    return;
  }

  contactStatus.textContent = t("contact.sending");
  submitContactMessage({
    replyTo,
    message,
    appVersion: "desktop",
  })
    .then(() => {
      contactStatus.textContent = t("contact.sent");
      contactForm.reset();
      setTimeout(closeContactModal, 900);
    })
    .catch((error) => {
      contactStatus.textContent = error.message ? t("contact.sendFailedReason", { reason: error.message }) : t("contact.sendFailed");
    });
});

searchInput.addEventListener("input", () => renderCharacters({ preserveScroll: false }));
playableModeButton.addEventListener("click", () => {
  playableEditMode = !playableEditMode;
  if (playableEditMode) completeWalkthroughAction("playable");
  renderPlayableTools();
  renderCharacters();
});
clearPlayableButton.addEventListener("click", () => {
  playableVariantIds.clear();
  savePlayableCharacters();
  renderPlayableTools();
  renderCharacters();
  scheduleRenderRecommendations();
});

savePresetButton.addEventListener("click", savePreset);
loadPresetButton.addEventListener("click", loadPreset);
deletePresetButton.addEventListener("click", deletePreset);
presetSelect.addEventListener("change", () => {
  loadPresetButton.disabled = presetSelect.value === "";
  deletePresetButton.disabled = presetSelect.value === "";
});
renderPresetSelect();
tierSelect.addEventListener("change", () => {
  if (activeView === "union") renderUnion();
  scheduleRenderRecommendations();
  refreshRemoteFeedbackIfNeeded();
});

recommendations.addEventListener("click", (event) => {
  if (shouldIgnoreSelectionClick(event)) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }

  const trendTab = event.target.closest('[data-trend-size]');
  if (trendTab) {
    activeTrendSize = Number(trendTab.dataset.trendSize);
    renderHomeDashboard();
    recommendations.querySelector(`[data-trend-size="${activeTrendSize}"]`)?.focus({preventScroll:true});
    return;
  }

  const ctaButton = event.target.closest("[data-feedback-cta-goto]");
  if (ctaButton) {
    matchFeedback.scrollIntoView({ behavior: "smooth", block: "nearest" });
    matchFeedback.classList.add("feedback-highlight-pulse");
    setTimeout(() => matchFeedback.classList.remove("feedback-highlight-pulse"), 1400);
    return;
  }

  const rankRoleButton = event.target.closest("[data-rank-role]");
  if (rankRoleButton) {
    activeRankRole = rankRoleButton.dataset.rankRole;
    renderRecommendations();
    return;
  }

  const recToggle = event.target.closest("[data-rec-toggle]");
  if (recToggle) {
    const item = recToggle.closest(".rec-item");
    const body = item?.querySelector(".rec-body");
    if (body) {
      const open = body.hidden;
      body.hidden = !open;
      recToggle.setAttribute("aria-expanded", String(open));
      item.classList.toggle("rec-item-open", open);
      if (open) body.querySelectorAll('.lazy-matchup[open] .matchup-guidance').forEach(refreshMatchupSection);
    }
    return;
  }

  const showMoreButton = event.target.closest("[data-show-more-recommendations]");
  if (showMoreButton) {
    recommendLimit += 12;
    renderRecommendations();
    return;
  }

  const showMoreFullTeam = event.target.closest("[data-show-more-full-team]");
  if (showMoreFullTeam) {
    fullTeamLimit += 5;
    _renderFullTeamCards();
    return;
  }

  // 랭킹 탭에서는 추천 픽 선택 로직을 실행하지 않음 (빈 영역 클릭 시 스크롤 초기화 방지)
  if (activeView === "recommendations") return;

  const applyComboButton = event.target.closest("[data-apply-combo]");
  if (applyComboButton) {
    const [v1, v2] = applyComboButton.dataset.applyCombo.split("|");
    assignSlot(1, v1);
    assignSlot(2, v2);
    slotCores[1] = applyComboButton.dataset.comboCore1 || null;
    slotCores[2] = applyComboButton.dataset.comboCore2 || null;
    renderAfterSelection();
    return;
  }

  const button = event.target.closest("[data-choose-pick]");
  if (!button) return;

  assignSlot(0, button.dataset.choosePick);
  slotCores[0] = button.dataset.chooseCore || null;
  renderAfterSelection();
});
recommendations.addEventListener("toggle", (event) => {
  const card = event.target;
  if (!card.open) return;
  if (card.dataset.characterSkill || card.hasAttribute('data-trait-reference')) {
    const body = card.lastElementChild;
    if (body.childElementCount) return;
    body.innerHTML = card.dataset.characterSkill
      ? renderSkillAnalysis(characterById(card.dataset.characterSkill), card.dataset.skillCoreCode)
      : renderTraitReference();
    return;
  }
  if (card.dataset.dashboardInline === 'true') return;
  if (!card.dataset.dashboardCharacter && !card.dataset.dashboardTeam && !card.dataset.dashboardTrend) return;
  const body = card.querySelector('.dashboard-detail-body');
  if (!body) return;
  if (!body.childElementCount) {
    body.innerHTML = card.dataset.dashboardTrend
      ? renderTrendDetails(card.dataset.dashboardTrend.split('|'))
      : card.dataset.dashboardCharacter
      ? renderDashboardCharacterDetails(card.dataset.dashboardCharacter)
      : renderDashboardTeamDetails(card.dataset.dashboardTeam.split('|'));
  }
  openDashboardDetails(card, body);
}, true);
recommendations.addEventListener('change', event => {
  if (event.target.matches('[data-skill-compare]')) {
    const catalog = event.target.closest('.skill-catalog');
    const metric = event.target.value;
    catalog.querySelector('[data-skill-comparison]').innerHTML = metric ? renderSkillComparison(characterVariants, metric) : '';
    return;
  }
  if (!event.target.matches('[data-skill-variant], [data-skill-core]')) return;
  const catalog = event.target.closest('.skill-catalog');
  const variant = catalog.querySelector('[data-skill-variant]').value;
  const core = catalog.querySelector('[data-skill-core]').value;
  catalog.querySelector('[data-skill-catalog-result]').innerHTML = renderSkillAnalysis(characterById(variant), core);
});
dashboardDetailDialog.addEventListener("toggle", (event) => {
  const card = event.target;
  if (!card.open || card.dataset.dashboardInline !== 'true') return;
  const body = card.querySelector('.dashboard-detail-body');
  if (!body || body.childElementCount) return;
  const [variant,core] = (card.dataset.dashboardCore??'').split('#');
  body.innerHTML = renderDashboardTeamDetails(card.dataset.dashboardTeam.split('|'), { inline: true, coreOverrides:variant&&core?{[variant]:core}:{} });
}, true);
recommendations.addEventListener("pointerdown", trackDetailsSummaryPointer, true);
recommendations.addEventListener("click", handleDetailsSummaryClick, true);

matchFeedback.addEventListener("click", (event) => {
  if (shouldIgnoreSelectionClick(event)) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }

  const coreButton = event.target.closest(".chip-core-icon");
  if (coreButton) {
    event.preventDefault();
    event.stopPropagation();
    selectSlotCoreButton(coreButton);
    return;
  }

  const clearPickButton = event.target.closest("[data-clear-pick]");
  if (clearPickButton) {
    clearSlot(0);
    renderDetectedTeam();
    render();
    return;
  }

  const button = event.target.closest("[data-match-feedback]");
  if (!button || !chosenPickId) return;

  if (walkthroughActive) {
    event.preventDefault();
    event.stopPropagation();
    walkthroughCompletedActions.add("feedback");
    button.classList.add(Number(button.dataset.matchFeedback) > 0 ? "feedback-pop-like" : "feedback-pop-dislike");
    updateWalkthroughControls();
    window.setTimeout(() => {
      button.classList.remove("feedback-pop-like", "feedback-pop-dislike");
    }, 420);
    return;
  }

  const feedbackTeamIds = slotAssignments.slice(1).filter(Boolean);
  const chosenFeedbackId = feedbackCandidateIdForMatchFeedback();
  if (!canSubmitMatchFeedback(feedbackTeamIds, chosenFeedbackId)) return;

  const currentFeedbackKey = feedbackWindowKey(feedbackTeamIds, chosenFeedbackId, tierSelect.value);
  if (submittedFeedbackKeys.has(currentFeedbackKey)) return;

  const feedbackValue = Number(button.dataset.matchFeedback);
  const pendingItem = queueRemoteFeedback(feedbackTeamIds, chosenFeedbackId, feedbackValue, tierSelect.value, "new-feedback");
  if (!pendingItem) return;

  button.classList.add(Number(button.dataset.matchFeedback) > 0 ? "feedback-pop-like" : "feedback-pop-dislike");
  button.closest(".chosen-actions")?.querySelectorAll("[data-match-feedback]").forEach((item) => {
    item.disabled = true;
  });


  submittedFeedbackKeys.add(currentFeedbackKey);
  recordFeedback(feedbackTeamIds, chosenFeedbackId, feedbackValue, tierSelect.value);
  markRecentFeedback(feedbackTeamIds, chosenFeedbackId, tierSelect.value);
  syncStatus.textContent = t("sync.saving");
  syncStatus.dataset.state = "loading";
  recordRemoteFeedback(feedbackTeamIds, chosenFeedbackId, feedbackValue, tierSelect.value)
    .then(() => {
      removePendingRemoteFeedback(pendingItem.id);
      popularFeedbackLoaded = false;
      return Promise.all([refreshRemoteFeedback(), refreshPopularFeedback()]);
    })
    .then(() => {
      renderRecommendations();
    })
    .catch((error) => {
      updatePendingRemoteFeedback(pendingItem.id, {
        attempts: (pendingItem.attempts ?? 0) + 1,
        lastError: error.message ?? "server failed",
      });
      syncStatus.textContent = t("sync.saveFailed");
      syncStatus.dataset.state = "error";
    });
  window.setTimeout(() => {
    renderMatchFeedback();
    renderRecommendations();
  }, 420);
});
matchFeedback.addEventListener("pointerdown", trackDetailsSummaryPointer, true);
matchFeedback.addEventListener("click", handleDetailsSummaryClick, true);

manualSlots.addEventListener("click", (event) => {
  const button = event.target.closest("[data-manual-slot]");
  if (!button) return;
  const slotIndex = Number(button.dataset.manualSlot);
  const slotLabel = slotIndex === 0 ? t("slot.self") : t(`slot.teammate${slotIndex}`);

  if (activeSlot === slotIndex) {
    activeSlot = null;
    renderDetectedTeam([], t("slot.cancelEdit"));
    renderManualSlots();
    return;
  }

  activeSlot = slotIndex;
  renderDetectedTeam([], t("slot.editMode", { slot: slotLabel }));
  renderManualSlots();
});

unionPlayerGrid.addEventListener("click", (event) => {
  const check = event.target.closest("[data-union-participate]");
  if (check) {
    const player = Number(check.dataset.unionParticipate);
    if (check.checked) {
      if (unionParticipatingPlayers.size >= 3) {
        check.checked = false;
        unionResults.innerHTML = `
          <div class="setup-recommendation-empty">
            <strong>${t("union.maxPlayers")}</strong>
            <span>${t("union.maxPlayersDesc")}</span>
          </div>
        `;
        return;
      }
      unionParticipatingPlayers.add(player);
    } else {
      unionParticipatingPlayers.delete(player);
    }
    normalizeUnionPlayers();
    render();
    return;
  }

  const button = event.target.closest("[data-union-player]");
  if (!button) return;
  activeUnionPlayer = Number(button.dataset.unionPlayer);
  // Update active class on player cards without full rebuild
  unionPlayerGrid.querySelectorAll(".union-player-card").forEach((card, i) => {
    card.classList.toggle("active", i === activeUnionPlayer);
  });
  unionPlayerGrid.querySelectorAll("[data-union-player]").forEach((btn) => {
    const idx = Number(btn.dataset.unionPlayer);
    btn.closest(".union-player-card")?.classList.toggle("active", idx === activeUnionPlayer);
  });
  unionCharacterGrid.scrollTop = 0;
  renderUnionCharacters({ preserveScroll: false });
  // 저장 행 레이블만 업데이트 (패널 전체 재렌더 없음)
  const saveLabel = unionPresetPanel.querySelector(".union-preset-save-label");
  if (saveLabel) saveLabel.textContent = unionPlayerName(activeUnionPlayer);
});

unionCharacterGrid.addEventListener("click", (event) => {
  const card = event.target.closest("[data-union-pick]");
  if (!card) return;
  const roster = unionRosters[activeUnionPlayer];
  const variantId = card.dataset.unionPick;
  if (roster.has(variantId)) {
    roster.delete(variantId);
    card.setAttribute("aria-pressed", "false");
  } else {
    if (roster.size >= 15) {
      card.animate([{ transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "translateX(0)" }], { duration: 200 });
      return;
    }
    roster.add(variantId);
    card.setAttribute("aria-pressed", "true");
  }
  saveUnionRosters();
  normalizeUnionPlayers();
  renderUnionPlayers();
});

unionConfirmButton.addEventListener("click", () => {
  renderUnionResults();
});

unionResults.addEventListener("click", (event) => {
  if (event.target.closest("[data-show-more-union]")) {
    unionComboLimit += 5;
    renderUnionComboResults();
  }
});

unionRoleFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-union-role]");
  if (!button) return;
  activeUnionRole = button.dataset.unionRole;
  // Update aria-pressed without full rebuild
  unionRoleFilters.querySelectorAll("[data-union-role]").forEach((btn) => {
    btn.setAttribute("aria-pressed", btn === button ? "true" : "false");
  });
  unionCharacterGrid.scrollTop = 0;
  renderUnionCharacters({ preserveScroll: false });
});

unionSearchInput.addEventListener("input", () => {
  renderUnionCharacters({ preserveScroll: false });
});

// Custom dropdown: close all open dropdowns except the given one
function closeUnionPresetDropdowns(except = null) {
  unionPresetPanel.querySelectorAll(".union-preset-dropdown").forEach((dd) => {
    if (dd === except) return;
    const list = dd.querySelector(".updd-list");
    const trigger = dd.querySelector(".updd-trigger");
    if (list) list.classList.remove("is-open");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
    dd.classList.remove("updd-open");
  });
}

function closeUnionPresetDropdown(dropdown) {
  if (!dropdown) return;
  const list = dropdown.querySelector(".updd-list");
  const trigger = dropdown.querySelector(".updd-trigger");
  if (list) list.classList.remove("is-open");
  if (trigger) {
    trigger.setAttribute("aria-expanded", "false");
    trigger.blur();
  }
  dropdown.classList.remove("updd-open");
}

// Close dropdowns when clicking outside the panel
document.addEventListener("click", (event) => {
  if (!unionPresetPanel.contains(event.target)) {
    closeUnionPresetDropdowns();
  }
});

["pointerdown", "mousedown", "click"].forEach((eventName) => {
  unionPresetPanel.addEventListener(eventName, (event) => {
    const input = event.target.closest("#union-preset-name-input");
    if (!input) return;
    closeUnionPresetDropdowns();
    event.stopImmediatePropagation();
    if (eventName !== "click") {
      window.setTimeout(() => input.focus(), 0);
    }
  });
});

unionPresetPanel.addEventListener("click", (event) => {
  if (event.target.closest(".union-preset-save-btn")) {
  // 저장 버튼 — 공유 입력란 사용, 현재 활성 플레이어에 저장
    const nameInput = unionPresetPanel.querySelector("#union-preset-name-input");
    const rawName = nameInput ? nameInput.value.trim() : "";
    const name = rawName || getUnionAutoPresetName();
    const variants = [...unionRosters[activeUnionPlayer]];
    if (variants.length === 0) {
      const msgEl = unionPresetPanel.querySelector("#union-preset-saved-msg");
      if (msgEl) {
        msgEl.textContent = t("union.presetEmpty");
        clearTimeout(_unionPresetSaveTimer);
        _unionPresetSaveTimer = setTimeout(() => { msgEl.textContent = ""; }, 2000);
      }
      return;
    }
    const idx = unionPresets.findIndex((p) => p.name === name);
    if (idx >= 0) {
      unionPresets[idx].variants = variants;
    } else {
      unionPresets.push({ name, variants });
    }
    saveUnionPresetsToStorage();
    if (nameInput) nameInput.value = "";
    updateUnionPresetDropdowns();
    // 저장 완료 메시지
    const msgEl = unionPresetPanel.querySelector("#union-preset-saved-msg");
    if (msgEl) {
      msgEl.textContent = t("union.presetSaved", { name });
      clearTimeout(_unionPresetSaveTimer);
      _unionPresetSaveTimer = setTimeout(() => { msgEl.textContent = ""; }, 2000);
    }
    return;
  }

  // 커스텀 드롭다운 트리거 클릭 → 열기/닫기
  const triggerBtn = event.target.closest(".updd-trigger");
  if (triggerBtn) {
    const dropdown = triggerBtn.closest(".union-preset-dropdown");
    const list = dropdown.querySelector(".updd-list");
    const isOpen = list.classList.contains("is-open");
    closeUnionPresetDropdowns(dropdown);
    list.classList.toggle("is-open", !isOpen);
    dropdown.classList.toggle("updd-open", !isOpen);
    triggerBtn.setAttribute("aria-expanded", String(!isOpen));
    return;
  }

  // 커스텀 드롭다운 아이템 선택
  const item = event.target.closest(".updd-item");
  if (item) {
    const dropdown = item.closest(".union-preset-dropdown");
    const list = dropdown.querySelector(".updd-list");
    const valueEl = dropdown.querySelector(".updd-value");
    const row = dropdown.closest("[data-preset-player]");
    const loadBtn = row ? row.querySelector(".union-preset-load-btn") : null;
    const deleteBtn = row ? row.querySelector(".union-preset-delete-btn") : null;
    const idx = item.dataset.presetIndex;
    const playerIndex = Number(row?.dataset.presetPlayer ?? 0);
    const presets = unionPresets;
    dropdown.dataset.selectedIndex = idx;
    valueEl.textContent = presets[Number(idx)]?.name ?? t("preset.empty");
    list.querySelectorAll(".updd-item").forEach((btn) => {
      btn.classList.toggle("selected", btn.dataset.presetIndex === idx);
    });
    closeUnionPresetDropdown(dropdown);
    if (loadBtn) loadBtn.disabled = false;
    if (deleteBtn) deleteBtn.disabled = false;
    return;
  }

  // 불러오기 버튼 — 해당 플레이어에만 적용, 패널 전체 재렌더 없음
  const row = event.target.closest("[data-preset-player]");
  if (!row) return;
  if (event.target.closest(".union-preset-delete-btn")) {
    const dropdown = row.querySelector(".union-preset-dropdown");
    const selectedIndex = dropdown?.dataset.selectedIndex;
    if (selectedIndex === "" || selectedIndex === undefined) return;
    const index = Number(selectedIndex);
    const preset = unionPresets[index];
    if (!preset) return;
    unionPresets.splice(index, 1);
    saveUnionPresetsToStorage();
    updateUnionPresetDropdowns();
    closeUnionPresetDropdowns();
    const msgEl = unionPresetPanel.querySelector("#union-preset-saved-msg");
    if (msgEl) {
      msgEl.textContent = t("union.presetDeleted", { name: preset.name });
      clearTimeout(_unionPresetSaveTimer);
      _unionPresetSaveTimer = setTimeout(() => { msgEl.textContent = ""; }, 2000);
    }
    return;
  }

  if (event.target.closest(".union-preset-load-btn")) {
    const playerIndex = Number(row.dataset.presetPlayer);
    const dropdown = row.querySelector(".union-preset-dropdown");
    const selectedIndex = dropdown?.dataset.selectedIndex;
    if (selectedIndex === "" || selectedIndex === undefined) return;
    const index = Number(selectedIndex);
    const preset = unionPresets[index];
    if (!preset) return;
    if (preset.variants.length > 15) {
      const msgEl = unionPresetPanel.querySelector("#union-preset-saved-msg");
      if (msgEl) {
        clearTimeout(_unionPresetSaveTimer);
        msgEl.textContent = t("union.presetTooLarge");
      }
      return;
    }
    unionRosters[playerIndex].clear();
    preset.variants.forEach((id) => unionRosters[playerIndex].add(id));
    saveUnionRosters();
    // 활성 플레이어가 방금 로드한 플레이어일 때만 캐릭터 그리드 갱신
    if (playerIndex === activeUnionPlayer) {
      renderUnionCharacters();
    }
    renderUnionPlayers();
    closeUnionPresetDropdown(dropdown);
  }
});

unionRoleFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-union-role]");
  if (!button) return;
  activeUnionRole = button.dataset.unionRole;
  unionCharacterGrid.scrollTop = 0;
  renderUnion();
});

unionSearchInput.addEventListener("input", () => renderUnionCharacters({ preserveScroll: false }));

unionClearButton.addEventListener("click", () => {
  unionRosters.forEach((roster) => roster.clear());
  unionParticipatingPlayers.clear();
  unionParticipatingPlayers.add(0);
  unionParticipatingPlayers.add(1);
  unionParticipatingPlayers.add(2);
  activeUnionPlayer = 0;
  saveUnionRosters();
  normalizeUnionPlayers();
  renderUnion();
});

const recoveredFeedbackCount = recoverLocalFeedbackToPendingQueue();
if (recoveredFeedbackCount > 0) {
  syncStatus.textContent = t("sync.localPending", { count: recoveredFeedbackCount });
  syncStatus.dataset.state = "loading";
}

// Small trend summaries refresh independently from the large scoring tables.
let renderedRecentMetaVersion = recentMetaVersion();
async function refreshRecentMeta() {
  try {
    try {
      const phase = await fetch('https://raw.githubusercontent.com/latte4today/ER-Team-Picker-app/main/src/seasonState.json', {cache:'no-store',signal:AbortSignal.timeout(10000)});
      if (phase.ok && setSeasonState(await phase.json())) {
        updateOfficialStats({});
        matchupReferenceCache.clear();
        matchupPages.clear();
      }
    } catch { /* Preserve the last validated season when offline. */ }
    const response = await fetch('https://raw.githubusercontent.com/latte4today/ER-Team-Picker-app/main/src/recentMetaSnapshot.json', {cache:'no-store',signal:AbortSignal.timeout(15000)});
    if (response.ok) updateRecentMeta(await response.json());
  } catch { /* Validated bundled aggregates remain available offline. */ }
  finally {
    if (renderedRecentMetaVersion === recentMetaVersion()) return;
    renderedRecentMetaVersion = recentMetaVersion();
    // Include the evidence version in every existing cache context.
    clearRecommendationCache();
    render();
    if (activeSlot === null) renderDetectedTeam();
  }
}
refreshRecentMeta();
window.setInterval(refreshRecentMeta, 4 * 60 * 60 * 1000);

async function refreshMetaTrends() {
  try {
    const response = await fetch('https://raw.githubusercontent.com/latte4today/ER-Team-Picker-app/main/src/metaTrends.json', {cache:'no-store',signal:AbortSignal.timeout(15000)});
    if (!response.ok) return;
    const data = await response.json();
    if (data.schemaVersion!==5 || !data.byTier || !Number.isFinite(Date.parse(data.end))) return;
    if (Date.parse(data.generatedAt)<=Date.parse(metaTrends.generatedAt)) return;
    metaTrends=data;
    if (activeView==='recommendations') renderHomeDashboard();
  } catch { /* The bundled summary remains usable offline. */ }
}
refreshMetaTrends();
window.setInterval(refreshMetaTrends, 4 * 60 * 60 * 1000);

async function refreshRankedTeams() {
  const paths = [
    'https://raw.githubusercontent.com/latte4today/ER-Team-Picker-app/main/src/rankedTeamSnapshot.json',
    './src/rankedTeamSnapshot.json',
  ];
  for (const path of paths) {
    try {
      const response = await fetch(path, {cache:'no-store',signal:AbortSignal.timeout(12000)});
      if (!response.ok || !response.headers.get('content-type')?.match(/json|text\/plain/)) continue;
      if (setRankedTeamSnapshot(await response.json())) {
        clearRecommendationCache();
        render();
      }
      return;
    } catch { /* Try the deployment copy when the remote fetch fails. */ }
  }
}
refreshRankedTeams();
window.setInterval(refreshRankedTeams, 4 * 60 * 60 * 1000);

// ── Remote stats auto-update ─────────────────────────────────────────────────
// compact(소용량, 추천 결과 동일) 우선 → full → 둘 다 실패 시 번들 fallback.
// compact는 composition 저표본을 트림한 버전(lean concordance 동일 검증 완료, 계약값 min-games 20).
async function refreshOfficialData() {
  const BASE = "https://raw.githubusercontent.com/latte4today/ER-Team-Picker-app/main";
  // compact 만 원격 로드(full json은 main에서 제거됨). 원격 실패 시 번들 import(officialMatchStats.js)가 오프라인 fallback.
  const STATS_URLS = [
    `${BASE}/src/officialMatchStats.compact.json`,
  ];
  for (const url of STATS_URLS) {
    try {
      const res = await fetch(url, { cache: "no-store", signal:AbortSignal.timeout(30000) });
      if (!res.ok) continue;
      const data = await res.json();
      updateOfficialStats(data);
      if (data.source) officialStatsSource = data.source;
      matchupReferenceCache.clear();
      matchupPages.clear();
      rotateMatchupExamples = createMatchupRotation();
      if (data.officialCandidateStatsByTier) officialCandidateStatsByTier = data.officialCandidateStatsByTier;
      if (data.officialCompositionStatsByTier) officialCompositionStatsByTier = data.officialCompositionStatsByTier;
      if (data.officialTraitBuildStatsByTier) officialTraitBuildStatsByTier = data.officialTraitBuildStatsByTier;
      officialStatsVersion = data.source?.generatedAt ?? data.source?.patch ?? url;
      clearRecommendationCache();
      console.log(`[stats] remote stats loaded (${url.split("/").pop()}):`, data.source?.generatedAt ?? "ok");
      render(); // re-render with fresh data
      // A pick can be made before the remote tables arrive. Refresh its core
      // chips too, so new-roster cores appear without reselecting the character.
      if (activeSlot === null) renderDetectedTeam();
      return;
    } catch (e) {
      console.log(`[stats] fetch failed (${url.split("/").pop()}):`, e.message);
    }
  }
  console.log("[stats] using bundled stats (all remote fetches failed)");
}
refreshOfficialData();
window.setInterval(refreshOfficialData, 4 * 60 * 60 * 1000);

// Data-only tournament updates reach existing deployments without another build.
async function refreshTournamentData() {
  try {
    const response = await fetch("https://raw.githubusercontent.com/latte4today/ER-Team-Picker-app/main/src/tournamentMeta.compact.json", { cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (!response.ok) return;
    const data = await response.json();
    if (data.generatedAt === tournamentStatsVersion || !updateTournamentStats(data)) return;
    const refreshUnion = activeView === "union" && _unionComboCache.length > 0 && !isUnionCalculating;
    tournamentBuilds = data.builds;
    tournamentStatsVersion = data.generatedAt ?? JSON.stringify([data.season, data.totalGames]);
    matchupReferenceCache.clear();
    matchupPages.clear();
    rotateMatchupExamples = createMatchupRotation();
    clearRecommendationCache();
    render();
    if (refreshUnion) renderUnionResults();
  } catch { /* Keep the validated bundled tournament data when offline. */ }
}
refreshTournamentData();
window.setInterval(refreshTournamentData, 4 * 60 * 60 * 1000);

setupErUpdater();
mountDraftAssist({
  t,
  isElectron,
  getManualTeam: () => [...selectedIds],
  recommendTeam: (ids) => recommend(ids, tierSelect.value, {}, playableVariantIds.size ? [...playableVariantIds] : undefined,
    [], {}, { limit: 12, includeReasons: false, includeAlternates: false }),
  confirmTeam: ([first, second]) => {
    if (slotAssignments[1] !== first) assignSlot(1, first);
    if (slotAssignments[2] !== second) assignSlot(2, second);
    activeSlot = null;
    renderAfterSelection();
  },
  recommendationVersion: () => JSON.stringify([tierSelect.value, getLanguage(), [...playableVariantIds], recentMetaVersion(), officialStatsVersion, rankedTeamVersion()]),
});
render();
void enablePlayerHistoryIfAvailable();
if (hasStoredLanguage()) {
  window.setTimeout(() => {
    openTierGuideModal();
    requestInitialWalkthrough();
  }, 500);
}
if (isElectron) {
  setTimeout(checkForUpdatesOnStartup, 1200);
  startPeriodicUpdateChecks();
}
startPeriodicPendingFeedbackSync();
