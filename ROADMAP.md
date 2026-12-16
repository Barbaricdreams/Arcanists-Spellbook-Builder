# Arcanists Web Arena — Complete Feature & Fidelity Roadmap (Phases 2–7)

> **Goal:** Elevate **Arcanists Spellbook Builder & Web Arena** from its playable Phase 1 prototype to full mechanical, visual, audio, and multiplayer parity with the classic Steam / FunOrb *Arcanists* (*Arcanists 2*) experience—while keeping **100% original web-safe visuals/audio** suitable for public GitHub Pages hosting and maintaining **deterministic, desync-free simulation**.

---

## Executive Overview & Phase 1 Baseline

### Completed in Phase 1 (Current `main` Baseline)

The application already ships four integrated screens optimized for `1920×1080` and deployed to GitHub Pages:

1. **Spell Selection & Grimoire Appraisal**
   - [spellsData.json](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/data/spellsData.json) (`v2.0.0`): All **17 official spellbooks** in canonical order (**230 total spells** including Familiar spells) with `264` downloaded PNG sprites under `public/icons/`.
   - [rules.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/utils/rules.ts): Permanently locks `Arcane Gate` (`arcane-gate`) in Slot 1, enforces the 16-slot limit, Level 2 paired Level 1 prerequisites, and Level 3 5-cast / lower-tier warnings.
   - [presetsData.json](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/data/presetsData.json): 20 rules-legal 16-spell presets across 7 playstyles inside a two-column Grimoire Library modal ([SaveLoadModal.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/SaveLoadModal.tsx)).
   - [BookSelectorBar.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/BookSelectorBar.tsx), [BookSpellWheel.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/BookSpellWheel.tsx), [PlayerSpellbookPanel.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/PlayerSpellbookPanel.tsx), [BuildAnalyzer.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/BuildAnalyzer.tsx).
2. **Lobby & Match Setup**
   - [LobbyScreen.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/LobbyScreen.tsx), [MatchSetupScreen.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/MatchSetupScreen.tsx), [VerticalSpellbookSidebar.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/VerticalSpellbookSidebar.tsx).
   - 2–8 player slots (`Human`, `AI` [`easy` / `normal` / `archmage`], `Remote`), Match Schemes in `localStorage`, live Canvas map preview, `#room=ARC-XXXX` invite links, and WebRTC DataChannel signaling via [p2pRoom.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/network/p2pRoom.ts).
3. **Playable Phase 1 2D Arena Prototype**
   - [matchEngine.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/matchEngine.ts): Turn-based 2D Canvas engine with wind, Familiar Lv 1–5 `-20 HP` empowerment, Level 3 5-cast in-match unlock, Turn 10+ Armageddon, minimap, and basic towers/minions/hazards.
   - [terrain.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/terrain.ts): Destructible `Uint8Array` + Canvas mask (`carveCircle`, `carveFissure`, `addTerrainCircle`, `addTerrainRect`) across 12 initial palettes.
   - [spellCombat.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/spellCombat.ts): Regex-parsed stats + 16 combat archetypes + ~20 signature overrides.
   - [botAI.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/botAI.ts): Basic ballistic trajectory search + target selection.

---

### Non-Negotiable Engineering & Design Constraints

1. **Deterministic Fixed-Timestep Simulation:** All match logic must run on a strict `1/60s` (`16.667 ms`) fixed-step accumulator with zero unseeded `Math.random()` calls inside simulation or AI (replacing existing `Math.random()` entity IDs and bot scatter in `matchEngine.ts` and `botAI.ts` with seeded PRNG calls). Same seed + same ordered input log = bit-identical outcome across P2P peers and Replays.
2. **Public GitHub Pages IP Safety:** Never extract, bundle, or redistribute Unity binaries, `.arcmap` binary blobs, `.arcreplay` binaries, or proprietary audio/sprites from Steam's `Arcanists` folder. Continue shipping procedural Canvas/SVG artwork, Web Audio synthesis/custom SFX, and the existing wiki spell icons (`public/icons/`).
3. **UI & Resolution Discipline:** Preserve the authentic *Arcanists* dark-indigo beveled frames, charcoal info box, fiery-orange `Cinzel`/`Pirata One` headers, emerald/crimson HUD accents, and `1920×1080` single-screen ergonomics (never introduce generic SaaS dashboard widgets).
4. **Core Rules Invariant:** `Arcane Gate` (`arcane-gate`) remains permanently locked in Slot 1 across Builder, Presets, and Match initialization.

---

### Phase Dependency Graph

```mermaid
flowchart LR
  P1["Phase 1: Builder, Lobby & Playable Arena (Done)"] --> P2["Phase 2: Physics, Aiming & Turn Loop"]
  P2 --> P3["Phase 3: Controllable Minions, Mounts & Towers"]
  P3 --> P4["Phase 4: 17 Books / 230 Spells & Damage Matrix"]
  P2 --> P5["Phase 5: 17 Maps, Parallax Art, Outfits & Web Audio"]
  P4 --> P6["Phase 6: Full Match Options, AI v2, Replays & Wands"]
  P5 --> P6
  P6 --> P7["Phase 7: Lockstep Sync, Spectators & Ranked Backend"]
```

---

### Master Roadmap Summary Table

| Phase | Core Focus | Biggest Authentic Gap Addressed | Complexity | Key Modules Created / Refactored | Playable Milestone |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Phase 2** | Physics, Aiming, Controls & Free-Action Turn Loop | Variable `dt`, power slider UI, missing `Alt`-extend, missing 2-stage Arrows, inaccurate Zero Shield / Countdown | Medium-High | `src/engine/physics.ts`, `src/engine/aiming.ts`, `src/engine/matchEngine.ts`, `src/components/MatchArena.tsx` | Responsive hold-LMB charging, `Backspace`/`Enter` High & Long Jumps, `Alt`-extended casts, true Turn 1 Zero Shield, deterministic 60 Hz sim |
| **Phase 3** | Controllable Minions, Mounts, Laddering & Towers | AI-only auto-hopping minions, tower overflow damage leak, missing Mounts & Tower entry/exit | High | `src/engine/minionCatalog.ts`, `src/engine/towerMechanics.ts`, `src/components/MatchArena.tsx` | Full `C`/`N` minion control with 1–4 minion spells, Pegasus flying mounts, Ladder/Aura stacking, zero-overflow Towers, Arcane Tower gating |
| **Phase 4** | Complete 17 Books, 230 Spells & Elemental Matrix | Regex stats parser, 16 generic archetypes missing per-book signature mechanics | Very High | `src/data/spellsData.json` (`v3.0.0`), `src/engine/books/*.ts`, `src/engine/damageMatrix.ts` | Authentic gameplay for every single book (Cogs `Redo`, Cosmos gravity wells, Illusion clones, Nature Vine Bridge, Underdark zombies, etc.) |
| **Phase 5** | 17 Authentic Maps, Parallax Art, Outfits & Audio | Only 12 generic blob maps, no character customization, silent match arena | Medium-High | `src/engine/mapGenerators/*.ts`, `src/components/CharacterCreationScreen.tsx`, `src/audio/soundEngine.ts` | All 17 iconic arenas with layered parallax & destructible props, Wizard Outfit Customizer, synthesized spell SFX & volume/keybind settings |
| **Phase 6** | Full Match Options, AI v2, Replays & Progression | Missing `NTPS`, `Watchtower`, `Arcane Monster`, `Elementals 0-5`, `Original Spells Only`, bans, and Replays | Medium-High | `src/engine/botAI.ts`, `src/engine/replay.ts`, `src/components/ReplayViewer.tsx`, `src/components/MatchSetupScreen.tsx` | Every classic match mode & Armageddon working, minion-smart Archmage AI, `.arcreplay.json` recorder/player, Wands/Quests tracking |
| **Phase 7** | Desync-Free Sync, Spectators & Ranked Lobby | Optimistic P2P without state hashes, no Spectators or host-drop recovery, local-only Arcade City lobby | High | `src/network/lockstepSync.ts`, `src/network/p2pRoom.ts`, optional PartyKit/Durable Objects worker | Hash-verified P2P matches with automatic state resync, live Spectator seats, optional Rated Queue (ELO) & public Arcane City server browser |

