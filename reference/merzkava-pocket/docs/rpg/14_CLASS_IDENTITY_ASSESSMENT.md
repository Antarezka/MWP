# Merzkava — Class Identity, Combat Role & Gameplay Difficulty Assessment (Stage 1)

**Status:** PROPOSED DESIGN — for owner review. Not canon, not approved, nothing implemented. Stage 1 of the class skill-tree design (V20 task `V20-CLASS-08`).
**Date:** 30 November 2026 · **Requirement:** owner file "Class Identity, Combat Role & Gameplay Difficulty Assessment" (30 Nov 08:45 WITA).
**Not done on purpose:** no skill names or descriptions, no 44-skill distribution, no change to Ultimates, roster or dedicated weapons. The 44-skill stage waits for your approval of this document.

## 0. Basis and method

| Source | What it gives | Label |
|---|---|---|
| V19 (Project copy) §8–13 | Eight classes with dedicated weapons and one-line identities; class-restricted weapon access; sparse milestone Class Skill Trees (levels 9, 15, 20, 30, 60, 85, 105, 110, 130, 150 … up to 666 are examples); four Signature Ultimates per class at Lv 100 / 300 / 404 / 666, usable only while that class is active; ordinary unlocked skills stay in the Skill Library and can be equipped by any class. V19 says detailed skill lists and exact class combat mechanics "remain to be designed". | EXISTING |
| Owner plate and messages, 25 Nov | Ninth class **Saviour Scriptor**: Grimoire, label "Mantra", "the power of ancient script, both sacred and accursed". **It is not in the V19 copy stored in the Project** (V20-CLASS-01 already notes this). | EXISTING (owner) |
| Owner message, 29 Nov 18:12 | Reaper uses a straight double-edged sword (jian); its attack animation resembles a scythe. | EXISTING (owner) |
| Game code (`data/skills.js`, `combat.js`, `telegraph.js`, `pressure.js`) | What combat actually has today: chant time, cooldown, Qi cost, four skill slots plus ATK, three Dash inputs, red hit-area telegraphs that can be dodged, Pressure, AUTO hunting, taunt and fear by level gap. There are no healing skills and no party system yet; party and recruitable NPCs are specified in V19 §27 but not built. | READ IN CODE |
| V19 §1 | Stats the classes can lean on: STR, DEX, AGI, VIT, END, LCK; Chant Time Reduction, Skill Recovery Reduction (skill chaining), Cooldown Reduction, Critical Rate / Damage, Consistent Damage / Defense, Qi cost and regeneration. | EXISTING |

Everything below that is not in a row above is **PROPOSED DESIGN**. Where a class needs a mechanic V19 does not mention (poison, combo meter, guard stance and so on), it is written as a design option, never as canon.

**What the ratings mean.** AUTO hunting lets any class grind with almost no input, so difficulty here means **manual play in demanding content** (Level 80+, bosses, Pressure, red hit areas, party play). *Overall = average of Execution and Decision-Making, a .5 rounds up.* Skill count is never used as a difficulty argument. *Identity lives in the class's own unlocks, its weapon and its Ultimates*, because V19 lets any class equip any unlocked ordinary skill: the 44 class skills therefore have to be worth owning for that class, not generic.

## 1. Class assessment table

