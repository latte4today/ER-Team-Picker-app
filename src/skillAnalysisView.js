import { mechanicLabels, mechanicMetrics, skillProfile } from './skillMechanics.js';
import { rankedTraitMechanics, traitMechanicsByCode, traitSources } from './traitMechanics.js';
import { getLanguage, t } from './i18n/index.js';

const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[char]);
const english = {
  mobility: 'Mobility', independentMove: 'Free movement', followUp: 'Targeted movement', hardControl: 'Hard crowd control',
  softControl: 'Slows and disruption', areaControl: 'Area control', antiDive: 'Disengage', survival: 'Self-survival',
  unaffected: 'Invulnerability and CC defense', protection: 'Ally protection', healing: 'Ally healing', shielding: 'Ally shielding and mitigation',
  groupSupport: 'Area protection', allyUtility: 'Ally buffs and cleanse', pressure: 'Ranged pressure tools', zone: 'Zone control',
  antiHeal: 'Healing reduction', tankPressure: 'Anti-tank effects', finishing: 'Finishing and damage over time',
  reliability: 'Setup and channeling', repeatability: 'Cooldown and recasts', vision: 'Vision and summons',
  supportDefense: 'Ally invulnerability and CC defense',
};
const formatName = id => id.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
const treeNames = {'파괴': 'Destruction', '저항': 'Resistance', '지원': 'Support', '혼돈': 'Chaos'};
const rankTraitedSlots = [0, 1, 2];
const measurementLabels = {
  range: 'skill.range', alternateRange: 'skill.alternateRange', detection: 'skill.detection',
  travel: 'skill.travel', cooldown: 'skill.cooldown', radius: 'skill.radius', control: 'skill.control',
};

function renderEffects(effects, korean) {
  return effects.map(effect => korean ? mechanicLabels[effect] ?? formatName(effect) : formatName(effect)).map(escape).join(' · ');
}

function renderMeasurements(values) {
  return Object.entries(values ?? {}).map(([key, value]) =>
    `${t(measurementLabels[key])} ${value}${key === 'cooldown' || key === 'control' ? t('skill.seconds') : 'm'}`
  ).join(' · ');
}

export function renderSkillAnalysis(character, core) {
  const profile = skillProfile(character);
  if (!profile) return '';
  const korean = getLanguage() === 'ko';
  const selectedTrait = traitMechanicsByCode[core];
  const metricRows = mechanicMetrics.map(([id, label]) =>
    `<div><dt>${korean ? label : english[id]}</dt><dd>${profile.metrics[id].join(' · ') || '—'}</dd></div>`
  );
  if (profile.reach != null) metricRows.unshift(`<div><dt>${t('skill.reachClass')}</dt><dd>${profile.reach}/5</dd></div>`);
  if (profile.basicReach != null) metricRows.unshift(`<div><dt>${t('skill.basicReach')}</dt><dd>${profile.basicReach}m</dd></div>`);
  if (profile.ultimateReach != null) metricRows.unshift(`<div><dt>${t('skill.ultimateReach')}</dt><dd>${profile.ultimateReach}m</dd></div>`);

  const skills = new Map();
  for (const [slot, name, effects, , measured, summary, patch] of profile.entries) {
    const key = `${slot} ${name}`;
    const entry = skills.get(key) ?? {slot, name, effects: new Set(), measured, summary, patch};
    for (const effect of effects) entry.effects.add(effect);
    skills.set(key, entry);
  }
  const skillRows = [...skills.values()].map(({slot, name, effects, measured, summary, patch}) => `<tr>
    <th scope="row"><span>${escape(slot)}</span> ${escape(name)}</th>
    <td>${renderEffects([...effects], korean) || '—'}${measured ? `<small>${escape(renderMeasurements(measured))}
        ${patch ? ` · <a href="${patch[1]}" target="_blank" rel="noopener noreferrer">${patch[0]}</a>` : ''}</small>` : ''}
    ${korean && summary ? `<small>${escape(summary)}</small>` : ''}</td></tr>`).join('');
  const source = profile.url ?? 'https://developer.eternalreturn.io/';
  const sourceLabel = profile.patch ? t('skill.patch', {patch: profile.patch}) : t('skill.localization');

  return `<div class="skill-analysis-content">
    <p class="detail-section-note">${t('skill.method')}</p>
    <dl class="detail-stat-grid skill-analysis-metrics">${metricRows.join('')}</dl>
    ${selectedTrait ? `<p class="skill-trait-selected"><strong>${escape(selectedTrait.name)}</strong> ·
      ${korean ? escape(selectedTrait.summary) : renderEffects(selectedTrait.effects, false)}</p>` : ''}
    <table class="dashboard-core-table skill-evidence-table"><thead><tr><th>${t('skill.skill')}</th><th>${t('skill.effects')}</th></tr></thead>
    <tbody>${skillRows}</tbody></table>
    <p class="detail-section-note"><a href="${source}" target="_blank" rel="noopener noreferrer">${sourceLabel}</a></p>
  </div>`;
}