---

## Phase 2: Authentic Physics, Aiming, Controls & Free-Action Turn Loop

### 1. Authentic *Arcanists* Mechanics Reference

- **Movement & Dual Jump System:**
  - **Horizontal Walk:** `Z`/`X` (original FunOrb/Arcanists defaults) plus `A`/`D` and `Left`/`Right` Arrows; terrain slope hugging along surface normals (up to steep ~60° climbs) and proper overhead ceiling clamping instead of walking through overhang lips.
  - **High Jump (`Backspace` or `Shift`):** Primarily vertical leap for scaling cliffs/escaping craters; if the caster is **Flying**, moves **straight upward**. Pressing any jump key while inside a **Tower** exits the tower cleanly.
  - **Long Jump (`Enter` or `Ctrl`):** Low-arc forward bounding leap along facing direction; if **Flying**, moves **straight downward**. Required to cleanly **dismount** a flying Mount without immediately landing back on its head.
  - **Unit & Camera Hotkeys:** `C` / `N` cycles active controllable units (Arcanist → Minion 1..N) during your turn, or centers camera on the active unit during opponents' turns; arrow keys / edge drag / `Q`/`E` pan freely with one-key recenter.
- **Aiming, Power Charge & Spell-Type Trajectories:**
  - **Hold-LMB Charge + RMB Cancel:** Selecting a spell enters aim mode; moving the mouse sets angle (with a subtle trajectory preview / last-shot ghost marker); **holding Left Mouse Button** fills a circular/arc power gauge around the wizard, firing on release; **Right-Clicking** while holding cancels the shot safely without ending the turn.
  - **`Alt`-Extend Mechanic:** Holding `Alt` pushes the spell spawn origin outward along the aim vector so players can thread projectiles through thin terrain walls, clear nearby friendly minions, or angle *Arcane Flash* over a ledge to sink opponents.
  - **Ball Spells:** Parabolic arc affected by gravity and (when enabled) wind; detonate on first impact with terrain, unit, or tower. **Water Ball** exception: first impact on the waterline spawns **12 bouncing water droplets** instead of vanishing.
  - **Bomb Spells:** Bounce off terrain normals using elasticity damping rather than hard-coded vertical reversal; configurable **1–5 second fuse** (`1`–`5` hotkeys before throwing, default 5s); throwing at very low/zero power onto an adjacent unit sticks/rests against them (e.g., *Shock Bomb* stick trick).
  - **Arrow Spells (Two-Stage Homing):** Click/mark target first, then hold-LMB to fire. Follows authentic 3-stage flight: (1) initial parabolic launch → (2) curved circular turn arc toward target (~20 wizard widths turn diameter for standard arrows like *Fire Arrow*; **~3 wizard widths** "turn on a dime" for *Arcane Arrow*) → (3) straight lock-on sprint. If it misses, it loops back for several decaying passes before reverting to gravity fall.
  - **Bolt Spells:** Fixed muzzle velocity aimed by cursor direction; fires a rapid sequence (~10 rapid bolts for standard bolts like *Storm Bolt* / *Napalm* / *Pebble Shot*). Knockback pushes targets *during* the volley; **point-blank self-damage safeguard** aborts the remaining shots if a bolt explodes in your own face.
  - **Melee Spells:** Short-radius swing/burst (*Blood Lust*, *Ferocious Strike*) affecting nearby terrain/units cleanly.
- **Turn Structure, Free Actions & Timers:**
  - **Free Actions vs Turn-Ending Casts:** Familiar leveling (`-20 HP`), cycling/moving/casting with owned **Minions**, exiting a **Tower**, and using marked `freeAction` spells (*Stepping Stone*, *Little Devil*, *FTT* Turn-0 *Arcane Gate*, Bear/mount utility) **do not end the caster's turn** — though certain summons restrict minion action on the spawn turn unless specified.
  - **Countdown (Chess-Clock Bank) + Delay:** Optional reserve time bank (`Countdown`: e.g., 60s–300s bank) that only drains after the per-turn base timer (`Time`: 7s–90s) expires, paired with an optional turn-start **Delay** grace buffer before movement/firing unlocks.
  - **60-Turn Draw Rule:** Hoverable turn counter tracking progress toward the hard **Turn 60 automatic Draw**.
  - **Authentic Modifiers:**
    - **Zero Shield (`zeroShield`):** Prevents casting **any offensive/damaging spell on Turn 1** (so Turn 1 is positioning/towers/shields/familiars, preventing Turn 1 *Arcane Flash* cheese). If combined with **FTT**, Turn 0 is teleporting to shore and Turn 1 enforces Zero Shield.
    - **No Movement (`noMovement`):** Allows normal walking/jumping during **Turn 1**, then locks all manual walking/jumping for the remainder of the match (mobility spells only).
    - **Wind Toggle (`windEnabled`):** Wind is **optional** in *Arcanists 2* rather than forced in every match.

### 2. Current Phase 1 Gaps in Code

- [matchEngine.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/matchEngine.ts):
  - `stepFrame(dtSeconds)` uses variable `dt` directly for turn timer while physics steps once per `requestAnimationFrame` callback—60 Hz vs 144 Hz monitors run physics at **2.4× different speeds** and projectile trajectories vary with frame jitter.
  - Uses `Math.random()` inside log/projectile/minion/tower ID generation and `botAI.ts` jitter—breaking seeded determinism.
  - `zeroShield` (lines 160 & 180) currently gives `+35 shield` instead of enforcing a Turn-1 offensive spell lock.
  - `noMovement` (line 274) currently blocks Turn-1 movement as well instead of locking after Turn 1.
  - Homing arrows steer via naive linear attraction every frame instead of 2-stage target marking + 3-stage turn-circle flight.
  - Bomb bounce (lines 909–913) uses flat `p.vy = -Math.abs(p.vy) * 0.58` rather than terrain pixel surface-normal reflection (`I - 2(I·N)N`).
- [MatchArena.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/MatchArena.tsx):
  - Replaces authentic hold-LMB power charging + RMB cancel with a React range `<input type="range">` slider (line 58) and instant click-to-fire.
  - Keys are hardcoded (`A`/`D`/`W`/`Space`) without `Z`/`X`, `Backspace` (High Jump), `Enter` (Long Jump), `Alt` extend, `1`–`5` bomb fuse keys, or `C`/`N` cycling.

### 3. Concrete Deliverables & Architecture

