import assert from 'node:assert/strict';
import { test } from 'node:test';
import { characters, characterVariants } from '../src/data.js';
import { mechanicLabels, mechanicMetrics, skillProfile, applySkillMechanics, coreMechanicFit } from '../src/skillMechanics.js';
import { rankedTraitMechanics } from '../src/traitMechanics.js';
import { CURRENT_CORE_NAME_BY_CODE } from '../src/traitMeta.js';
import { renderSkillAnalysis, renderSkillCatalog, renderSkillComparison, renderTraitReference } from '../src/skillAnalysisView.js';

globalThis.localStorage = {getItem: () => 'ko'};
const variant = id => characterVariants.find(row => row.variantId === id);
const profile = id => skillProfile(variant(id));

test('all selectable variants have five character slots, their D skill, and labeled mechanics', () => {
  assert.equal(new Set(characterVariants.map(row => row.characterId)).size, characters.length);
  for (const character of characterVariants) {
    const result = skillProfile(character);
    assert.ok(result, character.variantId);
    assert.deepEqual([...new Set(result.entries.map(([slot]) => slot))].sort(), ['D','E','P','Q','R','W'], character.variantId);
    for (const [slot, name, effects] of result.entries) {
      assert.ok(name, `${character.variantId} ${slot}`);
      for (const effect of effects) assert.ok(mechanicLabels[effect], effect);
    }
    assert.equal(Object.keys(result.metrics).length, mechanicMetrics.length);
  }
  assert.equal(profile('blair:dual_swords').entries.find(([slot]) => slot === 'D')[1], '시프트 러시');
  assert.equal(profile('alex:flex').entries.filter(([slot]) => slot === 'D').length, 4);
  assert.notEqual(profile('aya:pistol').entries.find(([slot]) => slot === 'D')[1],
    profile('aya:sniper_rifle').entries.find(([slot]) => slot === 'D')[1]);
});

test('the current trait tree maps cores by code and every branch has both sub slots', () => {
  assert.equal(rankedTraitMechanics.length, 48);
  assert.equal(new Set(rankedTraitMechanics.map(row => row.code)).size, 48);
  assert.deepEqual(Object.fromEntries(rankedTraitMechanics.filter(row => row.slot === 0).map(row => [row.code, row.name])),
    CURRENT_CORE_NAME_BY_CODE);
  for (const tree of ['파괴', '저항', '지원', '혼돈']) {
    for (const slot of [0, 1, 2]) assert.equal(rankedTraitMechanics.filter(row => row.tree === tree && row.slot === slot).length, 4);
  }
  for (const {effects} of rankedTraitMechanics) for (const effect of effects) assert.ok(mechanicLabels[effect], effect);
});

test('mobility, reach, self-survival, ally protection and trait triggers remain distinct', () => {
  const meissa = profile('meissa:bow');
  assert.equal(meissa.basicReach, 10.5);
  assert.equal(meissa.ultimateReach, 16);
  assert.deepEqual(meissa.metrics.independentMove, ['E']);
  assert.deepEqual(meissa.metrics.hardControl, []);
  assert.deepEqual(meissa.metrics.softControl, ['D']);
  assert.deepEqual(meissa.metrics.antiHeal, ['P']);
  assert.equal(profile('nathapon:camera').basicReach, 8.5);
  const johann = profile('johann:arcana');
  assert.deepEqual(johann.metrics.healing, ['Q', 'R']);
  assert.deepEqual(johann.metrics.antiDive, ['R']);
  assert.deepEqual(johann.metrics.independentMove, []);
  assert.deepEqual(profile('abigail:axe').metrics.followUp, ['E']);
  assert.ok(profile('abigail:axe').metrics.survival.includes('R'));
  assert.ok(profile('sua:hammer').metrics.shielding.includes('W'));
  assert.ok(profile('charlotte:arcana').metrics.supportDefense.includes('R'));
  assert.equal(coreMechanicFit({...variant('meissa:bow'), effectiveCore: {core: '7100101'}}), -.20);
  assert.equal(coreMechanicFit({...variant('sua:hammer'), effectiveCore: {core: '7100101'}}), .12);

  const vector = Object.fromEntries(['cc','peel','durability','sustain','engage','zone','tempo','range','poke','damage'].map(key => [key, .3]));
  const healed = applySkillMechanics({...vector}, variant('johann:arcana'));
  const ranged = applySkillMechanics({...vector}, variant('meissa:bow'));
  assert.ok(healed.peel > ranged.peel);
  assert.ok(ranged.poke > healed.poke);
  assert.equal(healed.damage, vector.damage);
  assert.equal(ranged.engage, vector.engage);
});

test('the analysis and comparison are accessible for the entire roster', () => {
  const catalog = renderSkillCatalog(characterVariants);
  assert.equal((catalog.match(/<option value="[^"]+:[^"]+"/g) ?? []).length, characterVariants.length);
  const meissa = renderSkillAnalysis(variant('meissa:bow'), '7000501');
  assert.match(meissa, /10\.5m/);
  assert.match(meissa, /벽력/);
  assert.match(renderSkillAnalysis(variant('johann:arcana')), /아군 회복/);
  assert.equal((renderSkillComparison(characterVariants, 'protection').match(/scope="row"/g) ?? []).length, characterVariants.length);
  assert.equal((renderTraitReference().match(/<td><strong>/g) ?? []).length, rankedTraitMechanics.length);
});