export function renderTraitReference() {
  const korean = getLanguage() === 'ko';
  const trees = Object.keys(treeNames).map(tree => {
    const groups = rankTraitedSlots.map(slot => {
      const rows = rankedTraitMechanics.filter(trait => trait.tree === tree && trait.slot === slot);
      return `<tr><th scope="rowgroup" rowspan="${rows.length}">${slot ? t('skill.subTrait', {slot}) : t('skill.coreTrait')}</th>${rows.map((row, index) =>
        `${index ? '<tr>' : ''}<td><strong>${escape(row.name)}</strong><small>${renderEffects(row.effects, korean)}</small></td>
        ${korean ? `<td>${escape(row.summary)}</td>` : ''}</tr>`
      ).join('')}`;
    });
    return `<details class="combat-reference"><summary>${korean ? tree : treeNames[tree]}</summary>
      <table class="dashboard-core-table skill-evidence-table"><tbody>${groups.join('')}</tbody></table></details>`;
  }).join('');
  return `<p class="detail-section-note">${t('skill.traitMethod')}</p>${trees}
    <p class="detail-section-note">${t('skill.sources')} ${traitSources.map((url, index) =>
      `<a href="${url}" target="_blank" rel="noopener noreferrer">${index < 2 ? t('skill.patchSource', {index: index + 1}) : t('skill.buildSource', {index: index - 1})}</a>`
    ).join(' · ')}</p>`;
}

export function renderSkillComparison(characters, metric) {
  const rows = characters.map(character => ({character, profile: skillProfile(character)}))
    .filter(({profile}) => profile);
  const value = profile => metric === 'reach' ? profile.reach : profile.strength[metric];
  const names = character => t(`char.${character.id}`);
  rows.sort((a, b) => (value(b.profile) ?? 0) - (value(a.profile) ?? 0)
    || names(a.character).localeCompare(names(b.character), getLanguage())
    || a.character.weapon.localeCompare(b.character.weapon));
  return `<p class="detail-section-note">${t('skill.comparisonMethod')}</p>
    <div class="skill-compare-scroll" tabindex="0" role="region" aria-label="${t('skill.compare')}">
    <table class="dashboard-core-table skill-evidence-table">
    <thead><tr><th>${t('skill.variant')}</th><th>${metric === 'reach' ? t('skill.reachClass') : t('skill.skill')}</th></tr></thead>
    <tbody>${rows.map(({character, profile}) => `<tr>
      <th scope="row">${escape(names(character))} · ${escape(t(`weapon.${character.weapon}`))}</th>
      <td>${metric === 'reach' ? (profile.reach == null ? '—' : `${profile.reach}/5`)
        : profile.metrics[metric]?.join(' · ') || '—'}</td></tr>`).join('')}</tbody></table></div>`;
}

export function renderSkillCatalog(characters) {
  const korean = getLanguage() === 'ko';
  const sorted = [...characters].sort((a, b) => t(`char.${a.id}`).localeCompare(t(`char.${b.id}`), getLanguage()));
  const options = sorted.map(character =>
    `<option value="${escape(character.variantId)}">${escape(t(`char.${character.id}`))} · ${escape(t(`weapon.${character.weapon}`))}</option>`
  );
  const coreOptions = rankedTraitMechanics.filter(trait => trait.slot === 0).map(trait =>
    `<option value="${trait.code}">${escape(trait.name)}</option>`
  );
  return `<section class="rank-section skill-catalog">
    <div class="section-title-row"><h3>${t('skill.catalog')}</h3></div>
    <div class="skill-catalog-controls">
      <label>${t('skill.variant')} <select data-skill-variant><option value="">${t('skill.select')}</option>${options.join('')}</select></label>
      <label>${t('skill.coreTrait')} <select data-skill-core><option value="">${t('skill.noCore')}</option>${coreOptions.join('')}</select></label>
    </div>
    <div data-skill-catalog-result></div>
    <div class="skill-catalog-controls">
      <label>${t('skill.compare')} <select data-skill-compare><option value="">${t('skill.selectMetric')}</option>
        <option value="reach">${t('skill.reachClass')}</option>
        ${mechanicMetrics.map(([id, label]) => `<option value="${id}">${korean ? label : english[id]}</option>`).join('')}
      </select></label>
    </div>
    <div data-skill-comparison></div>
    <details class="combat-reference" data-trait-reference><summary>${t('skill.traitCatalog')}</summary><div></div></details>
  </section>`;
}