| Class | Dedicated Weapon | Primary Role | Secondary Role | Combat Range | Damage Profile | Support Profile | Mobility | Survivability | Execution Difficulty | Decision-Making Difficulty | Overall Difficulty | Core Identity | Design Considerations |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Reaper** | Straight double-edged sword (jian) | DPS | — | Melee (close, wide scythe-like arcs) | Burst · single target · conditional (critical windows) | None | High | Low | 4 | 3 | **4 Hard** | Precision, agility, critical strikes: the swift harvester | Highest single-target burst and best at repositioning; fragile, no crowd control, poor against groups. Skills: windows, gap-closers, critical scaling. |
| **Monk** | Staff | Tank | Controller | Mid-range (staff reach) | Sustained · conditional (counter-based), low output | Self-sustain only; no healing of others | Moderate | High | 2 | 3 | **3 Moderate** | Staff-based martial discipline: the one who stays standing | Safest in Pressure and red zones; slow solo kills. Skills: guard, counter, knock-away, attention-holding; passive-rich. |
| **Ghostneedle** | Shuriken and throwing weapons | DPS | Controller (limited) | Ranged | Sustained · single target · damage over time / conditional (marks) | Target debuff marks only | Moderate | Low | 3 | 4 | **4 Hard** | Ranged precision, concealed projectiles | Safe from melee telegraphs, consistent; low HP, weak when cornered, low burst. Skills: marks, volleys, slows, positioning. |
| **Striker** | Gauntlets | DPS | — | Melee (shortest reach) | Sustained · combo-based · burst finishers | None | Moderate | Moderate | 4 | 2 | **3 Moderate** | Close-range martial arts and combinations | Steady high damage, must stay in melee; chains break when interrupted. Skills: chain links, finishers, stagger. |
| **Sword Demon** | Saber | DPS | — | Melee (medium reach) | Sustained · area (sweeping cleave) · single target | None | Moderate | Moderate | 3 | 3 | **3 Moderate** | Saber-focused martial discipline: the aggressive pack-clearer | Best melee against groups; no burst or escape tools. Skills: arcs, advancing cuts, momentum passives. |
| **Breaker** | Heavy swords | DPS | Controller (limited) | Melee (short, very wide) | Burst · area (slams) · low frequency | None (defence-breaking utility on targets) | Low | Moderate | 2 | 2 | **2 Easy** | Heavy attacks, overwhelming force | Biggest hits, simplest to play; slow, long chants, punished by misread telegraphs. Skills: slams, charged strikes, defence break; chant efficiency. |
| **Eclipse Sovereign** | Paired blades | DPS | — | Melee | Sustained · single target · conditional (blade sequencing) | None | Moderate | Moderate | 4 | 4 | **4 Hard** | Dual-weapon techniques: two blades as one pattern | Highest sustained ceiling, rewards uptime and sequence; breaks when disrupted. Overlaps with Reaper if not kept sustained vs burst. |
| **War Sovereign** | Spear | Controller | DPS | Mid-range (long melee reach) | Sustained · line / pierce area | None | Moderate | Moderate | 3 | 2 | **3 Moderate** | Spear mastery and battlefield reach: the commander of distance | Safe reach, line hits, keep-away and knockback; weak up close, low burst. Alternative reading: DPS primary (see review point c). |
| **Saviour Scriptor** | Grimoire (label "Mantra") | Support | Controller | Ranged (chanted casting) | Damage over time · conditional (curses) · area seals; no burst | Sacred scripts: wards and blessings, cleansing; accursed scripts: curses. **No direct healing assumed** (review point b) | Low | Moderate | 2 | 4 | **3 Moderate** | The power of ancient script, sacred and accursed | Value grows with a party and Level 80+ content; slow and Qi-hungry alone; vulnerable while chanting. Skills: wards, curses, seals, cleanse. |

### 1.1 Additional characteristics (requirement 4)

| Class | Crowd Control | Utility (non-damage) | Resource management and sequencing | How it engages |
|---|---|---|---|---|
| Reaper | None | Engage and disengage movement | Short Qi-heavy windows; opener → window → retreat | Closes in on one target, bursts inside a critical window, leaves before the counter |
| Monk | Moderate (knock-away, stagger) | Holds enemy attention; guards | Qi for guard upkeep; guard → counter | Walks in first, absorbs the telegraph, answers with staff strikes |
| Ghostneedle | Limited (slow, pin) | Marks targets; hits from outside red zones | Qi only (no ammunition system is assumed); keep marks alive | Opens at range, keeps distance, finishes marked targets |
| Striker | Limited (stagger on finishers) | — | Chain uptime tied to Skill Recovery Reduction; link → link → finisher | Stays on one target and never stops hitting |
| Sword Demon | None | — | Steady Qi use; optional momentum build-up | Wades into packs and cleaves |
| Breaker | Limited (stagger, knockdown) | Breaks target defence | Large Qi costs, long chants (Chant Time Reduction matters) | Times one decisive slam per telegraph window |
| Eclipse Sovereign | None | — | Alternating blade sequence; uptime near the target | Stays close and keeps the pattern unbroken |
| War Sovereign | Moderate (keep-away, line pin) | Controls distance and lanes | Even Qi use; spacing is the main skill | Meets enemies at the end of the spear and holds the line |
| Saviour Scriptor | Moderate (binding seals) | Party wards, curses, cleansing | Heavy Qi; chant timing; upkeep of ward and curse durations | Prepares the fight, then sustains it from behind the front line |