- **New [src/engine/physics.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/physics.ts):**
  - `FIXED_DT = 1 / 60` fixed-timestep accumulator inside `MatchEngine` (`stepAccumulated(dt)`).
  - Pixel-neighborhood surface normal sampler (`estimateTerrainNormal(mask, x, y, radius=3)`) for smooth slope walking and physically accurate Bomb reflection + rock-sliding.
  - Quantized deterministic math helpers (`roundFix(n)`) and zero `Math.random()` in `engine/`.
- **New [src/engine/aiming.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/aiming.ts):**
  - State machine: `'idle' | 'select-arrow-target' | 'charging-power' | 'placing-targeted'`.
  - Support for Hold-LMB power ramp (`0–100%`), RMB cancel, `Alt` origin-extend ray check, last-shot angle/power reticle memory, and sequential multi-shot Bolt emitter queue inside `MatchEngine`.
- **Refactor [src/engine/matchEngine.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/matchEngine.ts) & [src/components/MatchArena.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/MatchArena.tsx):**
  - Replace slider firing with direct Canvas LMB-hold gauge, reticle, last-shot indicator, Turn 60 counter, Countdown time bank UI, and `Z`/`X`/`Backspace`/`Enter`/`Alt`/`1–5`/`C`/`N` keybindings.
  - Fix `Zero Shield`, `No Movement`, `Delay`, and `Free Action` spell turn behavior.

### 4. Acceptance Criteria & Verification

- [ ] Simulation runs at identical speed on 60 Hz, 120 Hz, and 144 Hz displays; running the same seeded turn inputs twice produces identical unit coordinates and HP values.
- [ ] Hold-LMB charges smooth power gauge around the wizard, fires on release, cancels cleanly on Right-Click, and remembers previous shot angle/power ghost line.
- [ ] `Alt`-extended casts visibly shift projectile spawn forward, allowing thin-wall pierce shots; bombs reflect off angled walls via surface normals; `Water Ball` bounces 12 droplets off water.
- [ ] Arrows prompt target selection, trace the 3-stage turn curve (`Arcane Arrow` tight turn vs `Fire Arrow` wide turn), and Bolts fire sequential timed shots that halt on point-blank self-hit.
- [ ] `Zero Shield` blocks offensive spells on Turn 1 without crashing AI/human turns; `No Movement` allows walking only on Turn 1.

---

## Phase 3: Controllable Minions, Mounts, Laddering & Authentic Tower Mechanics

### 1. Authentic *Arcanists* Mechanics Reference

