# WarBreach Update 8.0 "Field Engineering": plan and results

## 1. Goal

Everything in WarBreach is built between battles. In battle the player has abilities, troops and the hero, but cannot change the base. Field Engineering adds a second, in-battle economy: kills earn **Supplies**, spent on temporary structures placed anywhere on the map.

## 2. Design

| Item | Rule |
|---|---|
| Unlock | Command Center 3 |
| Supplies | 60 at the start; a fifth of each kill's bounty; 10 x the wave number per cleared wave. Firing Range: 400, none earned |
| Barricade, 30 | Three 1-tile barricades in a line across the enemy's way to the Command Center |
| Mine cluster, 55 | Three mines around the spot |
| Field Turret, 110 | Ground and air machine gun (14 damage x 1.3 per level, 3 shots a second, range 4.2) |
| Flak Nest, 120 | Air only (50 damage x 1.3 per level, range 6) |
| Ammo Cache, 90 | +20% fire rate for defenses within 3.5 tiles |
| Prices | Each copy of a structure costs 15% more than the last in the same battle |
| Cap | 6 + Command Center level standing at once, up to 18 |
| Level | Follows the Command Center; Reinforced Concrete research adds health |
| Placement | Free tiles only, never on buildings, obstacles or the map edge; nearest free tile within 3 if the spot is taken; refused near a Jammer Truck |
| Lifetime | The battle. Field structures carry the battle-only flag the Decoy Beacon uses |

## 3. Gap check

Every system that reads buildings was checked for field structures:

| System | Result |
|---|---|
| Saves | Filtered on load (already true for decoys); tested by saving mid-battle |
| Layouts and base codes | Excluded from saved layouts and from exported codes (new filters) |
| Base power and leagues | Excluded (new: decoys were counted before) |
| Defense mastery | Field turret kills no longer credit mastery (new) |
| Field Album | Field structures are not arsenal cards (new) |
| Gauntlet carried damage, Vengeance Tower, Base Inspector, Blueprints, ammunition | Excluded through the battle-only flag |
| Paragons | Field guns are on the no-Paragon list |
| Counteroffensive camps | Field guns follow the base-gun rules: they never target a camp and do a tenth of their damage to it |
| Ending a battle mid-placement | The pick, the targeting mode and the menu are cleared |

## 4. Refinements to existing systems

- A destroyed Ammo Bunker, Radar Station or Ammo Cache now stops boosting nearby guns at once. Auras were computed only at the start of a battle, so a destroyed Ammo Bunker kept speeding its guns up until the battle ended.
- Decoys no longer count toward base power.
- Counteroffensive camps pulse on the minimap.
- A returning expedition party gets a one-time message (saved, so it is not repeated after a reload).
- A daily order, weekly contract, mission and achievement for field engineering.

## 5. Testing and results

- **Logic tests:** 118 checks pass (16 new), run repeatedly.
- **Battle fuzz:** random taps on abilities, troops, items, the build menu and the map, with random building, in endless, campaign, Gauntlet, Challenge, Counteroffensive, raid and Firing Range battles: no errors, and nothing left behind after the battle.
- **Screen sizes:** the build menu fits and tap-to-place works on iPhone SE, iPhone Pro and iPad sizes.

**Balance** (endless waves survived, Fortress blueprint, four battles each; noise is about 2 to 3 waves):

| Command Center | Without | Turrets on the road entries | Plugging breaches |
|---|---|---|---|
| 5 | 12.25 | 12.5 | |
| 7 | 25.75 | 27.75 | 24.75 |

First values (Supplies at a third of the bounty and 15 per wave, a flat cap of 18, field turret damage 9) gave neutral or slightly worse results: a battle earned 13,000 to 19,000 Supplies, so only the cap limited building, and a turret was no stronger than one Machine Gun Nest. Turrets and flak nests became tougher and stronger, income slower, and the cap grows with the base.

Found and fixed during testing:

- **The Expedition message hook broke the Counteroffensive.** It wrapped the game's update function, which loads later, so the whole Counteroffensive wiring stopped working (camps "won" instantly). The battle fuzz caught it; the message now runs on its own timer.
- **The build menu laid out sideways** on phones (a shared battle style forced a row layout).