## 2. Individual assessments

Format per class: why the role, why the difficulty, the fantasy, strengths, limits, and **kinds** of active and passive skills that fit or must be avoided (no names, no descriptions). "Lean" is only an indication of the active-to-passive balance the next stage may need; no ratio is fixed.

### 2.1 Reaper — DPS · Hard (Execution 4, Decision 3)
- **Role reasoning.** V19 gives precision, agility and critical strikes: that is a burst damage identity. No support, tank or control function follows from it, so there is no secondary role. The jian's scythe-like attack animation (owner, 29 Nov) supports wide, sweeping close arcs, but the class stays a single-target specialist.
- **Difficulty.** Execution 4: critical windows are short and the class survives by moving (dash in, strike, dash out, stay on the safe side of a red zone). Decision 3: when to commit the burst and when to disengage, and how to pace Qi. It is a mechanical class more than a thinking one; the learning curve is steep in the first hours and then flat.
- **Fantasy and enjoyment.** A clean pass that ends the fight before the target can answer. Players should enjoy perfect-timing bursts and evasion.
- **Strengths.** Top single-target burst, best repositioning, strong with Luck, Dexterity and critical stats. **Limits.** Lowest survivability, no crowd control, weak against groups, wasted if windows are missed.
- **Active kinds:** gap-closers and repositioning strikes, critical-window openers, wide-arc finishing cuts, evasive actions, single-target burst sequences. **Passive kinds:** critical rate and damage, bonuses after movement or evasion, bonus against weakened enemies, Qi efficiency for short bursts. **Lean:** balanced.
- **Avoid:** healing, party buffs, guard stances, long wards, large area nukes with no critical logic, ranged projectile skills (Ghostneedle's domain), heavy slow strikes (Breaker's domain).

### 2.2 Monk — Tank / Controller · Moderate (Execution 2, Decision 3)
- **Role reasoning.** V19 says only "staff-based martial discipline". I read discipline as endurance and composure, which makes the Monk the natural frontline: high survivability, holding enemy attention (taunt already exists in the mob rules), knock-away and stagger from staff sweeps as the secondary function. Healing of others is not justified by the theme and is not assigned; the Monk only sustains itself. **This role is my reading, not a V19 statement (review point a).** It also makes the class the answer to V19 §27's need for defensive planning in parties.
- **Difficulty.** Execution 2: guarding and countering have forgiving timing and little precision. Decision 3: when to guard, when to counter, keeping attention on the right target, Qi upkeep. The reward is the confidence to stand where others cannot.
- **Fantasy and enjoyment.** The unshakable discipline: red zones that hurt other classes barely matter. Players should enjoy surviving what others cannot and controlling the fight's tempo.
- **Strengths.** Highest survivability, comfortable in Pressure and boss telegraphs, synergy with END and the defensive Extra Stats of Regular EQP Sets (V19 §26.4). **Limits.** Low damage, slow solo kills, moderate mobility.
- **Active kinds:** time-limited guard or brace stances, counter-strikes, staff sweeps with knock-away and stagger, attention-drawing, self-recovery over time. **Passive kinds:** damage-taken reduction, scaling with Consistent Defense, resilience against control effects, sustain that scales with guard uptime. **Lean:** passive-rich.
- **Avoid:** critical burst, stealth or ranged skills, healing others, large damage-focused area skills.

### 2.3 Ghostneedle — DPS / Controller (limited) · Hard (Execution 3, Decision 4)
- **Role reasoning.** V19: ranged precision and concealed projectiles. The role is ranged sustained damage, and "concealed" fits damage that builds through marks or damage over time (poison is a possible flavour, not canon). Limited control (slow, pin) is natural for thrown weapons. No support function follows from the theme.
- **Difficulty.** Execution 3: kiting and positioning outside red zones is manageable. Decision 4: keeping marks and conditions on the right targets, managing distance, choosing priority targets in a group, and avoiding being cornered. The curve is about awareness, not reflexes.
- **Fantasy and enjoyment.** Unseen and untouched, taking a target apart from a distance.
- **Strengths.** Safe from melee telegraphs, consistent damage, good against priority targets. **Limits.** Low HP, weak when cornered, low burst, vulnerable to fast closers.
- **Active kinds:** aimed volleys, marking or weakening throws, slows and pins, area-denial throws, short repositioning. **Passive kinds:** accuracy and range, mark / damage-over-time potency, evasion at range, Qi regeneration for sustained fire. **Lean:** active-leaning, balanced.
- **Avoid:** heavy melee, guard stances, party healing, large close-range cleaves.