- **Direct Minion Control & Hotbars:**
  - Press `C`/`N` (or click unit portraits in the HUD) to switch active control between your Arcanist and any of your living minions during your turn.
  - **Minion Slot Limit:** Base cap of **5 active minions**; Arcane Familiar (`Unstable Portal`) raises the cap at Lv 1 / Lv 3 / Lv 5 (up to **7 minion slots**). Summon spells fail or respect cap rules when full.
  - **Minion Spell Bars (1–4 Abilities):** Each minion type has unique movement/jump physics plus its own authentic move set, some consuming ammo from the owner's spellbook and some unlocked/enhanced by Familiar Level:
    - *Imp / Little Devil:* Self-Destruct (`Arcane` damage, affects owner if adjacent), movement/jump; explodes on death or *Imp Destruction*; healed by Arcane damage.
    - *Paladin:* Melee *Sunder* / heavy strike; *Castle* synergy; high armor.
    - *Pegasus / Dragons / Storm Spirit / Sylph:* True controllable flight; mountable by owner/allied units; Dragon breath attacks (*Flame Dragon* flame breath, *Frost Dragon* snow breath + heals on Snow, *Storm Dragon* storm breath + Storm immunity).
    - *Gargoyle / Swamp Monster / Earth Golem / Dark Knight / Yeti / Elf / Dwarf / Water Lord / Drone / Vampire / Wolf / Bear / Boar / Tiger / Goblin / Reindeer / Clockwork Bomb:* Unique HP, mobility, elemental immunities, and special abilities (*Dwarf* terrain tunneling, *Elf* 13-arrow *Flurry* at Fungus Lv5, *Drone* *Drone Strike* at Gravitation Lv5, *Reindeer* *Santa's Magic* at Ho! Ho! Ho! Lv5).
- **The 4 Official Minion Classifications:**
  1. **Arcane Minions:** Immune to zombification (*Imps*, *Water Lords*, *Steam Dragons*, *Swarms*, *Storm Spirits*, *Rock Golems*, etc.); Book of Arcane minions heal from Arcane damage.
  2. **Living Minions:** Standard creatures (*Pixies*, *Paladins*, *Pegasi*, *Elves*, *Wolves*, *Monkeys*, etc.) — if killed by **Death damage**, they convert into **Undead Zombies** under the attacker's control!
  3. **Undead Minions:** Take **5 damage at the start of their controller's turn**, are **healed by Death damage** (immune to hostile re-zombification), and take **2× damage from Light** (*Overlight* + *Sphere of Healing* / *Thanksgiving Dinner*).
  4. **Soulless Minions:** Can be healed/drained normally, but cannot be zombified by Death damage.
- **Laddering & Aura Stacking:**
  - Units (wizards and minions) have solid entity-top collision boxes so wizards/minions can **stand on top of flying or grounded allies/enemies**.
  - **Laddering:** Step onto a flying *Pegasus* / *Storm Spirit* / *Dragon*, cycle to the minion (`C`/`N`), fly upward/sideways to carry or drop the rider (e.g., laddering a *Dark Knight* into Charge range or riding a *Storm Spirit* to map edges).
  - **Aura Stacking:** Stacking multiple units vertically causes intersecting auras (*Aura of Decay*, *Lich*, *Swarm*, *Den of Darkness*) to trigger per overlapped aura instance on the bottom target.
- **Mounting & Dismounting Rules:**
  - Moving an Arcanist or eligible minion into contact with a friendly **Mount** attaches them (`mountedOnId`).
  - Moving/flying requires selecting the **Mount**; incoming AoE hits strike **both** rider and mount independently (effectively **2× total team threat**); high knockback forces forcibly unseat the rider; **Long Jump** (`Enter`/`Ctrl`) dismounts sideways safely while **High Jump** lands right back on the mount.
- **Authentic Tower Mechanics:**
  - **Placement Validation:** Casting any Tower fails cleanly (refunding/not consuming turn) if its footprint overlaps another wizard, minion, or living *Forest Seed*.
  - **Combined Health Display & Zero Overflow Damage:** UI displays `Wizard HP + Tower HP` (only standard way to show `>250 HP` aside from Arcane Monster / Illusion Elementals). Incoming hits deplete **Tower HP first**; if a single hit deals `80` damage to a `20 HP` Tower, the tower shatters and **0 overflow damage carries over to the Wizard**!
  - **Exit & Physical Behavior:** Any jump exits the tower; towers block movement/projectiles physically; **Pebbles** (*Pebble Shot*, *Scatter Rock*, *Meteor*, *Fissure*) deal **2× damage to towers**.
  - **Unique Tower Behaviors:**
    - *Arcane Tower:* Teleports **WITH** the wizard on *Arcane Gate*; heals from Arcane damage (starts 25 / 50 / 75 HP based on *Unstable Portal* Lv).
    - *Clock Tower:* Can **roll left/right** on terrain and is **immune to Quake**.
    - *Floating Castle:* Rises straight **upward** into the sky until stopped by overhead terrain or top map boundary.
    - *Ice Castle:* Heals from Snow damage (*Snowball*, *Blizzard*, *Frost Giant* cloud).
    - *Den of Darkness:* Self-heals + projects *Aura of Decay* around itself.
    - *Castle of Light*, *Tree House*, *Sand Castle*, *Fortress*, *Watchtower* (spawns opponents at match start, crumbles at end of owner's Turn 1 dealing AoE damage & knockback).

### 2. Current Phase 1 Gaps in Code

- [matchEngine.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/matchEngine.ts):
  - Minions have no player control, no abilities bar, no minion slot cap, no Living/Undead/Arcane/Soulless tags/conversion, and only auto-hop toward enemies at turn start (lines 1312–1327).
  - No unit-on-unit standing collision (`Laddering` / `Aura Stacking` impossible).
  - Mounting only sets `w.flying = true; w.mountedName = ...` as a fake string flag (lines 719–722) with zero mount-entity link, shared movement, double-hit exposure, or Long-Jump dismount.
  - `damageWizard` (lines 1178–1183) carries overflow damage straight into the wizard (`dmg -= absorbed`) — violating the core **Zero Overflow Damage** rule of *Arcanists* towers!
  - Missing tower overlap checks, Jump-to-Exit, Arcane Tower riding *Arcane Gate*, Clock Tower rolling, Floating Castle ascent, and 2× Pebble damage (currently `1.4x` for `'stone'`).

### 3. Concrete Deliverables & Architecture

- **New [src/engine/minionCatalog.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/minionCatalog.ts):** Structured definitions for every summonable creature (~35 creatures across 17 books + `Monkey`/`Snowman`), specifying `classification: 'arcane' | 'living' | 'undead' | 'soulless'`, `hp`, `radius`, `jumpHeight`, `speed`, `canFly`, `mountable`, `immunities`, `healedBy`, and `abilities[]` (up to 4 minion skills).
- **New [src/engine/towerMechanics.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/towerMechanics.ts):** Placement overlap validator, tower entity definitions (9 spell towers + `Watchtower`), per-turn healing/rolling/floating tick, zero-overflow damage interceptor, and Arcane Gate co-teleport hook.
- **Refactor [src/types/match.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/types/match.ts) & [src/components/MatchArena.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/MatchArena.tsx):**
  - Replace hardcoded minion loop with `selectedUnitId` (`wizard` or `minion` ID), `C`/`N` switcher, minion hotbar HUD when a minion is active, and minion cap indicator (`3 / 5 Minions`).

### 4. Acceptance Criteria & Verification

- [ ] Pressing `C`/`N` cycles cleanly between the Arcanist and owned minions; moving a minion moves only that minion and opens its 1–4 skill hotbar.
- [ ] Walking onto a friendly *Pegasus* / *Dragon* mounts it; Long Jump dismounts safely while High Jump re-lands on top; heavy explosions knock the rider free.
- [ ] Standing on a flying minion (`Laddering`) raises the unit smoothly as the minion flies upward/sideways.
- [ ] Killing a Living minion (e.g., *Elf*, *Paladin*) with *Aura of Decay* / *Raise Dead* converts it into a controllable Undead minion (`-5 HP/turn`, `2× Light` weakness, `Death` heals); Arcane minions resist conversion.
- [ ] Single `100` dmg hit onto a `30 HP` Tower destroys the Tower with **0 dmg spillover** to the sheltered Wizard; jumping exits the Tower; *Arcane Tower* teleports along with *Arcane Gate*; *Clock Tower* rolls & ignores *Quake*; *Floating Castle* floats upward.

---

## Phase 4: Complete 17-Book / 230-Spell Mechanics, Damage Matrix & Familiar Fidelity

### 1. Authentic *Arcanists* Mechanics Reference

- **Official 8-Type Elemental & Special Interaction Matrix:**

| Damage / Element Type | Core Signature Spells | Authentic In-Game Interaction Rules |
| :--- | :--- | :--- |
| **Arcane** | *Arcane Arrows*, *Arcane Bomb*, *Imp Self-Destruct*, *Arcane Glyph*, *Arcane Sigil*, *Arcane Flash* | **Does NOT hurt the caster** (except *Imp Self-Destruct*); **heals** Imps, *Arcane Towers*, and *Arcane Monsters*. |
| **Pebbles** | *Pebble Shot*, *Scatter Rock*, *Meteor*, *Fissure* | Deals **2× damage to all Towers**. |
| **Storm** | *Thunder Shock*, *Chain Lightning*, *Conductor Rod*, *Shock Bomb*, *Storm Shield*, *Storm*, *Storm Dragon Breath* | **Cyclops** and **Storm Dragons** are **completely immune**. |
| **Snow** | *Snowball*, *Blizzard*, *Frost Giant* Cloud | **Heals** *Frost Giants*, *Sylphs*, *Frost Dragons*, *Ice Castles*, and *Snow Globes*. |
| **Death** | *Aura of Decay*, *Raise Dead*, *Death Bomb* aura, *Lich* aura, *Den of Darkness* aura | **Zombifies** killed Living minions into attacker's Undead; **heals** Undead minions and *Liches*; cannot convert *Arcane* or *Soulless* minions. |
| **Light** | *Sky Ray*, *Shining Bolt*, *Rising Star*, *Sphere of Healing*\*, *Thanksgiving Dinner*\* | Deals **2× damage** to Undead minions & *Liches*. Kills block **Soul Jar** revival! \*(*Sphere of Healing* heals +25 HP to living, deals 50 dmg + heavy KB to Undead; *Thanksgiving Dinner* heals +50 HP, deals 100 dmg to Undead). |
| **Water (Fresh)** | *Water Ball*, *Deluge*, *English Summer*, *Hydration* | Reduced/blocked by **Seahorse Familiar** (`Lv 3`: immune to *Deluge* & *English Summer*; `Lv 5`: 100% immune to all Water spells). *Note: *Maelstrom* & *Ocean's Fury* are salt water = Normal dmg!* |
| **Blood** | *Flesh Wound*, all damaging Blood spells (while *Lifeless* Familiar is active) | Deals initial cast damage + **bleed DoT**; bleed effect is **cleansed by jumping into/touching water**. |

- **Universal Personal Buff, Shield & Dispel Rules:**
  - Entering **Sanctuary** aura (*Nature* Lv 3) strips/cancels all active Personal spells **except** *Lichdom*, *Shining Power*, and *Arcane Energiser*.
  - Touching **Water** or leaving the horizontal arena borders strips all shields **except** *Static Shield* (*Book of Cogs*).

- **Complete 17-Book Signature Mechanics & Familiar Matrix (`Lv 1`–`Lv 5`):**

| # | Book | Familiar (`-20 HP/Lv`) | Unique In-Engine Mechanics & Familiar Lv 1–5 Scaling Required |
| :--- | :--- | :--- | :--- |
| 1 | **Arcane** | **Unstable Portal** | `+1 max minion` at Lv 1/3/5 (`5→7`). Unlocks *Little Devil* (free cast Lv 1) & *Arcane Mist* (Lv 2). Two-way **Arcane Portals** pass projectiles, spells & small minions! **Glyph/Sigil** traps heal caster's Arcane Tower / detonate on enemies. Lv 3/5 boost Arcane Tower start HP (`50/75`); Lv 5 makes *Arcane Energiser* permanent (`+5` Arcane dmg & immunity boost). |
| 2 | **Flame** | **Harpy** | `+10% Flame dmg/Lv` (`+50%` at Lv 5), larger crater/blast radius, `+1` extra projectile on *Rain of Fire*, *Rain of Arrows*, *Napalm*. *Flame Shield* immune to fire/burns nearby, *Napalm* sticky burning clusters, Lv 5 unlocks *Fire Wave* & *Meteor Shower*. |
| 3 | **Stone** | **Pet Rock** | Flat `-1 dmg/hit` reduction per level (up to `-5/hit`, huge counter to 10-hit Bolts!) for caster & minions. Unlocks *Rock Slab* placement & *Stone Shield* (`Lv 5` unlocks `2×` familiar spells + *Quake* Tower devastation). Pebble `2×` vs Towers. |
| 4 | **Storm** | **Storm Cloud** | Amplifies Thunder/Bolt strikes per level. **Conductor Rod** sticks to terrain/units & attracts/chains lightning strikes. *Wind Shield* deflects projectiles back (`Lv 5` grants 7-charge upgrade + permanent *Flight* until hit). *Chain Lightning* arcs sequentially across closest units. |
| 5 | **Frost** | **Frost Sprite** | Freeze water into solid ice bridges/platforms (Lv 5 lowers HP cost to **1 HP**); *Chill/Freeze* status restricts jump/aim; *Ice Shield* gains `+5` charges at Lv 5; **Snow terrain glaze** makes units slide; Snow spells heal *Frost Giant/Sylph/Dragon/Ice Castle*. |
| 6 | **Underdark** | **Soul Jar** | Stationary phylactery placed at upgrade spot — revives caster at `20 HP/Lv` (`100 HP` at Lv 5) unless slain by **Light** damage. *Lichdom* (`Arcane` + `Underdark` only, healed by Death, `2×` Light dmg, Death aura), *Raise Dead*, *Dark Defences* (absorbs/transfers damage), *Swallowing Pit* terrain chasm. Lv 5 maximizes *Aura of Decay* & unlocks *Death Bomb* / *Soul Siphon*. |
| 7 | **Overlight** | **Cherub** | `+1 Shield/charge` per turn up to `50`; `+2 dmg/Lv` on *Shining Bolt*, `+5 dmg/Lv` on *Sunder*; Lv 5 gives *Rising Star* (moving overhead radiant beacon) a 5-turn cooldown + unlocks Familiar spells. *Shining Power* infinite winged flight. |
| 8 | **Nature** | **Fungus** | *Vine Bridge* freehand/two-point bridge drawing across gaps! *Sanctuary* buff-purging bubble; *Forest Seed* grows blocking tree/fruit; *Man-Trap* jaws stun/trap units; *Vine Whip* grapple pull. Lv 5 upgrades Elf's *Flurry* to **13 arrows (`260 dmg`)** & unlocks *Forest Seed* familiar bonus. |
| 9 | **Seas** | **Seahorse** | Fresh-water resistance scaling (`Lv 3` immune to *Deluge* / *English Summer*; `Lv 5` 100% Water spell immunity). *Brine* puddles, *Water Ball* 12-drop skip, *Kraken* tentacles rising from waterline, *Ocean's Fury* tidal surge & *Maelstrom* salt-water vortex. |
| 10 | **Cogs** | **Timepiece** | Grants extra turn seconds (`+1–6s` per level or Turn Time / 5); unlocks *Time Dilation* (+1 charge/Lv). *Static Shield* survives water & **freezes passing enemy projectiles mid-air**! *Recall Device* beacon warp; *Calling Bell* minion buff; **Redo** restores full arena turn-start snapshot (terrain, units, HP, cooldowns); Lv 5 cuts *Cog Fall* CD to 3t & forces 1-turn *Clockwork Bomb* fuse. |
| 11 | **Seasons** | **Tranquility** | Cycles active **Arena Season** (*Spring* / *Summer* / *Autumn* / *Winter*), altering wind/precipitation/regen. Summons **Bees** (*Life Dew* nectar collection & swarm attacks). Lv 5 empowers & unlocks all Four Seasons' exclusive weather spells. |
| 12 | **Illusion** | **Allusion** | **Duplication** creates real AI/controllable decoys (`Lv 5`: 75% HP & zero limit); **Vortex** warps projectile trajectories mid-flight! *Color Spray* knockback cone, *Apparition* stealth/phantom cast, *The Ol' Swaparoo* position exchange, *Floating Castle* ascending tower. |
| 13 | **Blood** | **Lifeless** | Blood spells inflict **Bleed DoT** (cleansed in water) & consume caster HP instead of normal cooldowns; *Blood Bank* stores/withdraws HP; *Dark Totem* siphons all units; *Hemogoblin*; *Resurrection* revives dead ally/minion; Lv 5 unlocks *Blood Pact*, cuts *Barrage of Bones* CD & boosts Blood Shield/siphon. |
| 14 | **Wilds (Druidism)** | **Raven** | `+15%/Lv` (`+75%` at Lv 5) cast & summon range; `+10 HP` to all summoned beasts at Lv 5. *Bear Form* transforms Arcanist into heavy melee bruiser (*Claw*, *Roar*, *Leap*, *Charge*); *Will-o'-the-Wisp* homing trap; *Healing Spores* aura; *Compete!* beast taunt/clashes. |
| 15 | **Cosmos** | **Gravitation** | Real two-way **Wormhole** portals teleporting both wizards & projectiles! **Gravity Well / Black Hole** exerts continuous `G * m / r²` orbital pull bending enemy projectiles mid-flight! *Abduction* beam swap; *Supernova* collapse; *Drone* gains *Drone Strike* (`15` dmg bolt) at Lv 5. |
| 16 | **Sands** | **Crab** | *Monolith* tall stone obelisk crush; *Pyramid* protective desert tomb; *Sandbag* destructible cover drop; *Sands of Time* timer steal/hazard; **Sand Trap** invisible enemy-only stun trap (`15 dmg`, ends turn when stepped on, unlocked at Lv 5). |
| 17 | **Holiday** | **Ho! Ho! Ho!** | **Presents!** drops gift crates granting random spells (or traps); *Thanksgiving Dinner* heals `+50 HP` / nukes Undead `100 dmg`; *Snow Globe* terrain snow dome (healed by Snow!); *Santa Form*; *Reindeer* gains *Santa's Magic* (teleport caster/unit across map) at Lv 5. |

### 2. Current Phase 1 Gaps in Code

- [spellCombat.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/spellCombat.ts): Uses fragile regex parsing on `spell.damage` / `spell.healing` / `spell.charges` strings (`parseNumericDamage` caps arbitrary values like `95` or `75`) and lumps 230 distinct spells into 16 generic archetypes with only ~20 hardcoded `if (id === ...)` checks.
- Missing dedicated per-spell state: two-way Portals/Wormholes, mid-flight Vortex/Black Hole/Wind Shield projectile manipulation, Static Shield frozen projectiles, terrain-glazing Ice, full-state `Redo` terrain/entity snapshots, Blood bleed status + water cleanse, Sanctuary buff purge, and Vine Bridge / Sandbag / Monolith custom geometry.

### 3. Concrete Deliverables & Architecture

- **Schema Upgrade — [spellsData.json](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/data/spellsData.json) (`v3.0.0`):**
  - Preserve existing display fields (`name`, `tier`, `icon`, `description`, `roles`, `tags`), and add a structured `combat` block to every spell (`kind`, `damageType`, `baseDamage`, `projectiles`, `blastRadius`, `knockback`, `fuseRange`, `charges`, `cooldown`, `freeAction`, `hpCost`, `rangeLimit`, `specialParams`).
- **New [src/engine/damageMatrix.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/damageMatrix.ts):**
  - Centralized resolver implementing the 8-Type Elemental Matrix (*Arcane* no self-dmg/heals Imps, *Pebbles* 2× towers, *Storm* immunities, *Snow* heals, *Death* zombify/heal Undead, *Light* 2× Undead & Soul Jar block, *Water* Seahorse scaling, *Blood* bleed DoT + water cleanse).
- **New Modular Registry — `src/engine/books/`:**
  - `src/engine/books/index.ts` dispatching custom hooks (`onCast`, `onProjectileTick`, `onImpact`, `onTurnStart`, `onEntityMove`) cleanly by `bookId` / `spellId` across 17 focused book modules (`arcane.ts` … `holiday.ts`), keeping `matchEngine.ts` lean and maintainable.
  - Full-arena Turn Snapshot stack (`Redo` actually restores carved terrain `Uint8Array`, HP, cooldowns, minions, and towers from the previous turn).

### 4. Acceptance Criteria & Verification

- [ ] **Automated 230-Spell Verification Suite (Vitest):** Headless test instantiating a 2-wizard match and casting every single spell ID (`230/230`) without uncaught exceptions, verifying expected HP, terrain delta, cooldown, charge consumption, or status effect.
- [ ] All 8 Elemental interactions verified by unit tests (e.g., *Sphere of Healing* heals Living `+25` & hits *Lich* for `50`; *Light* kill prevents Lv 5 *Soul Jar*; *Static Shield* freezes incoming *Fire Ball*; *Water* cleanses *Blood* bleed and strips *Protection Shield* but not *Static Shield*).
- [ ] *Redo* restores full map craters and unit states accurately; *Vine Bridge* draws walkable terrain between two clicks; *Arcane Portal* / *Wormhole* teleports a flying *Fire Ball* through to exit the linked portal!

---

## Phase 5: Authentic 17-Map Suite, Parallax Art, Character Creator & Web Audio

### 1. Authentic *Arcanists* Mechanics Reference

- **All 17 Official Maps + Map Dimensions + Default Armageddons:**

| # | Map Name | Canonical Dimensions & Terrain Character | Default Armageddon | Special Rules |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Grassy Hills** | Standard rolling green hills | **None** | Training / competitive (`7g`/`10g`) standard |
| 2 | **Giants' Mountains** | Steep jagged slopes & rugged peaks | **Volcano** | Volcano strength scales with active player's Familiar! |
| 3 | **Elven Isles** | Layered floating & bridged leafy islands | **Comet** | Multi-tier hiding pockets under bridges |
| 4 | **Goblin Caves** | Enclosed subterranean roof & cavern pillars | **Fissure** | Cavern ceiling blocks sky strikes |
| 5 | **Murky Swamp** | Boggy hollows, twisted roots, witches' huts | **Storm** | High static lightning strikes from above |
| 6 | **Graveyard** | Rolling tombstones, crypt mounds, eerie mist | **Rain of Chaos** | Chaotic green/violet bolt clusters |
| 7 | **Sky Castles** | Cloud platforms & marble sky ruins | **Sky Ray** | Shield-piercing vertical Light beams |
| 8 | **Mos Le'Harmless** | Tropical archipelago, palm islands | **Summon Monkeys** | Controllable low-jump monkeys throw thorn balls at owner (zombifiable!) |
| 9 | **Arcane Crystals** | **2× Width, 0.5× Height** flat crystalline ridges | **Arcane Arrows (Variant)** | Fires swarms of Arcane Arrows from **below waterline** (harmless to active turn caster!) |
| 10 | **Snowy Hills** | Winter Frost variant of Grassy Hills | **Presents!** | Drops random Gift Crates onto map |
| 11 | **Ocean Floor** | Coral spires, trenches, sunken seabed | **Rain of Clams & Brine** | High Brine water splashes & clam bombs |
| 12 | **Dark Fortress** | **Tallest & Narrowest** vertical citadel | **Rain of Fire** (or **Summon Dark Totem**) | Forces **Turn 0 FTT** (starts in water with free *Arcane Gate* to pick citadel perch!) |
| 13 | **Wasteland** | Scorched industrial ruins & acid pools | **Acid Rain** | Corrosive green rain dissolves upper crust |
| 14 | **Space Nexus** | Sci-fi orbital plates & glowing energy conduits | **Arcane Meteor** | Heavy high-knockback Arcane meteors |
| 15 | **Kharazi Jungle** | Dense multi-tier canopy platforms & vines | **Summon Wolf** | Spawns hostile/uncontrolled wolves |
| 16 | **Alien World** | Surreal bioluminescent floating pods | **Shooting Stars** | Angled cosmic star barrages |
| 17 | **Ghostly Halls** *(+ Desert bonus)* | Haunted gothic arches / Dunes | **Duplication** *(Flesh/Sand options)* | Spawns phantom clones |

  - **Authentic Armageddon Convergence:** Starting on `armageddonTurn` (default Turn 10), Armageddon fires progressively from **both outer edges converging inward** over turns so campers at the borders get pushed toward the center climax.
- **Character Creation & Outfit Studio:**
  - Original *Arcanists* features a dedicated **Character Creation** screen accessible from the Spell Selection bottom bar and Lobby (`Saved Outfit` preview pedestal in bottom-right of Lobby).
  - Customizable layers: **Hat** (Wizard Pointed, Hood, Crown, Horns, Pirate Hat, Santa Hat, Lich Skull, Halo, etc.), **Head / Face / Beard**, **Robe / Cloak**, **Left Hand & Right Hand Staves/Orbs/Books**, and **Primary / Secondary / Accent Colors**, persisted in `localStorage` and broadcast to P2P peers + drawn identically in Arena Canvas!
- **Visual Polish, Parallax & Audio:**
  - **Multi-Layer Parallax Sky & Destructible Landmarks:** Slow-drifting distant silhouettes (castles, volcanic calderas, galaxies, sunken ships), crisp grass/snow/moss/crystal top-crust edging, dynamic scorched crater borders on explosion carving, animated water/lava/acid surface ripples, and foreground destructible trees/tombstones/pillars.
  - **Animated Canvas Entities & VFX:** Walk cycles, jump poses, staff-raise casting poses, hovering Wings on *Flight*/*Shining Power*, shimmering aura rings for shields, glowing projectile tails, electric arcs, and radial explosion shockwaves.
  - **Web Audio Sound Engine & Settings:** Zero-dependency procedural Web Audio synthesizer + layered soundscape (charge hum, launch whoosh, explosion crunch by element, water splash, Lightning crackle, Teleport chime, turn-timer tick `<5s`, Victory fanfare), plus optional ambient theme toggle and an accessible **Settings Modal** (SFX/Music volume sliders, screen shake toggle, trajectory preview assist, custom keybinds).

### 2. Current Phase 1 Gaps in Code

- [terrain.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/terrain.ts): Uses uniform 2D Perlin-less overlapping ellipses (`blobs[]`) for 12 map styles—missing `Wasteland`, `Space Nexus`, `Kharazi Jungle`, `Alien World`, `Ghostly Halls`, `Ocean Floor`, `Snowy Hills`, and `Dark Fortress`, and uses uniform `1600×900` sizing instead of `Arcane Crystals` (`2× wide / 0.5× tall`) or `Dark Fortress` (tallest/narrowest).
- Character customization screen does not exist; Lobby right-rail has a blank placeholder aesthetic compared to the original `Saved Outfit` / `Character Creation` pedestal.
- Zero sound effects, volume controls, or keybind customization anywhere in the app.

### 3. Concrete Deliverables & Architecture

- **New `src/engine/mapGenerators/`:**
  - Dedicated geometry + landmark generators for all 17 canonical maps, supporting cave ceilings (`Goblin Caves`), vertical towers (`Dark Fortress`), wide flat crystalline arches (`Arcane Crystals`), and parallax sky drawers (`bg Far`, `bg Mid`, `foreground Water`).
  - Dynamic scorch-border pass around newly carved craters so terrain retains its dark outline (`#outlineColor`) cleanly after blasts!
- **New [src/components/CharacterCreationScreen.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/CharacterCreationScreen.tsx) & [src/utils/outfitRenderer.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/utils/outfitRenderer.ts):**
  - SVG / Canvas layered paper-doll wizard renderer reused across Character Creation, Lobby `Saved Outfit` pedestal, and live `MatchArena` (eliminating generic circles on the battlefield!).
- **New [src/audio/soundEngine.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/audio/soundEngine.ts) & [src/components/SettingsModal.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/SettingsModal.tsx):**
  - Web Audio SFX bank unlocked cleanly on first user gesture; Settings modal persisted to `localStorage`.

### 4. Acceptance Criteria & Verification

- [ ] All 17 maps generate distinct silhouettes, accurate default Armageddons converging from edges inward, and maintain outline/crust visual quality as craters are blasted away.
- [ ] `Arcane Crystals` renders `2×` wider / `0.5×` taller; `Dark Fortress` renders narrow & vertical with automatic Turn-0 FTT.
- [ ] Wizard outfits built in `Character Creation` persist in `localStorage`, appear in the Lobby bottom-right pedestal, sync across P2P room joins, and animate with hats/staves/robes inside `MatchArena`.
- [ ] Audio Settings mute/volume sliders and keybind overrides (`Z/X`, `Backspace`, `Enter`, etc.) work cleanly without console errors.

---

## Phase 6: Complete Game Options, Tactical AI v2, Replay System & Progression

### 1. Authentic *Arcanists* Mechanics Reference

- **100% Lobby & Game Options Parity (matching original Steam Game Options):**
  - **Access & Spectators:** `Who can join` (`Invite Only` / `Clan` / `Friends` / `Similar Rating` / `Open`), `Spectators` toggle + live observer count.
  - **Restrictions & Bans:** Per-book and per-spell ban picker in Match Setup (`Bans`), plus **Auto-Include Spells** slot (forces extra spell(s) like `Flame Wall` or `Portal` into every player's loadout).
  - **Advantage & Turn Rules:** `Shuffle Players`, `Mirror` (forces all players to copy Host's or chosen mirrored spellbook), **Arcane Monster** (`500 HP`, full Arcane book, boosted Arcane damage, heals from Arcane damage, Lv 4 Stone resistance, `100 HP` Imps, Familiar disabled), `FTT` (Turn 0 water spawn + free *Arcane Gate*), `NTPS` (secret spawn selection phase on designated half before Turn 1), `Zero Shield` (Turn 1 no offense), `Watchtower` (non-first players spawn in crumbling tower), `Countdown` & `Delay`.
  - **Extra Options & Modes:**
    - **Unique Random Spellbooks:** Each player gets a random book consisting of `Arcane Gate + 6 T1 + 7 T2 + 2 T3` (logged in match chat at start, with minions retaining full move sets).
    - **Choose Books:** Pre-match in-lobby draft/pick phase.
    - **Original Spells Only:** Legacy FunOrb balance ruleset & original 6-book restriction (`Arcane`, `Flame`, `Stone`, `Storm`, `Frost`, `Underdark`, `Overlight`, `Nature`, `Seas`, `Cogs`, `Seasons`, `Illusion` classic rules toggle).
    - **Dynamic Spellbooks / Sandbox / No Movement / No Familiar / Elementals (Lv 0–5):** `Elementals` adds an entire extra Familiar-capable elemental book at chosen starting level (`Lv 3` in rated).
    - **Game Modes:** `Free-For-All`, `Team Game`, `Multi-Controlled` (one player pilots multiple wizards — great for solo labbing/testing combos!), `Tournament`, plus community Quick Presets (**`7g`**, **`10g`**, **`Sino`** [Casino: random teams, random spells, random map, Turn 1 Volcano!]).
- **Replay System (`.arcreplay.json`):**
  - Modeled cleanly on Steam's `SavedData\SavedReplays` convention (`YYYY-MM-DD_30s_Grave_SD_2p_PlayerA_PlayerB.arcreplay.json`): stores only `settings`, `slots`, `seed`, and timestamped deterministic `TurnActionPacket[]` (`< 25 KB` per match!).
  - Built-in **Replay Viewer** (`ReplayViewer.tsx`) with Play/Pause, `0.5×` / `1×` / `2×` / `4×` speed, Jump to Turn `N`, free camera, and JSON Export/Import so friends can share crazy shots on Discord!
- **Tactical AI v2 (`Archmage` worthy opponent):**
  - Instead of shooting turn 1 Blind Balls at nearest target:
    - Evaluates **Terrain Ring-Out Kills** (aiming beside/under enemies near cliffs with *Water Ball* / *Arcane Flash* / *Bomb* instead of direct chest hits).
    - Uses **Pebble Shot / Scatter Rock / Quake** when enemy is sheltering in a Tower; shoots **Minions** cleanly via the `C`/`N` action queue before casting wizard spell; places **Portals / FTT spawns** on high-ground plateaus away from water; solves **2-Stage Homing Arrows** & bouncing Bombs via forward physics rollout; honors `Zero Shield` Turn 1 without wasting turns.
- **Player Progression, Wands, Daily Quests & Achievements:**
  - **17 Book Mastery / Wands Tracker**, **Prestige Ranks**, **Match Stats History** (damage dealt, accuracy, favorite book), **3 Rotating Daily Quests** (e.g., *"Win using Underdark Familiar"*, *"Deal 150 Light Damage"*), and **Achievements** saved in `localStorage` (syncable later in Phase 7).

### 2. Current Phase 1 Gaps in Code

- [types/match.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/types/match.ts) & [MatchSetupScreen.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/MatchSetupScreen.tsx): Missing `Mirror`, `Arcane Monster`, `NTPS`, `Watchtower`, `Delay`, `Choose Books`, `Original Spells Only`, `Dynamic Spellbooks`, `Wind`, `Bans`, `Auto-Include Spells`, `Multi-Controlled`, and `Tournament`. `Elementals` is boolean (`elementals5`) rather than `0–5` level selector.
- [botAI.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/botAI.ts): 188 lines; ignores towers, ignores minion actions, doesn't understand mounts/Aura Stack/Pebble 2×/FTT Turn 0, uses unseeded `Math.random()`.
- Zero Replay recording or playback.

### 3. Concrete Deliverables & Architecture

- **Extend [src/types/match.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/types/match.ts) & [src/components/MatchSetupScreen.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/MatchSetupScreen.tsx):** Full options grid matching the Steam layout, plus Ban Picker modal and `Auto-Include` spell selector.
- **New [src/engine/replay.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/replay.ts) & [src/components/ReplayViewer.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/ReplayViewer.tsx):** Deterministic replay recorder + `IndexedDB` library + interactive Match Replayer accessible from the Lobby!
- **Upgrade [src/engine/botAI.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/engine/botAI.ts):** Multi-step planner (`turnActions[]`: Upgrade Familiar → Minion micro → Wizard move/Gate → Cast Spell) scored via deterministic rollout evaluation.
- **New [src/utils/progression.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/utils/progression.ts):** Local Wands, XP, Prestige, Daily Quests, and Achievements tracker surfaced cleanly in the Lobby left-rail profile card & badges.

### 4. Acceptance Criteria & Verification

- [ ] Playing a match (`FTT` + `Watchtower` + `Zero Shield` + `Elementals Lv3`) executes Turn 0 teleport → Turn 1 Watchtower crumble & Zero Shield lock → full Elementals duel cleanly.
- [ ] Exporting a finished match as `.arcreplay.json` and reloading it in `ReplayViewer` reproduces the exact final HP, terrain craters, and winner frame-for-frame.
- [ ] `Multi-Controlled` mode allows a single local player to pit two custom spellbooks against each other for testing.
- [ ] `Archmage` AI successfully uses minions, breaks towers with Stone spells, teleports out of danger on FTT/low ground, and plays deterministically under a seeded match.

---

## Phase 7: Production Multiplayer, Desync-Free Sync, Spectators & Matchmaking

### 1. Authentic *Arcanists* Mechanics Reference

- **Desync-Free Lockstep + State Verification:**
  - Because destructible pixel terrain changes unpredictably on tiny floating-point drifts, peers **must** stay bit-synchronized every turn.
- **Spectators:**
  - Live joining of ongoing public/friend games (`Spectate` status button in Arcane City lobby) with read-only camera/unit cycling (`C`/`N`) and spectator chat toggle.
- **Arcane City Global Hub, Rated Queues & Social Systems:**
  - Public server-wide game list showing `Status` (`Join` / `Spectate` / `Playing`), `Owner`, `Players`, `Avg. Rating`, iconized `Options` summary, and `Time` elapsed.
  - **Rated Queue**, **Team Rated**, and **Unrated Lobby** buttons; ELO / Glicko-2 rating calculation; persistent `Friends`, `Ignore`, and `Clan` tabs; multi-channel chat filters (`Lobby`, `Game`, `Team`, `Private`, `Clan`, `Invites`).

### 2. Current Phase 1 Gaps in Code

- [p2pRoom.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/network/p2pRoom.ts):
  - Optimistic PeerJS relay broadcasts raw `MOVE_POS` (which can be jittered/out-of-order) and `CAST_SPELL` without frame indices, turn sequence numbers, or state hashes.
  - No host-migration or reconnect recovery if a player refreshes their browser tab.
  - No public room directory, Spectators, or Rated matchmaking (Lobby game table in [LobbyScreen.tsx](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/components/LobbyScreen.tsx) currently displays local AI templates + `#room=` joiner).

### 3. Two-Tier Multiplayer Implementation Plan

#### Tier A — Zero-Backend Static GitHub Pages Upgrades *(No Server Cost Required)*
1. **Hash-Verified Turn Lockstep ([src/network/lockstepSync.ts](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/src/network/lockstepSync.ts)):**
   - Replace ad-hoc `MOVE_POS` floats with fixed-frame **quantized input packets** (`turnNumber`, `frameTick`, `inputFlags`) + end-of-turn `FNV-1a` state checksum (hashing all wizard `(x, y, hp, shield)`, minion/tower arrays, and `terrain.solidMask` CRC).
   - If any peer reports a checksum mismatch, Host automatically streams a compressed state snapshot (`RLE` `solidMask` + JSON entities) so the peer snaps back in sync on the very next turn without disconnecting!
2. **Spectator & Reconnect Protocol:**
   - Support `role: 'player' | 'spectator'` in `JOIN_HELLO`; late-joining Spectators receive the `Replay` input log up to the current turn and fast-forward deterministically in `< 50 ms`!
   - Issue a `sessionToken` per player in `localStorage` so an accidentally refreshed tab reclaims its wizard slot automatically.
3. **Configurable ICE/TURN Relay Settings:** Allow optional custom metered TURN credentials in `SettingsModal` for strict symmetric NATs.

#### Tier B — Optional Lightweight Realtime Backend *(For Live Arcane City & Ranked)*
- **Recommended Stack:** **PartyKit / Cloudflare Durable Objects** (edge WebSocket rooms) + **Supabase / Postgres** (accounts, ELO/Wands, Clans, Friends, Replays).
- **Capabilities Unlocked:**
  - Real-time **Arcane City** public room directory (no manual `ARC-XXXX` codes needed for open games).
  - Server-hosted **Rated Queue** & **Team Rated** matchmaking with anti-cheat input validation and leaver handling.
  - Persistent global **Lobby / Game / Clan / Private** chat and account-synced Wands / Outfits / Grimoire Presets.

### 4. Acceptance Criteria & Verification

- [ ] Simulated 2-player online match logs `0` state checksum mismatches across a full 20-turn game with terrain destruction, minions, towers, and Armageddon.
- [ ] Injecting a deliberate artificial desync triggers automatic Host snapshot recovery within 1 turn without aborting the match.
- [ ] Joining a running P2P room as a **Spectator** replays history cleanly and watches live turns in real time with working camera follow & chat.

---

## Testing, Performance & Shipping Strategy

### Automated Test Architecture (`Vitest`)

Add `vitest` as a dev dependency (`npm run test`) focused on pure headless engine correctness (`jsdom` + Canvas mock for `TerrainEngine`):

1. **Determinism & Lockstep Suite:** Assert two `MatchEngine` instances given the same `seed` and `TurnActionPacket[]` produce byte-identical end-of-turn `FNV-1a` hashes across 30 turns.
2. **Rules & Loadout Invariants:** Verify `normalizeLoadout` keeps `arcane-gate` in Slot 1, Level 2 cascades, and all 20 presets pass strict validation.
3. **230-Spell & Elemental Smoke Suite:** Iterate every spell in `spellsData.json` and assert clean execution, ammo/cooldown decrement, and exact Light/Death/Pebble/Arcane/Water/Blood matrix math.
4. **Tower & Minion Mechanics Suite:** Assert Zero Overflow Damage, `C`/`N` control switching, Mount hit-splitting & Long Jump dismount, and Undead conversion.

### 1080p Canvas Performance Budget (`< 8 ms/frame` @ 60 FPS)

- **Dirty-Rect Terrain Masking:** Update offscreen terrain `CanvasRenderingContext2D` only inside the carved crater bounding box instead of redrawing the entire `1600×900` map per blast.
- **Object Pooling:** Reuse `ParticleEffect` and projectile trail arrays instead of allocating thousands of short-lived objects during *Meteor Shower* or *Napalm*.
- **Adaptive DPI Scaling:** Clamp Canvas backing store pixel ratio (`Math.min(window.devicePixelRatio, 2)`) while keeping UI crisp over high-FPS animations.

### Recommended Execution Cadence

Because [deploy.yml](file:///c:/Users/klear/Desktop/Gaming/Arcanist%20Spell%20Books/.github/workflows/deploy.yml) automatically publishes `main` to GitHub Pages cleanly, treat **each Phase (2 → 7)** as its own playable release milestone:
1. Build & test Phase N locally (`npm run test; npm run build` + `1920×1080` browser QA).
2. Commit & push to `main` so your friends can playtest each upgrade live on GitHub Pages right away while you iterate on the next phase.
