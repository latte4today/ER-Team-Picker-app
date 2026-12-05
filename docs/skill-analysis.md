# Skill and trait analysis

The ranked dashboard's **실험체·특성 분석** section provides the full roster and an optional core trait. The comparison control sorts all character and weapon combinations by the selected metric. Recommendation cards and ranked character details show the same skill evidence.

## Sources

- The checked-in official Korean localization supplies names and effect text for the archived roster. It predates Craver, Lucia, Seres, and Meissa. Their kits use the official introduction notes in `tools/skill_observations.mjs`.
- The source file applies verified effect corrections, including ally targeting, alternate forms and 13.1–13.2 skill measurements. Each numeric annotation links to its patch. An omitted value means the current source set has no confirmed measurement.
- The ranked trait tree has four branches with four core and eight sub-traits each. The four branches and both sub-trait slots are matched against 13.2 ranked build pages. Official patch notes resolve changes such as Cactus speed and the removal of the old Healing Factor offensive buff.

## Metrics and recommendation

The letter list shows evidence by skill slot. Stances, recasts, and similarly named effects can share a slot. Basic abilities have weight 1, the passive .30, the ultimate .44, and weapon D .28. Setup and channeling multiply a slot's weight by .65 when every qualifying effect in that slot requires setup or channeling. These weights are heuristics for sorting and fitting, without estimating hit rate or exact cooldown uptime.

Combat reach is a five-point estimate based on the existing variant profile, repeatable projectiles, and measured basic skill range where available. Ultimate reach, target detection, movement distance, and basic attack range are distinct concepts. Self-defense, healing allies, boosting allied damage, and disrupting an opponent are also tracked separately.

Recommendation vectors use bounded adjustments for the corresponding roles, with the existing damage requirement retained. Core activation checks account for immobilizing effects, distance, and basic attack incentives. The 13.2 sub-traits are available as reference because no specific sub-trait loadout is selected on the recommendation surface.

## Update and validate

Run `node tools/build_skill_mechanics.mjs` after updating the localization or patch observations. An optional positional argument supplies another official Korean localization file for comparison. Run `node tools/build_skill_mechanics.mjs --check` and `node --test tools/test_skill_mechanics.mjs tools/test_draft_fit.mjs tools/test_trait_selection.mjs` before publishing. Check uncertain phrases and substantial patch changes against official descriptions, keeping conditional and ally-targeted effects explicit.