### 2.4 Striker — DPS · Moderate (Execution 4, Decision 2)
- **Role reasoning.** V19: close-range martial arts and combinations. Sustained combo damage with burst finishers. Stagger on finishers is natural for gauntlets but is only a property, not a secondary role.
- **Difficulty.** Execution 4: chaining skills in rhythm (this is exactly what Skill Recovery Reduction supports in V19 §1). Decision 2: priorities are clear (keep the chain, use the finisher when ready). A hands-on class that needs little planning.
- **Fantasy and enjoyment.** Relentless flurries; the satisfaction of an unbroken chain.
- **Strengths.** Steady high damage, moderate durability, interrupts with stagger. **Limits.** Must remain in melee, chain breaks when interrupted, little range or area.
- **Active kinds:** chain starters, links and finishers, short gap-closers, stagger strikes, burst finishers that spend chain state. **Passive kinds:** chain bonuses, skill-recovery efficiency, Consistent Damage, chain-state upkeep, modest defence while chaining. **Lean:** active-heavy.
- **Avoid:** ranged skills, long channels, guard stances, party support, slow heavy strikes.

### 2.5 Sword Demon — DPS · Moderate (Execution 3, Decision 3)
- **Role reasoning.** V19: saber-focused martial discipline. The saber's identity in this roster is the sweeping cut, so the class is the melee pack-clearer: sustained damage with area cleaves. Nothing in the theme justifies support, tanking or control.
- **Difficulty.** Execution 3: aimed arcs and positioning on groups. Decision 3: where to stand, which pack to cut into, when to leave. The balanced middle of the roster.
- **Fantasy and enjoyment.** The aggressive slasher cutting through crowds.
- **Strengths.** Best melee against groups, steady, forgiving. **Limits.** No burst like Reaper, no range, little escape. The "Demon" name suggests ferocity; an optional momentum build-up is a possible flavour, not assumed.
- **Active kinds:** sweeping arc cuts, advancing slashes, multi-hit sequences on groups. **Passive kinds:** momentum or sustained-damage bonuses, bonuses in group fights, saber handling (attack speed). **Lean:** balanced.
- **Avoid:** ranged skills, guard stances, support skills, stealth.

### 2.6 Breaker — DPS / Controller (limited) · Easy (Execution 2, Decision 2)
- **Role reasoning.** V19: heavy attacks, overwhelming force. Burst and area slams, with stagger and defence-breaking as natural properties of heavy weapons. Not a tank: force is not durability.
- **Difficulty.** Execution 2: long, committed attacks with generous timing. Decision 2: the kit adds no conditions to keep alive. The caution is that committing a slow attack against a red zone is a real read of the fight; mastery is in choosing the safe window, not in the inputs. That is why it is the easiest class, not trivial.
- **Fantasy and enjoyment.** The satisfaction of one decisive blow.
- **Strengths.** Highest damage per hit, stagger, defence break against bosses. **Limits.** Low mobility, long chants (interruptible), punished by misread telegraphs.
- **Active kinds:** heavy slams, charged strikes with long chants, defence-breaking blows, ground-shock area hits. **Passive kinds:** chant-time efficiency, heavy-hit bonuses, resistance to interruption while chanting, STR scaling. **Lean:** balanced.
- **Avoid:** fast multi-hit chains (Striker), evasion and stealth, ranged skills, support or healing.

### 2.7 Eclipse Sovereign — DPS · Hard (Execution 4, Decision 4)
- **Role reasoning.** V19: dual-weapon techniques. The identity is sustained single-target damage built from sequencing two blades. "Eclipse" suggests duality, so alternation of the blades is the natural sequencing mechanic (a design option, not canon). No secondary role is supported.
- **Difficulty.** Execution 4: alternating inputs and timing. Decision 4: keeping the sequence and uptime, choosing when to stay and when to reposition because the pattern punishes disruption. It has the highest skill ceiling in the roster at the same Overall level as Reaper and Ghostneedle; making it the single Very Hard class is an owner decision (review point e).
- **Fantasy and enjoyment.** Two blades moving as one flowing pattern.
- **Strengths.** Highest sustained single-target ceiling, strong with Consistent Damage. **Limits.** Needs uptime near the target, breaks when disrupted, no range or crowd control.
- **Active kinds:** alternating blade strikes, paired finishers that need both blades, close flurries, short repositioning steps. **Passive kinds:** bonuses that reward alternation and uptime, dual-wield handling (attack speed), Consistent Damage. **Lean:** balanced.
- **Avoid:** heavy slow strikes (Breaker), single critical bursts (Reaper), ranged skills, guard stances, party support.

### 2.8 War Sovereign — Controller / DPS · Moderate (Execution 3, Decision 2)
- **Role reasoning.** V19: spear mastery and battlefield reach. A spear's defining property is distance, so the role is controlling space: line hits, keeping enemies out and pushing them back, with sustained damage as the secondary role. This also makes the roster less melee-DPS-heavy. **Alternative reading: DPS primary with Controller secondary (review point c).** The word "Sovereign" does not by itself imply a leadership or aura role and none is assumed.
- **Difficulty.** Execution 3: staying at the end of the spear (hit, step, hit) while telegraphs resolve. Decision 2: priorities are simple (keep distance, push, pierce).
- **Fantasy and enjoyment.** Nothing reaches the player before the spear reaches it.
- **Strengths.** Reach safety, line damage across several enemies, keep-away and knockback. **Limits.** Weak up close, low burst, trouble against mobile ranged enemies.
- **Active kinds:** long thrusts, line-piercing hits, sweeps that push back, lunges to re-engage, planted stances. **Passive kinds:** reach or range bonuses, bonuses against approaching enemies, knockback potency, steadiness. **Lean:** balanced.
- **Avoid:** stealth, critical burst, healing, thrown projectile skills (Ghostneedle).

### 2.9 Saviour Scriptor — Support / Controller · Moderate (Execution 2, Decision 4)
- **Role reasoning.** The owner's plate: "the power of ancient script, both sacred and accursed". Sacred maps to protection (wards, blessings, cleansing) and accursed to curses and seals, so the class is the roster's only dedicated Support, with Controller as the secondary role. "Saviour" suggests rescue and protection, but direct healing is **not assumed** (review point b). The class is not in the stored V19 and V19 gives no class text for it, so all of this is proposal.
- **Difficulty.** Execution 2: chanted casting is stationary and needs little precision. Decision 4: choosing sacred or accursed for the situation, keeping ward and curse durations up, budgeting heavy Qi, timing chants under telegraphs, and adapting to the party. Mastery is planning, not reflexes.
- **Fantasy and enjoyment.** The scribe who rewrites the fight with script. Players should enjoy preparing a fight and watching it go the way they wrote it.
- **Strengths.** Party value at Level 80+ (V19 §27 makes party composition central), control through seals, damage that does not depend on being close. **Limits.** Slow solo kills, Qi-hungry, vulnerable while chanting, no mobility. Alone it plays as a curse caster with self-wards.
- **Active kinds:** ward and blessing scripts, curse and seal scripts, area seals, cleansing, conditional detonation of cursed marks (option). **Passive kinds:** chant-time efficiency, longer script durations, Qi efficiency, ward potency. **Lean:** active-heavy with chant and Qi passives.
- **Avoid:** melee chains, large single hits, dodge-based skills, direct healing unless the owner confirms it, burst nukes.

## 3. Comparison between the classes

| Dimension | Distribution |
|---|---|
| Primary role | DPS: Reaper, Ghostneedle, Striker, Sword Demon, Breaker, Eclipse Sovereign (6). Tank: Monk (1). Controller: War Sovereign (1). Support: Saviour Scriptor (1). Healer: none. Hybrid: none (only through secondary roles, and only where the theme supports it). |
| Combat range | Melee: Reaper, Striker, Sword Demon, Breaker, Eclipse Sovereign (5). Mid-range: Monk, War Sovereign (2). Ranged: Ghostneedle, Saviour Scriptor (2). Hybrid range: none. |
| Damage profile | Burst: Reaper, Breaker. Sustained: Striker, Eclipse Sovereign, Ghostneedle, War Sovereign, Monk (low). Area: Sword Demon, Breaker, War Sovereign (line). Damage over time / conditional: Ghostneedle, Saviour Scriptor. Combo / conditional: Reaper (critical windows), Striker, Eclipse Sovereign, Monk (counters). |
| Overall difficulty | 2 Easy: Breaker. 3 Moderate: Monk, Striker, Sword Demon, War Sovereign, Saviour Scriptor. 4 Hard: Reaper, Ghostneedle, Eclipse Sovereign. No class is Very Easy or Very Hard (review point e). |
| Difficulty type | Execution-heavy: Reaper, Striker, Eclipse Sovereign. Decision-heavy: Ghostneedle, Saviour Scriptor. Balanced: Sword Demon, War Sovereign, Monk (low execution), Breaker (both low). |

### 3.1 Overlap risks

| Pair | Risk | Why | How the classes stay apart |
|---|---|---|---|
| Reaper ↔ Eclipse Sovereign | **High** | Both are agile light-blade melee DPS. | Reaper = burst, critical windows, evasion, single pass. Eclipse = sustained alternating sequence that rewards uptime. Keep Reaper off sustained chains and Eclipse off critical-window spikes. |
| Sword Demon ↔ Breaker | **Medium–High** | Both are large-weapon melee DPS with area attacks. | Sword Demon = fast sweeping cleave, easy to repeat, generalist. Breaker = slow heavy slams, long chants, stagger and defence break. |
| Striker ↔ Eclipse Sovereign | Medium | Both are combo-based sustained melee. | Striker = short-range chain links with finishers and stagger, a chain meter style. Eclipse = alternation of two blades and uptime. |
| Monk ↔ War Sovereign | Medium | Both are staff or polearm mid-range reach with knockback. | Monk = defensive, guard and counter, tank. War Sovereign = offensive space control, line pierce, keep-away. |
| Ghostneedle ↔ Saviour Scriptor | Low–Medium | Both are ranged and use damage over time. | Different roles: Ghostneedle is physical, precise, mark-driven damage; Scriptor is chanted support and control with curses. |

### 3.2 Roster-level findings

1. **Six of nine classes are DPS-primary and five of them are melee.** This follows from a roster built from weapon disciplines and is not a defect by itself, but it means almost all party function sits on Monk (tank) and Saviour Scriptor (support). Where Level 80+ party play needs healing or other roles, recruitable NPCs are the stated V19 mechanism (§27.4), and no class has been given healing just to fill the gap.
2. **Support, tank and control are thin and each rests on one class**, and both Monk and Scriptor have roles that rest on my reading of a very short V19 line (review points a and b).
3. **Difficulty has no extremes.** The range 2 to 4 is a consequence of AUTO hunting and shared stat systems. If you want a mastery class, Eclipse Sovereign is the natural candidate.

## 4. Review points for the owner

| # | Point | Default used in this document |
|---|---|---|
| a | **Monk as Tank** (Controller secondary). V19 says only "staff-based martial discipline". | Tank, with self-sustain only |
| b | **Saviour Scriptor: direct healing?** And the class is missing from the stored V19. | Support through wards, blessings, cleansing, curses; no direct HP healing |
| c | **War Sovereign as Controller primary** (reach and space), or DPS primary? Is any leadership or aura meaning intended by "Sovereign"? | Controller primary, DPS secondary, no aura |
| d | **Reaper vs Eclipse Sovereign and Sword Demon vs Breaker** (the two high-overlap pairs): accept the proposed separation lines? | Burst vs sustained, cleave vs slam |
| e | **Difficulty extremes** (none is Very Easy or Very Hard) and the .5-rounds-up overall rule. | As in the table |
| f | **44 skills = exactly 44 non-Ultimate** per class (Active and Passive together), Ultimates outside the count, Saviour Scriptor included. V20 SKL-02 says "at least 44" (ledger Q-31). | Exactly 44 + 4 Ultimates |

## 5. Constraints kept

No skills, names or descriptions were created. Ultimates were neither created nor changed. The roster and dedicated weapons are exactly V19 §8 plus the owner's Saviour Scriptor plate. Roles are not distributed identically, no class received healing, buffs, debuffs or crowd control by default (each assignment states its reason), range was judged separately from role, and difficulty is based on mechanics. The next stage, the 44-skill distribution, does not start until you approve or change this document.
