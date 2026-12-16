import type { Spell, Spellbook } from '../types/spells';
import type {
  DamageElement,
  ReplayEntry,
  ArenaSeason,
  EngineSoundEvent,
  FloatingText,
  HazardEntity,
  LobbyPlayerSlot,
  MatchLogEntry,
  MatchSettings,
  MatchUiSnapshot,
  MinionEntity,
  ParticleEffect,
  PortalEntity,
  ProjectileEntity,
  SyncStateSnapshot,
  TowerEntity,
  TrapEntity,
  TurnActionPacket,
  TurnChecksumInfo,
  VisualEffect,
  WizardEntity,
} from '../types/match';
import { createStatefulRng, randInt, randRange, type StatefulRng } from './prng';
import { decodeRleMask, encodeRleMask, hashEngineState } from './stateHash';
import {
  ARCANE_MONSTER_ARCANE_MULT,
  ARCANE_MONSTER_HP,
  ARCANE_MONSTER_IMP_HP,
  ARCANE_MONSTER_STONE_REDUCTION,
  arcaneMonsterLoadout,
  dynamicSwap,
  rollUniqueRandomLoadout,
  sanitizeLoadout,
} from './matchRules';
import { TerrainEngine } from './terrain';
import { drawParallaxBackdrop } from './mapGenerators';
import {
  ELEMENT_VFX,
  drawArcanistsAimOverlay,
  drawEnhancedParticles,
  drawHazardsPortalsTraps,
  drawLiquidPlane,
  drawMinionEntity,
  drawSpellProjectile,
  drawTowerEntity,
  drawVisualEffects,
  drawWizardAuras,
  drawWizardFamiliar,
  drawWizardOverheadHud,
} from './vfxRenderer';
import { DEFAULT_WIZARD_OUTFIT, drawWizardOutfit } from '../utils/outfitRenderer';
import { resolveSpellCombat, type SpellCombatConfig } from './spellCombat';
import {
  applyWaterCleanseAndShieldStrip,
  resolveWizardElementalDamage,
} from './damageMatrix';
import {
  dispatchBookCast,
  stepBookEntityTriggers,
  stepBookProjectileEffects,
  type BookEngineContext,
} from './books';
import {
  AIR_DRAG,
  FIXED_DT,
  GRAVITY,
  GROUND_DRAG,
  MAX_LAUNCH_SPEED,
  MAX_TURNS_DRAW,
  computeSpellOrigin,
  estimateTerrainNormal,
  reflectVelocity,
  roundFix,
  stepHorizontalWalk,
} from './physics';
import type { AimControllerState } from './aiming';
import {
  convertMinionToZombie,
  createMinionEntity,
  getMaxMinionCap,
  isMinionAbilityUnlocked,
} from './minionCatalog';
import {
  applyTowerDamage,
  createTowerEntity,
  findShelteringTower,
  rollClockTower,
  stepFloatingTower,
  teleportTowerWithWizard,
  validateTowerPlacement,
} from './towerMechanics';

export type AimOverlayState = AimControllerState;

interface PendingBoltVolley {
  volleyId: string;
  ownerId: string;
  originMinionId?: string;
  spellId: string;
  name: string;
  angleRad: number;
  altExtend: boolean;
  remaining: number;
  intervalFrames: number;
  timer: number;
  damage: number;
  blastRadius: number;
  knockback: number;
  element: ProjectileEntity['element'];
  pierceShield: boolean;
  isMud: boolean;
  raisesUndead: boolean;
  spawnsAura: boolean;
  spawnsNapalm: boolean;
  color: string;
}

const BOLT_MUZZLE_SPEED = 14.5;

export class MatchEngine {
  readonly settings: MatchSettings;
  readonly terrain: TerrainEngine;
  readonly spellById: Map<string, Spell>;
  readonly bookById: Map<string, Spellbook>;
  readonly combatById: Map<string, SpellCombatConfig>;
  private rngState: StatefulRng;
  private vfxRngState: StatefulRng;
  private rng: () => number;
  private vfxRng: () => number;
  private idSeq = 0;
  private accumulator = 0;
  private boltVolleys: PendingBoltVolley[] = [];
  private abortedVolleyIds = new Set<string>();
  private pendingFreeActionResolve = false;
  private moveInput: { dx: number; jump: 'none' | 'high' | 'long' } = { dx: 0, jump: 'none' };
  private cycleIndex = 0;

  wizards: WizardEntity[] = [];
  minions: MinionEntity[] = [];
  towers: TowerEntity[] = [];
  projectiles: ProjectileEntity[] = [];
  hazards: HazardEntity[] = [];
  portals: PortalEntity[] = [];
  traps: TrapEntity[] = [];
  floatingTexts: FloatingText[] = [];
  particles: ParticleEffect[] = [];
  visualEffects: VisualEffect[] = [];
  logs: MatchLogEntry[] = [];
  arenaSeason: ArenaSeason = null;

  private lastTurnFullSnapshot: {
    solidMask: Uint8Array;
    wizards: WizardEntity[];
    minions: MinionEntity[];
    towers: TowerEntity[];
    hazards: HazardEntity[];
    portals: PortalEntity[];
    traps: TrapEntity[];
    waterY: number;
    wind: number;
    arenaSeason: ArenaSeason;
  } | null = null;
  private currentTurnFullSnapshot: {
    solidMask: Uint8Array;
    wizards: WizardEntity[];
    minions: MinionEntity[];
    towers: TowerEntity[];
    hazards: HazardEntity[];
    portals: PortalEntity[];
    traps: TrapEntity[];
    waterY: number;
    wind: number;
    arenaSeason: ArenaSeason;
  } | null = null;

  turnNumber = 1;
  activeWizardIndex = 0;
  phase: MatchUiSnapshot['phase'] = 'aiming';
  turnTimerSeconds: number;
  turnDelayRemaining = 0;
  usingCountdownBank = false;
  transitionFrames = 0;
  wind = 0;
  waterY: number;
  winnerLabel: string | null = null;
  selectedSpellId = 'arcane-gate';
  selectedUnitId = '';
  selectedMinionAbilityId: string | null = null;

  private onSnapshot?: (snap: MatchUiSnapshot) => void;
  private onSoundEvent?: (ev: EngineSoundEvent) => void;
  private onTurnComplete?: (info: TurnChecksumInfo) => void;
  private frameCounter = 0;
  /** Deterministic input log (frame-stamped) used by the replay system. */
  replayLog: ReplayEntry[] = [];
  recordReplay = true;
  /** attackerId -> element -> total damage dealt to wizards (feeds quests/stats). */
  elementDamageBy: Record<string, Record<string, number>> = {};
  private actionDepth = 0;
  private inStep = false;
  lastArmageddonStrikeXs: number[] = [];

  constructor(
    settings: MatchSettings,
    slots: LobbyPlayerSlot[],
    spellById: Map<string, Spell>,
    bookById: Map<string, Spellbook>,
    onSnapshot?: (snap: MatchUiSnapshot) => void,
    onSoundEvent?: (ev: EngineSoundEvent) => void,
    onTurnComplete?: (info: TurnChecksumInfo) => void
  ) {
    const effectiveFtt = Boolean(settings.ftt || settings.mapStyle === 'dark-fortress');
    this.settings = {
      ...settings,
      ftt: effectiveFtt,
      turnDelaySeconds: settings.turnDelaySeconds ?? 0,
      windEnabled: settings.windEnabled ?? true,
    };
    this.spellById = spellById;
    this.bookById = bookById;
    this.onSnapshot = onSnapshot;
    this.onSoundEvent = onSoundEvent;
    this.onTurnComplete = onTurnComplete;
    this.rngState = createStatefulRng(settings.seed ^ 0x9e3779b9);
    this.vfxRngState = createStatefulRng((settings.seed ^ 0x517cc1b7) >>> 0);
    this.rng = () => this.rngState.next();
    this.vfxRng = () => this.vfxRngState.next();

    this.combatById = new Map();
    for (const s of spellById.values()) {
      this.combatById.set(s.id, resolveSpellCombat(s));
    }

    this.terrain = new TerrainEngine(
      settings.mapStyle,
      settings.seed,
      settings.mapWidthPct,
      settings.mapHeightPct
    );
    this.waterY = this.terrain.initialWaterY;
    this.turnNumber = this.settings.ftt || this.settings.ntps ? 0 : 1;
    this.turnTimerSeconds = this.settings.turnSeconds;
    this.turnDelayRemaining = this.settings.turnDelaySeconds;

    this.initWizards(slots);
    if (this.turnNumber >= 1) {
      this.spawnWatchtowers();
    }
    this.selectedUnitId = this.wizards[0]?.id ?? '';
    this.wind =
      this.settings.windEnabled === false ? 0 : roundFix(randRange(this.rng, -0.065, 0.065));
    this.selectFirstCastableSpell();
    this.captureFullTurnSnapshot();
    this.addLog(
      `Match begun on ${settings.mapStyle} (${this.wizards.length} Arcanists${
        this.settings.ftt ? ' · FTT Turn 0' : ''
      }).`,
      'info'
    );
    this.emitSnapshot();
  }

  private nextId(prefix: string): string {
    this.idSeq += 1;
    return `${prefix}-${this.turnNumber}-${this.idSeq}`;
  }

  setOnTurnComplete(cb?: (info: TurnChecksumInfo) => void): void {
    this.onTurnComplete = cb;
  }

  nextRandom(): number {
    return this.rng();
  }

  private emitSound(ev: EngineSoundEvent): void {
    this.onSoundEvent?.(ev);
  }

  private initWizards(slots: LobbyPlayerSlot[]): void {
    const activeSlots = slots.slice(0, this.settings.maxPlayers);
    const orderedSlots = [...activeSlots];
    if (this.settings.shufflePlayers) {
      for (let i = orderedSlots.length - 1; i > 0; i--) {
        const j = randInt(this.rng, 0, i);
        [orderedSlots[i], orderedSlots[j]] = [orderedSlots[j], orderedSlots[i]];
      }
    }

    const spawns = this.terrain.findSafeSpawnPoints(orderedSlots.length, this.settings.seed);
    const allBookIds = [...this.bookById.keys()];

    let mirrorLoadout: string[] | null = null;
    if (this.settings.mirror && activeSlots[0]) {
      if (this.settings.randomSpellbooks && allBookIds.length > 0) {
        mirrorLoadout = rollUniqueRandomLoadout(this.bookById, this.settings, this.rng);
      } else {
        const needsFilter =
          this.settings.originalSpellsOnly ||
          this.settings.bannedBookIds.length > 0 ||
          this.settings.bannedSpellIds.length > 0 ||
          this.settings.autoIncludeSpellIds.length > 0;
        mirrorLoadout = needsFilter
          ? sanitizeLoadout([...activeSlots[0].spellIds], this.spellById, this.settings)
          : [...activeSlots[0].spellIds];
      }
    }

    this.wizards = orderedSlots.map((slot, idx) => {
      const isMonster = this.settings.arcaneMonster && slot.id === activeSlots[0]?.id;
      let spellIds: string[];
      if (isMonster) {
        spellIds = arcaneMonsterLoadout(this.bookById);
      } else if (this.settings.mirror && mirrorLoadout) {
        spellIds = [...mirrorLoadout];
      } else if (this.settings.randomSpellbooks && allBookIds.length > 0) {
        spellIds = rollUniqueRandomLoadout(this.bookById, this.settings, this.rng);
      } else {
        const needsFilter =
          this.settings.originalSpellsOnly ||
          this.settings.bannedBookIds.length > 0 ||
          this.settings.bannedSpellIds.length > 0 ||
          this.settings.autoIncludeSpellIds.length > 0;
        spellIds = needsFilter
          ? sanitizeLoadout([...slot.spellIds], this.spellById, this.settings)
          : [...slot.spellIds];
      }
      if (this.settings.randomSpellbooks && !isMonster) {
        this.addLog(
          `${slot.name} rolled a Unique Random Spellbook: ${spellIds.length} spells.`,
          'info'
        );
      }

      // Detect if all equippable spells of one book are equipped -> Familiar book
      let familiarBookId: string | null = null;
      if (!this.settings.noFamiliar && !isMonster) {
        for (const book of this.bookById.values()) {
          const eq = book.spells.filter((s) => s.tier !== 'familiar').map((s) => s.id);
          if (eq.length > 0 && eq.every((id) => spellIds.includes(id))) {
            familiarBookId = book.id;
            break;
          }
        }
        // Elementals Lv 1-5 grants a Familiar even with mixed spellbooks (dominant book)
        if (!familiarBookId && this.settings.elementalsLevel > 0) {
          const counts = new Map<string, number>();
          for (const id of spellIds) {
            const s = this.spellById.get(id);
            if (!s) continue;
            counts.set(s.bookId, (counts.get(s.bookId) ?? 0) + 1);
          }
          let bestBook: string | null = null;
          let bestCount = -1;
          for (const [bid, cnt] of counts.entries()) {
            const score = bid === 'arcane' ? cnt - 0.5 : cnt;
            if (score > bestCount) {
              bestCount = score;
              bestBook = bid;
            }
          }
          familiarBookId = bestBook ?? 'flame';
        }
      }

      const startFamLevel = familiarBookId ? this.settings.elementalsLevel : 0;
      const startFamSpells =
        startFamLevel > 0 && familiarBookId
          ? (this.bookById.get(familiarBookId)?.spells ?? [])
              .filter((s) => s.tier === 'familiar' && (s.familiarLevelRequired ?? 1) <= startFamLevel)
              .map((s) => s.id)
          : [];

      const sp = spawns[idx] ?? { x: this.terrain.width * 0.5, y: this.terrain.height * 0.4 };

      return {
        id: slot.id,
        name: slot.name,
        team: this.settings.gameMode === 'teams' ? slot.team : idx + 1,
        arcaneMonster: isMonster || undefined,
        color: slot.color,
        outfit: slot.outfit,
        controller:
          this.settings.gameMode === 'multi-controlled' && !slot.peerId ? 'human' : slot.controller,
        aiDifficulty: slot.aiDifficulty,
        peerId: slot.peerId,
        x: sp.x,
        y: sp.y,
        vx: 0,
        vy: 0,
        facing: idx < orderedSlots.length / 2 ? 1 : -1,
        grounded: false,
        hp: isMonster ? ARCANE_MONSTER_HP : this.settings.startingHealth,
        maxHp: isMonster ? ARCANE_MONSTER_HP : this.settings.startingHealth,
        shield: 0,
        alive: true,
        spellIds,
        chargesUsed: {},
        cooldowns: {},
        bookCastCounts: {},
        familiarBookId,
        familiarLevel: startFamLevel,
        familiarSpells: startFamSpells,
        soulJarX: familiarBookId === 'underdark' && startFamLevel > 0 ? sp.x : null,
        soulJarY: familiarBookId === 'underdark' && startFamLevel > 0 ? sp.y : null,
        soulJarUsed: false,
        flying: false,
        mountedName: null,
        mountedOnId: null,
        dismountCooldownFrames: 0,
        standingOnUnitId: null,
        lichForm: false,
        invulnTurns: 0,
        energiserTurns: 0,
        energiserPermanent: false,
        flameShieldTurns: 0,
        windShieldTurns: 0,
        staticShieldTurns: 0,
        iceShieldCharges: 0,
        stormShieldTurns: 0,
        shiningPowerActive: false,
        zeroShieldTurns: 0,
        frozenTurns: 0,
        bleedTurns: 0,
        bleedDamage: 0,
        bleedOwnerId: null,
        chilledTurns: 0,
        bearFormTurns: 0,
        santaFormTurns: 0,
        apparitionTurns: 0,
        damageDealt: 0,
        spellsCast: 0,
        kills: 0,
        countdownBankSeconds: this.settings.countdownSeconds ?? 0,
        lastShot: null,
        lastTurnSnapshot: {
          x: sp.x,
          y: sp.y,
          hp: isMonster ? ARCANE_MONSTER_HP : this.settings.startingHealth,
          shield: 0,
        },
      };
    });
  }

  private spawnWatchtowers(): void {
    if (!this.settings.watchtower) return;
    for (let i = 1; i < this.wizards.length; i++) {
      const w = this.wizards[i];
      const spell = this.spellById.get('watchtower');
      const tower = createTowerEntity(this.nextId('twr'), w, 'watchtower', spell, w.color);
      tower.isWatchtower = true;
      tower.crumbleOnTurn = 1;
      this.towers.push(tower);
    }
    if (this.wizards.length > 1) {
      this.addLog('Watchtower: non-first players begin sheltered; towers crumble after Turn 1.', 'info');
    }
  }

  private recorded<T>(entry: (() => Omit<ReplayEntry, 'f'>) | null, fn: () => T): T {
    const top = this.actionDepth === 0 && !this.inStep;
    if (top && entry && this.recordReplay) {
      this.replayLog.push({ f: this.frameCounter, ...entry() } as ReplayEntry);
    }
    this.actionDepth += 1;
    try {
      return fn();
    } finally {
      this.actionDepth -= 1;
    }
  }

  getFrameCounter(): number {
    return this.frameCounter;
  }

  /** Advance exactly one fixed 1/60s step (used by the replay player). */
  stepOneFixedFrame(): void {
    this.stepFixed();
  }

  /** Applies a recorded replay entry through the public action API. */
  applyReplayEntry(e: ReplayEntry): void {
    if (e.type === 'packet') this.applyTurnActionPacket(e.packet);
    else if (e.type === 'move') this.moveSelectedUnit(e.dx, e.jump);
    else this.restoreLastTurnSnapshot();
  }

  getActiveWizard(): WizardEntity | undefined {
    return this.wizards[this.activeWizardIndex];
  }

  private addLog(text: string, tone: MatchLogEntry['tone'] = 'info'): void {
    this.logs.unshift({
      id: this.nextId('log'),
      turn: this.turnNumber,
      text,
      tone,
    });
    if (this.logs.length > 60) this.logs.length = 60;
  }

  emitSnapshot(): void {
    if (!this.onSnapshot) return;
    const active = this.getActiveWizard();
    const activeMinionCount = active
      ? this.minions.filter((m) => m.alive && m.ownerId === active.id).length
      : 0;
    const maxMinionCap = active ? getMaxMinionCap(active) : 5;
    this.onSnapshot({
      turnNumber: this.turnNumber,
      maxTurns: MAX_TURNS_DRAW,
      activeWizardId: active?.id ?? '',
      phase: this.phase,
      timeLeftSeconds: Math.max(0, Math.ceil(this.turnTimerSeconds)),
      countdownBankSeconds: Math.max(0, Math.ceil(active?.countdownBankSeconds ?? 0)),
      usingCountdownBank: this.usingCountdownBank,
      turnDelayRemainingSeconds: Math.max(0, Math.ceil(this.turnDelayRemaining)),
      wind: this.wind,
      windEnabled: this.settings.windEnabled !== false,
      zeroShieldActive: Boolean(this.settings.zeroShield && this.turnNumber === 1),
      noMovementLocked: Boolean(this.settings.noMovement && this.turnNumber >= 2),
      waterY: this.waterY,
      worldWidth: this.terrain.width,
      worldHeight: this.terrain.height,
      armageddonActive:
        this.settings.armageddon !== 'none' &&
        this.turnNumber >= this.settings.armageddonTurn,
      armageddonTurn: this.settings.armageddonTurn,
      wizards: this.wizards.map((w) => ({ ...w })),
      minions: this.minions.map((m) => ({ ...m })),
      towers: this.towers.map((t) => ({ ...t })),
      logs: [...this.logs],
      winnerLabel: this.winnerLabel,
      selectedSpellId: this.selectedSpellId,
      selectedUnitId: this.selectedUnitId || active?.id || '',
      selectedMinionAbilityId: this.selectedMinionAbilityId,
      activeMinionCount,
      maxMinionCap,
      arenaSeason: this.arenaSeason,
      portals: this.portals.map((p) => ({ ...p })),
      traps: this.traps.map((t) => ({ ...t })),
    });
  }

  private captureFullTurnSnapshot(): void {
    this.lastTurnFullSnapshot = this.currentTurnFullSnapshot;
    this.currentTurnFullSnapshot = {
      solidMask: new Uint8Array(this.terrain.solidMask),
      wizards: this.wizards.map((w) => ({
        ...w,
        chargesUsed: { ...w.chargesUsed },
        cooldowns: { ...w.cooldowns },
        bookCastCounts: { ...w.bookCastCounts },
        familiarSpells: [...w.familiarSpells],
      })),
      minions: this.minions.map((m) => ({
        ...m,
        immunities: [...m.immunities],
        healedBy: [...m.healedBy],
        abilities: m.abilities.map((a) => ({ ...a })),
      })),
      towers: this.towers.map((t) => ({ ...t })),
      hazards: this.hazards.map((h) => ({ ...h })),
      portals: this.portals.map((p) => ({ ...p })),
      traps: this.traps.map((t) => ({ ...t })),
      waterY: this.waterY,
      wind: this.wind,
      arenaSeason: this.arenaSeason,
    };
    if (!this.lastTurnFullSnapshot) {
      this.lastTurnFullSnapshot = this.currentTurnFullSnapshot;
    }
  }

  restoreLastTurnSnapshot(): boolean {
    return this.recorded(
      () => ({ type: 'undo' }),
      () => this.restoreLastTurnSnapshotImpl()
    );
  }

  private restoreLastTurnSnapshotImpl(): boolean {
    const snap = this.lastTurnFullSnapshot;
    if (!snap) return false;
    this.terrain.restoreSolidMask(snap.solidMask);
    this.wizards = snap.wizards.map((w) => ({
      ...w,
      chargesUsed: { ...w.chargesUsed },
      cooldowns: { ...w.cooldowns },
      bookCastCounts: { ...w.bookCastCounts },
      familiarSpells: [...w.familiarSpells],
    }));
    this.minions = snap.minions.map((m) => ({
      ...m,
      immunities: [...m.immunities],
      healedBy: [...m.healedBy],
      abilities: m.abilities.map((a) => ({ ...a })),
    }));
    this.towers = snap.towers.map((t) => ({ ...t }));
    this.hazards = snap.hazards.map((h) => ({ ...h }));
    this.portals = snap.portals.map((p) => ({ ...p }));
    this.traps = snap.traps.map((t) => ({ ...t }));
    this.waterY = snap.waterY;
    this.wind = snap.wind;
    this.arenaSeason = snap.arenaSeason;
    return true;
  }

  private asBookContext(): BookEngineContext {
    const engine = this;
    return {
      get wizards() {
        return engine.wizards;
      },
      get minions() {
        return engine.minions;
      },
      get towers() {
        return engine.towers;
      },
      get projectiles() {
        return engine.projectiles;
      },
      get hazards() {
        return engine.hazards;
      },
      get portals() {
        return engine.portals;
      },
      set portals(next: PortalEntity[]) {
        engine.portals = next;
      },
      get traps() {
        return engine.traps;
      },
      terrain: engine.terrain,
      get waterY() {
        return engine.waterY;
      },
      get turnNumber() {
        return engine.turnNumber;
      },
      get arenaSeason() {
        return engine.arenaSeason;
      },
      get wind() {
        return engine.wind;
      },
      get turnTimerSeconds() {
        return engine.turnTimerSeconds;
      },
      spellById: engine.spellById,
      addTurnSeconds: (delta: number) => {
        engine.turnTimerSeconds = Math.max(1, engine.turnTimerSeconds + delta);
      },
      setWind: (nextWind: number) => {
        engine.wind = roundFix(Math.max(-0.12, Math.min(0.12, nextWind)));
      },
      setArenaSeason: (season: ArenaSeason) => {
        engine.arenaSeason = season;
      },
      restoreLastTurnSnapshot: () => engine.restoreLastTurnSnapshot(),
      endTurn: () => engine.endTurn(),
      nextId: (prefix: string) => engine.nextId(prefix),
      nextRandom: () => engine.nextRandom(),
      spawnFloatingText: (x, y, text, color) => engine.spawnFloatingText(x, y, text, color),
      spawnBurst: (x, y, color, count) => engine.spawnBurst(x, y, color, count),
      addLog: (text, tone) => engine.addLog(text, tone),
      applyExplosion: (cx, cy, r, dmg, kb, ownerId, el, pierce, igW, igM, sid, fresh, allowSelf) =>
        engine.applyExplosion(cx, cy, r, dmg, kb, ownerId, el, pierce, igW, igM, sid, fresh, allowSelf),
      damageWizard: (wiz, rawDmg, attackerId, element, pierceShield, sid, fresh, allowSelf) =>
        engine.damageWizard(wiz, rawDmg, attackerId, element, pierceShield, sid, fresh, allowSelf),
      damageMinion: (m, rawDmg, attackerId, element, kb, srcX) =>
        engine.damageMinion(m, rawDmg, attackerId, element, kb, srcX),
    };
  }

  canWizardCastSpell(wizard: WizardEntity, spellId: string): { ok: boolean; reason?: string } {
    const spell = this.spellById.get(spellId);
    const cfg = this.combatById.get(spellId);
    if (!spell || !cfg) return { ok: false, reason: 'Unknown spell' };
    if (!wizard.alive) return { ok: false, reason: 'Defeated' };
    if (wizard.frozenTurns > 0) return { ok: false, reason: 'Frozen this turn' };

    if (this.turnNumber === 0 && (this.settings.ftt || this.settings.ntps) && spellId !== 'arcane-gate') {
      return {
        ok: false,
        reason: this.settings.ntps
          ? 'NTPS Turn 0: Use Arcane Gate to secretly pick your spawn'
          : 'FTT Turn 0: Use Arcane Gate to choose starting spot',
      };
    }

    if (this.settings.zeroShield && this.turnNumber === 1 && cfg.isOffensive) {
      return { ok: false, reason: 'Zero Shield: No offensive spells on Turn 1' };
    }

    if (
      wizard.lichForm &&
      spell.bookId !== 'arcane' &&
      spell.bookId !== 'underdark'
    ) {
      return { ok: false, reason: 'Lichdom restricts casting to Arcane & Underdark' };
    }

    const cd = wizard.cooldowns[spellId] ?? 0;
    if (!this.settings.sandbox && cd > 0) return { ok: false, reason: `On cooldown (${cd}t)` };

    if (!this.settings.sandbox && cfg.maxCharges > 0) {
      const used = wizard.chargesUsed[spellId] ?? 0;
      if (used >= cfg.maxCharges) return { ok: false, reason: 'Out of charges' };
    }

    if (!this.settings.sandbox && spell.tier === 3) {
      const casts = wizard.bookCastCounts[spell.bookId] ?? 0;
      if (casts < 5) {
        return { ok: false, reason: `Needs ${5 - casts} more ${spell.bookId} casts (${casts}/5)` };
      }
    }

    return { ok: true };
  }

  /**
   * Validates targeted cast rules (Arcanists restrictions):
   * bounds, finite range for short-range targeted spells, no gating into solid terrain or underwater,
   * and no placing terrain blocks underwater.
   */
  validateTargetedCast(
    wizard: WizardEntity,
    spellId: string,
    targetX: number,
    targetY: number
  ): { ok: boolean; reason?: string; maxRange: number } {
    const cfg = this.combatById.get(spellId);
    if (!cfg) return { ok: false, reason: 'Unknown spell', maxRange: Infinity };
    if (!cfg.archetype.startsWith('targeted')) return { ok: true, maxRange: Infinity };

    if (
      targetX < 16 ||
      targetX > this.terrain.width - 16 ||
      targetY < 16 ||
      targetY > this.terrain.height - 16
    ) {
      return { ok: false, reason: 'Out of Arena Bounds', maxRange: cfg.maxRange };
    }

    if (Number.isFinite(cfg.maxRange)) {
      const dist = Math.hypot(targetX - wizard.x, targetY - (wizard.y - 8));
      if (dist > cfg.maxRange) {
        return { ok: false, reason: 'Out of Range', maxRange: cfg.maxRange };
      }
    }

    if (cfg.archetype === 'targeted-teleport') {
      let checkX = targetX;
      if (this.settings.ntps && this.turnNumber === 0) {
        const half = this.terrain.width / 2;
        const idxInOrder = this.wizards.findIndex((x) => x.id === wizard.id);
        if (idxInOrder < this.wizards.length / 2) checkX = Math.min(half - 24, checkX);
        else checkX = Math.max(half + 24, checkX);
      }
      if (targetY >= this.waterY - 6) {
        return { ok: false, reason: 'Cannot Gate Into Water', maxRange: cfg.maxRange };
      }
      if (this.terrain.isSolid(checkX, targetY) || this.terrain.isSolid(checkX, targetY - 8)) {
        return { ok: false, reason: 'Blocked by Terrain', maxRange: cfg.maxRange };
      }
    } else if (cfg.archetype === 'targeted-terrain') {
      if (targetY >= this.waterY - 2) {
        return { ok: false, reason: 'Cannot Build Underwater', maxRange: cfg.maxRange };
      }
    }

    return { ok: true, maxRange: cfg.maxRange };
  }

  /** Flips active wizard or selected minion facing in place without risking ledge falls (`F`). */
  flipActiveFacing(): boolean {
    const active = this.getActiveWizard();
    if (!active || !active.alive || this.phase !== 'aiming' || this.turnDelayRemaining > 0) {
      return false;
    }
    return this.recorded(
      () => ({ type: 'packet', packet: { type: 'FLIP_FACING', wizardId: active.id } }),
      () => this.flipFacingImpl(active.id)
    );
  }

  private flipFacingImpl(wizardId: string): boolean {
    const active = this.getActiveWizard();
    if (!active || active.id !== wizardId || !active.alive || this.phase !== 'aiming') return false;
    const m = this.getSelectedMinion();
    if (m) {
      m.facing = m.facing === 1 ? -1 : 1;
    } else {
      active.facing = active.facing === 1 ? -1 : 1;
    }
    this.emitSnapshot();
    return true;
  }

  private selectFirstCastableSpell(): void {
    const w = this.getActiveWizard();
    if (!w) return;
    if (this.canWizardCastSpell(w, this.selectedSpellId).ok) return;
    const allAvailable = [...w.spellIds, ...w.familiarSpells];
    const valid = allAvailable.find((id) => this.canWizardCastSpell(w, id).ok);
    this.selectedSpellId = valid ?? w.spellIds[0] ?? 'arcane-gate';
  }

  setMoveInput(dx: number, jump: 'none' | 'high' | 'long'): void {
    this.moveInput.dx = dx;
    if (jump !== 'none') {
      this.moveInput.jump = jump;
    }
  }

  getCycleTargetsForActive(): Array<{ id: string; label: string; x: number; y: number }> {
    const active = this.getActiveWizard();
    if (!active) return [];
    const list: Array<{ id: string; label: string; x: number; y: number }> = [
      { id: active.id, label: active.name, x: active.x, y: active.y },
    ];
    for (const m of this.minions) {
      if (m.alive && m.ownerId === active.id) {
        list.push({ id: m.id, label: m.name, x: m.x, y: m.y });
      }
    }
    return list;
  }

  getSelectedMinion(): MinionEntity | null {
    const active = this.getActiveWizard();
    if (!active || !this.selectedUnitId || this.selectedUnitId === active.id) return null;
    return (
      this.minions.find(
        (m) => m.alive && m.ownerId === active.id && m.id === this.selectedUnitId
      ) ?? null
    );
  }

  selectUnit(unitId: string): boolean {
    const wid = this.getActiveWizard()?.id ?? '';
    return this.recorded(
      () => ({ type: 'packet', packet: { type: 'SELECT_UNIT', wizardId: wid, unitId } }),
      () => this.selectUnitImpl(unitId)
    );
  }

  private selectUnitImpl(unitId: string): boolean {
    const active = this.getActiveWizard();
    if (!active) return false;
    if (unitId === active.id) {
      this.selectedUnitId = active.id;
      this.selectedMinionAbilityId = null;
      this.cycleIndex = 0;
      this.emitSnapshot();
      return true;
    }
    const minion = this.minions.find(
      (m) => m.alive && m.ownerId === active.id && m.id === unitId
    );
    if (!minion) return false;
    this.selectedUnitId = minion.id;
    const unlocked = minion.abilities.find((ab) => isMinionAbilityUnlocked(ab, active));
    this.selectedMinionAbilityId = unlocked?.id ?? minion.abilities[0]?.id ?? null;
    this.emitSnapshot();
    return true;
  }

  cycleSelectedUnit(): { id: string; label: string; x: number; y: number } | null {
    const targets = this.getCycleTargetsForActive();
    if (targets.length === 0) return null;
    const curIdx = targets.findIndex((t) => t.id === this.selectedUnitId);
    this.cycleIndex = curIdx >= 0 ? (curIdx + 1) % targets.length : 0;
    const next = targets[this.cycleIndex];
    this.selectUnit(next.id);
    return next;
  }

  cycleActiveFocus(): { id: string; label: string; x: number; y: number } | null {
    return this.cycleSelectedUnit();
  }

  /** Cycles camera focus across all living wizards and minions (used by Spectators). */
  cycleAllLivingUnits(
    currentUnitId: string
  ): { id: string; label: string; x: number; y: number } | null {
    const targets: Array<{ id: string; label: string; x: number; y: number }> = [];
    for (const w of this.wizards) {
      if (w.alive) targets.push({ id: w.id, label: w.name, x: w.x, y: w.y });
    }
    for (const m of this.minions) {
      if (m.alive) targets.push({ id: m.id, label: m.name, x: m.x, y: m.y });
    }
    if (targets.length === 0) return null;
    const idx = targets.findIndex((t) => t.id === currentUnitId);
    return targets[(idx + 1) % targets.length];
  }

  /** Exports a full compressed state snapshot for lockstep desync recovery & catch-up. */
  exportSyncSnapshot(): SyncStateSnapshot {
    return {
      version: 1,
      rngState: this.rngState.getState(),
      vfxRngState: this.vfxRngState.getState(),
      idSeq: this.idSeq,
      frameCounter: this.frameCounter,
      turnNumber: this.turnNumber,
      activeWizardIndex: this.activeWizardIndex,
      phase: this.phase,
      turnTimerSeconds: this.turnTimerSeconds,
      turnDelayRemaining: this.turnDelayRemaining,
      usingCountdownBank: this.usingCountdownBank,
      transitionFrames: this.transitionFrames,
      wind: this.wind,
      waterY: this.waterY,
      winnerLabel: this.winnerLabel,
      arenaSeason: this.arenaSeason,
      selectedSpellId: this.selectedSpellId,
      selectedUnitId: this.selectedUnitId,
      selectedMinionAbilityId: this.selectedMinionAbilityId,
      solidMaskLength: this.terrain.solidMask.length,
      solidMaskRle: encodeRleMask(this.terrain.solidMask),
      wizards: this.wizards.map((w) => ({
        ...w,
        chargesUsed: { ...w.chargesUsed },
        cooldowns: { ...w.cooldowns },
        bookCastCounts: { ...w.bookCastCounts },
        familiarSpells: [...w.familiarSpells],
        lastShot: w.lastShot ? { ...w.lastShot } : null,
        lastTurnSnapshot: w.lastTurnSnapshot ? { ...w.lastTurnSnapshot } : null,
      })),
      minions: this.minions.map((m) => ({
        ...m,
        immunities: [...m.immunities],
        healedBy: [...m.healedBy],
        abilities: m.abilities.map((a) => ({ ...a })),
      })),
      towers: this.towers.map((t) => ({ ...t })),
      hazards: this.hazards.map((h) => ({ ...h })),
      portals: this.portals.map((p) => ({ ...p })),
      traps: this.traps.map((t) => ({ ...t })),
      replayLog: this.replayLog.map((e) => ({ ...e })),
      stateHash: hashEngineState(this),
    };
  }

  /** Applies an authoritative Host snapshot to recover immediately from any desync. */
  applySyncSnapshot(snapshot: SyncStateSnapshot): void {
    const mask = decodeRleMask(snapshot.solidMaskRle, snapshot.solidMaskLength);
    this.terrain.restoreSolidMask(mask);
    this.rngState.setState(snapshot.rngState);
    this.vfxRngState.setState(snapshot.vfxRngState);
    this.idSeq = snapshot.idSeq;
    this.frameCounter = snapshot.frameCounter;
    this.turnNumber = snapshot.turnNumber;
    this.activeWizardIndex = snapshot.activeWizardIndex;
    this.phase = snapshot.phase;
    this.turnTimerSeconds = snapshot.turnTimerSeconds;
    this.turnDelayRemaining = snapshot.turnDelayRemaining;
    this.usingCountdownBank = snapshot.usingCountdownBank;
    this.transitionFrames = snapshot.transitionFrames;
    this.wind = snapshot.wind;
    this.waterY = snapshot.waterY;
    this.winnerLabel = snapshot.winnerLabel;
    this.arenaSeason = snapshot.arenaSeason;
    this.selectedSpellId = snapshot.selectedSpellId;
    this.selectedUnitId = snapshot.selectedUnitId;
    this.selectedMinionAbilityId = snapshot.selectedMinionAbilityId;
    this.wizards = snapshot.wizards.map((w) => ({
      ...w,
      chargesUsed: { ...w.chargesUsed },
      cooldowns: { ...w.cooldowns },
      bookCastCounts: { ...w.bookCastCounts },
      familiarSpells: [...w.familiarSpells],
      lastShot: w.lastShot ? { ...w.lastShot } : null,
      lastTurnSnapshot: w.lastTurnSnapshot ? { ...w.lastTurnSnapshot } : null,
    }));
    this.minions = snapshot.minions.map((m) => ({
      ...m,
      immunities: [...m.immunities],
      healedBy: [...m.healedBy],
      abilities: m.abilities.map((a) => ({ ...a })),
    }));
    this.towers = snapshot.towers.map((t) => ({ ...t }));
    this.hazards = snapshot.hazards.map((h) => ({ ...h }));
    this.portals = snapshot.portals.map((p) => ({ ...p }));
    this.traps = snapshot.traps.map((t) => ({ ...t }));
    this.replayLog = snapshot.replayLog.map((e) => ({ ...e }));
    this.projectiles = [];
    this.boltVolleys = [];
    this.abortedVolleyIds.clear();
    this.captureFullTurnSnapshot();
    this.emitSnapshot();
  }

  private mountRider(wiz: WizardEntity, mount: MinionEntity): void {
    wiz.mountedOnId = mount.id;
    wiz.mountedName = mount.name;
    wiz.flying = mount.flying;
    mount.riderId = wiz.id;
    wiz.x = mount.x;
    wiz.y = roundFix(mount.y - mount.radius - 10);
    wiz.vx = 0;
    wiz.vy = 0;
    wiz.grounded = true;
    this.spawnFloatingText(wiz.x, wiz.y - 24, `Mounted ${mount.name}`, '#7dd3fc');
  }

  private dismountRider(wiz: WizardEntity): void {
    if (!wiz.mountedOnId) return;
    const mount = this.minions.find((m) => m.id === wiz.mountedOnId);
    if (mount && mount.riderId === wiz.id) {
      mount.riderId = null;
    }
    wiz.mountedOnId = null;
    wiz.mountedName = null;
    wiz.flying = false;
    wiz.dismountCooldownFrames = 24;
  }

  private propagateCarriedUnits(carrierId: string, dx: number, dy: number, depth = 0): void {
    if ((dx === 0 && dy === 0) || depth > 6) return;
    for (const w of this.wizards) {
      if (!w.alive) continue;
      if (w.standingOnUnitId === carrierId || w.mountedOnId === carrierId) {
        w.x = roundFix(Math.max(14, Math.min(this.terrain.width - 14, w.x + dx)));
        w.y = roundFix(w.y + dy);
        this.propagateCarriedUnits(w.id, dx, dy, depth + 1);
      }
    }
    for (const m of this.minions) {
      if (!m.alive) continue;
      if (m.standingOnUnitId === carrierId || m.mountedOnId === carrierId) {
        m.x = roundFix(Math.max(14, Math.min(this.terrain.width - 14, m.x + dx)));
        m.y = roundFix(m.y + dy);
        this.propagateCarriedUnits(m.id, dx, dy, depth + 1);
      }
    }
  }

  moveSelectedUnit(dx: number, jumpType: 'none' | 'short' | 'high' | 'long'): void {
    this.recorded(
      () => ({ type: 'move', dx, jump: jumpType }),
      () => this.moveSelectedUnitImpl(dx, jumpType)
    );
  }

  private moveSelectedUnitImpl(dx: number, jumpType: 'none' | 'short' | 'high' | 'long'): void {
    const active = this.getActiveWizard();
    if (!active || !active.alive || this.phase !== 'aiming') return;
    if (this.turnDelayRemaining > 0) return;
    if ((this.settings.noMovement && this.turnNumber >= 2) || active.frozenTurns > 0) return;

    const selectedMinion = this.getSelectedMinion();
    if (selectedMinion) {
      this.moveMinionUnit(selectedMinion, dx, jumpType);
      return;
    }
    this.moveActiveWizard(dx, jumpType);
  }

  private moveMinionUnit(
    m: MinionEntity,
    dx: number,
    jumpType: 'none' | 'short' | 'high' | 'long'
  ): void {
    const prevX = m.x;
    const prevY = m.y;

    if (dx !== 0) {
      m.facing = dx > 0 ? 1 : -1;
      const stepScale = m.flying ? m.speed / 3.4 : m.speed / 2.1;
      const candDx = dx * stepScale;
      stepHorizontalWalk(m, candDx, this.terrain.width, (x, y) => this.terrain.isSolid(x, y));
    }

    const normalizedJump = jumpType === 'short' ? 'long' : jumpType;
    if (normalizedJump !== 'none') {
      if (m.flying) {
        if (normalizedJump === 'high') {
          m.vy = -m.jumpHigh;
          m.vx *= 0.5;
        } else {
          m.vy = m.jumpLong;
          m.vx *= 0.5;
        }
        m.grounded = false;
      } else if (m.grounded) {
        if (normalizedJump === 'high') {
          m.vy = -m.jumpHigh;
          m.vx = m.facing * 1.2;
        } else {
          m.vy = -m.jumpLong;
          m.vx = m.facing * 4.0;
        }
        m.grounded = false;
      }
    }

    this.propagateCarriedUnits(m.id, roundFix(m.x - prevX), roundFix(m.y - prevY));
  }

  moveActiveWizard(dx: number, jumpType: 'none' | 'short' | 'high' | 'long'): void {
    const w = this.getActiveWizard();
    if (!w || !w.alive || this.phase !== 'aiming') return;
    if (this.turnDelayRemaining > 0) return;
    if ((this.settings.noMovement && this.turnNumber >= 2) || w.frozenTurns > 0) return;

    const prevX = w.x;
    const prevY = w.y;
    const normalizedJump = jumpType === 'short' ? 'long' : jumpType;
    const shelter = findShelteringTower(w, this.towers);

    // Clock Tower rolling when wizard walks inside it
    if (dx !== 0 && shelter && shelter.canRoll) {
      rollClockTower(shelter, w, dx, this.terrain.width, (x, y) => this.terrain.isSolid(x, y));
    } else if (dx !== 0 && !w.mountedOnId) {
      stepHorizontalWalk(w, dx, this.terrain.width, (x, y) => this.terrain.isSolid(x, y));
      // Check mounting onto friendly mountable minion
      if (w.dismountCooldownFrames <= 0) {
        const mount = this.minions.find(
          (m) =>
            m.alive &&
            m.team === w.team &&
            m.mountable &&
            !m.riderId &&
            Math.hypot(m.x - w.x, m.y - w.y) <= m.radius + 12
        );
        if (mount) {
          this.mountRider(w, mount);
        }
      }
    } else if (dx !== 0 && w.mountedOnId) {
      w.facing = dx > 0 ? 1 : -1;
    }

    this.propagateCarriedUnits(w.id, roundFix(w.x - prevX), roundFix(w.y - prevY));

    if (normalizedJump !== 'none') {
      if (shelter) {
        w.y = shelter.y - shelter.height / 2 - 14;
        w.vx = w.facing * 2.5;
        w.vy = -5.5;
        w.grounded = false;
        this.spawnFloatingText(w.x, w.y - 22, 'Exited Tower', '#fbbf24');
        return;
      }

      if (w.mountedOnId) {
        if (normalizedJump === 'long') {
          this.dismountRider(w);
          w.vx = w.facing * 4.4;
          w.vy = -5.4;
          w.grounded = false;
          this.spawnFloatingText(w.x, w.y - 22, 'Dismounted', '#7dd3fc');
        } else {
          // High Jump hops briefly upward and lands right back on the mount
          w.vy = -7.2;
          w.vx = 0;
          w.grounded = false;
        }
        return;
      }

      if (w.flying) {
        if (normalizedJump === 'high') {
          w.vy = -3.6;
          w.vx *= 0.5;
        } else {
          w.vy = 3.6;
          w.vx *= 0.5;
        }
        w.grounded = false;
      } else if (w.grounded) {
        if (normalizedJump === 'high') {
          w.vy = -8.8;
          w.vx = w.facing * 1.15;
        } else {
          w.vy = -5.4;
          w.vx = w.facing * 4.4;
        }
        w.grounded = false;
      }
    }
  }

  upgradeFamiliar(wizardId: string): boolean {
    return this.recorded(
      () => ({ type: 'packet', packet: { type: 'UPGRADE_FAMILIAR', wizardId } }),
      () => this.upgradeFamiliarImpl(wizardId)
    );
  }

  private upgradeFamiliarImpl(wizardId: string): boolean {
    const w = this.wizards.find((x) => x.id === wizardId);
    if (!w || !w.alive || this.phase !== 'aiming') return false;
    if (!w.familiarBookId || w.familiarLevel >= 5) return false;
    if (w.hp <= 20) return false;

    const book = this.bookById.get(w.familiarBookId);
    if (!book) return false;

    w.hp -= 20;
    w.familiarLevel += 1;
    if (w.familiarBookId === 'underdark') {
      w.soulJarX = w.x;
      w.soulJarY = w.y;
    }

    // Unlock familiar spells up to current level
    for (const s of book.spells) {
      if (
        s.tier === 'familiar' &&
        (s.familiarLevelRequired ?? 1) <= w.familiarLevel &&
        !w.familiarSpells.includes(s.id)
      ) {
        w.familiarSpells.push(s.id);
      }
    }

    this.spawnFloatingText(w.x, w.y - 26, `${book.familiar.name} Lv ${w.familiarLevel}!`, '#ffd447');
    this.addLog(`${w.name} empowered ${book.familiar.name} to Lv ${w.familiarLevel} (-20 HP).`, 'heal');
    this.emitSnapshot();
    return true;
  }

  castSpell(
    wizardId: string,
    spellId: string,
    angleRad: number,
    power: number,
    targetX: number,
    targetY: number,
    options?: { altExtend?: boolean; fuseSeconds?: number }
  ): boolean {
    return this.recorded(
      () => ({
        type: 'packet',
        packet: {
          type: 'CAST_SPELL',
          wizardId,
          spellId,
          angleRad,
          power,
          targetX,
          targetY,
          altExtend: options?.altExtend,
          fuseSeconds: options?.fuseSeconds,
        },
      }),
      () => this.castSpellImpl(wizardId, spellId, angleRad, power, targetX, targetY, options)
    );
  }

  private castSpellImpl(
    wizardId: string,
    spellId: string,
    angleRad: number,
    power: number,
    targetX: number,
    targetY: number,
    options?: { altExtend?: boolean; fuseSeconds?: number }
  ): boolean {
    const w = this.wizards.find((x) => x.id === wizardId);
    if (!w || !w.alive || this.phase !== 'aiming') return false;
    if (this.turnDelayRemaining > 0) return false;
    const check = this.canWizardCastSpell(w, spellId);
    if (!check.ok) return false;

    const spell = this.spellById.get(spellId)!;
    const cfg = this.combatById.get(spellId)!;
    const altExtend = Boolean(options?.altExtend);
    const fuseSeconds = Math.max(1, Math.min(5, Math.round(options?.fuseSeconds ?? 5)));

    // Pre-validate Tower placement & Minion cap BEFORE consuming turn/charges/cooldowns
    if (cfg.archetype === 'tower') {
      const checkPlace = validateTowerPlacement(w, this.wizards, this.minions, this.towers);
      if (!checkPlace.ok) {
        this.spawnFloatingText(w.x, w.y - 32, checkPlace.reason ?? 'Cannot place Tower!', '#fb7185');
        this.addLog(`${w.name} could not place ${spell.name}: ${checkPlace.reason}.`, 'warn');
        return false;
      }
    }

    if (cfg.archetype === 'minion') {
      const activeCount = this.minions.filter((m) => m.alive && m.ownerId === w.id).length;
      const cap = getMaxMinionCap(w);
      if (activeCount >= cap) {
        this.spawnFloatingText(w.x, w.y - 32, `Minion Cap (${activeCount}/${cap})!`, '#fb7185');
        this.addLog(`${w.name} is at the ${cap}-minion cap.`, 'warn');
        return false;
      }
    }

    if (cfg.archetype.startsWith('targeted')) {
      const tCheck = this.validateTargetedCast(w, spellId, targetX, targetY);
      if (!tCheck.ok) {
        this.spawnFloatingText(
          targetX,
          Math.max(28, targetY - 16),
          tCheck.reason ?? 'Invalid Target!',
          '#fb7185'
        );
        this.addLog(`${w.name} could not cast ${spell.name}: ${tCheck.reason}.`, 'warn');
        return false;
      }
    }

    // Record usage & book cast count
    w.spellsCast += 1;
    if (!(this.turnNumber === 0 && (this.settings.ftt || this.settings.ntps))) {
      w.chargesUsed[spellId] = (w.chargesUsed[spellId] ?? 0) + 1;
      if (cfg.cooldownTurns > 0) {
        w.cooldowns[spellId] = cfg.cooldownTurns + 1;
      }
    }
    w.bookCastCounts[spell.bookId] = (w.bookCastCounts[spell.bookId] ?? 0) + 1;

    // Break invuln if casting another spell
    if (w.invulnTurns > 0 && spellId !== 'invulnerability-shield') {
      w.invulnTurns = 0;
    }

    // HP cost (Blood spells)
    if (cfg.hpCost > 0 && w.hp > cfg.hpCost) {
      w.hp -= cfg.hpCost;
      this.spawnFloatingText(w.x, w.y - 22, `-${cfg.hpCost} HP (Blood)`, '#fb7185');
    }

    const book = this.bookById.get(spell.bookId);
    const accent = book?.accentColor ?? '#38bdf8';

    // Apply Familiar & Energiser bonuses
    let bonusDmg = 0;
    if (spell.bookId === 'flame' && w.familiarBookId === 'flame') {
      bonusDmg += Math.round(cfg.damage * (0.1 * w.familiarLevel));
    }
    if (spell.bookId === 'arcane' && (w.energiserTurns > 0 || w.energiserPermanent)) {
      bonusDmg += 5;
    }
    if (spellId === 'shining-bolt' && w.familiarBookId === 'overlight') {
      bonusDmg += w.familiarLevel * 2;
    }

    this.addLog(
      `${w.name} cast ${spell.name}${cfg.freeAction ? ' (Free Action)' : ''}!`,
      'info'
    );

    const finishInstantCast = () => {
      if (!cfg.freeAction) {
        this.endTurn();
      } else {
        this.selectFirstCastableSpell();
      }
    };

    // Modular 17-Book signature dispatch
    const bookResult = dispatchBookCast(this.asBookContext(), {
      caster: w,
      spell,
      cfg,
      angleRad,
      power,
      targetX,
      targetY,
      altExtend,
      accent,
    });
    if (bookResult === 'handled-end-turn') {
      this.endTurn();
      this.emitSnapshot();
      return true;
    }
    if (bookResult === 'handled-free-action') {
      this.selectFirstCastableSpell();
      this.emitSnapshot();
      return true;
    }
    if (bookResult === 'handled-resolving') {
      this.pendingFreeActionResolve = cfg.freeAction;
      this.phase = 'resolving';
      this.emitSnapshot();
      return true;
    }

    const flameExtraProj =
      spell.bookId === 'flame' &&
      w.familiarBookId === 'flame' &&
      w.familiarLevel > 0 &&
      (spellId === 'rain-of-fire' || spellId === 'rain-of-arrows' || spellId === 'napalm')
        ? 1
        : 0;

    // Execute by archetype
    switch (cfg.archetype) {
      case 'projectile-bolt': {
        w.lastShot = { angleRad, power: 100, spellId };
        const volleyId = this.nextId('volley');
        this.boltVolleys.push({
          volleyId,
          ownerId: w.id,
          spellId,
          name: spell.name,
          angleRad,
          altExtend,
          remaining: cfg.projectileCount + flameExtraProj,
          intervalFrames: cfg.boltIntervalFrames,
          timer: 0,
          damage: cfg.damage + bonusDmg,
          blastRadius: cfg.blastRadius,
          knockback: cfg.knockback,
          element: cfg.element,
          pierceShield: cfg.pierceShield,
          isMud: cfg.isMud,
          raisesUndead: cfg.raisesUndead,
          spawnsAura: cfg.spawnsAura,
          spawnsNapalm: cfg.spawnsNapalm,
          color: accent,
        });
        this.pendingFreeActionResolve = cfg.freeAction;
        this.emitSound({ type: 'launch', element: cfg.element });
        this.phase = 'resolving';
        break;
      }

      case 'projectile-ball':
      case 'projectile-bomb':
      case 'projectile-arrow': {
        const clampedPower = Math.max(8, Math.min(100, power));
        w.lastShot = { angleRad, power: clampedPower, spellId };
        const speed = (clampedPower / 100) * MAX_LAUNCH_SPEED;
        const origin = computeSpellOrigin(w.x, w.y, angleRad, altExtend, (x, y) =>
          this.terrain.isSolid(x, y)
        );
        const bombFuseFrames =
          cfg.archetype === 'projectile-bomb' ? fuseSeconds * 60 : cfg.fuseFrames;

        for (let i = 0; i < cfg.projectileCount; i++) {
          const spread =
            cfg.projectileCount > 1 ? (i - (cfg.projectileCount - 1) / 2) * 0.08 : 0;
          const a = angleRad + spread;
          const vx = roundFix(Math.cos(a) * speed);
          const vy = roundFix(Math.sin(a) * speed);
          const isArrow = cfg.archetype === 'projectile-arrow';
          this.projectiles.push({
            id: this.nextId(`proj-${i}`),
            ownerId: w.id,
            spellId,
            name: spell.name,
            x: origin.x,
            y: origin.y,
            vx,
            vy,
            radius: isArrow ? 5 : 6,
            gravityScale: cfg.gravityScale,
            windScale: cfg.windScale,
            damage: cfg.damage + bonusDmg,
            healing: cfg.healing,
            blastRadius: cfg.blastRadius,
            knockback: cfg.knockback,
            element: cfg.element,
            bouncesLeft: cfg.bounces,
            fuseFrames: bombFuseFrames,
            homingStrength: cfg.homingStrength,
            clusterCount: cfg.clusterCount,
            clusterChildRadius: 20,
            clusterChildDamage: 16,
            pierceShield: cfg.pierceShield,
            isMud: cfg.isMud,
            raisesUndead: cfg.raisesUndead,
            spawnsAura: cfg.spawnsAura,
            spawnsNapalm: cfg.spawnsNapalm,
            color: accent,
            ageFrames: 0,
            trail: [],
            arrowStage: isArrow ? 'launch' : undefined,
            arrowTargetX: isArrow ? targetX : undefined,
            arrowTargetY: isArrow ? targetY : undefined,
            arrowTurnRadius: isArrow ? cfg.arrowTurnRadius : undefined,
            arrowPassesLeft: isArrow ? 3 : undefined,
            arrowSpeed: isArrow ? Math.max(9, speed) : undefined,
            isFreshWater: cfg.isFreshWater,
            whisperPhaseFrames: cfg.special === 'whisper' ? 10 : 0,
          });
        }
        this.pendingFreeActionResolve = cfg.freeAction;
        this.emitSound({ type: 'launch', element: cfg.element });
        this.phase = 'resolving';
        break;
      }

      case 'targeted-teleport': {
        let minX = 24;
        let maxX = this.terrain.width - 24;
        if (this.settings.ntps && this.turnNumber === 0) {
          const half = this.terrain.width / 2;
          const idxInOrder = this.wizards.findIndex((x) => x.id === w.id);
          if (idxInOrder < this.wizards.length / 2) maxX = half - 24;
          else minX = half + 24;
        }
        const clampedX = Math.max(minX, Math.min(maxX, targetX));
        const clampedY = Math.max(24, Math.min(this.waterY - 22, targetY));
        const shelter = findShelteringTower(w, this.towers);
        const origX = w.x;
        const origY = w.y;
        this.spawnBurst(origX, origY, accent, 16);
        this.visualEffects.push({
          kind: 'portal-flash',
          x: origX,
          y: origY,
          radius: 34,
          color: '#7dd3fc',
          secondaryColor: accent,
          life: 20,
          maxLife: 20,
          seed: Math.floor(this.vfxRng() * 10000),
        });
        if (w.mountedOnId) {
          this.dismountRider(w);
        }
        w.x = clampedX;
        w.y = clampedY;
        w.vx = 0;
        w.vy = 0;
        w.grounded = false;
        if (shelter && shelter.spellId === 'arcane-tower' && shelter.ownerId === w.id) {
          teleportTowerWithWizard(shelter, clampedX, clampedY);
          this.spawnFloatingText(w.x, w.y - 44, 'Arcane Tower Teleported!', '#c084fc');
        }
        this.emitSound({ type: 'teleport' });
        this.spawnBurst(w.x, w.y, '#7dd3fc', 22);
        this.visualEffects.push({
          kind: 'portal-flash',
          x: w.x,
          y: w.y,
          radius: 38,
          color: '#e879f9',
          secondaryColor: '#7dd3fc',
          life: 22,
          maxLife: 22,
          seed: Math.floor(this.vfxRng() * 10000),
        });
        this.spawnFloatingText(w.x, w.y - 24, spell.name, '#7dd3fc');
        finishInstantCast();
        break;
      }

      case 'targeted-swap': {
        const enemy = this.findNearestEnemy(w, targetX, targetY);
        if (enemy) {
          const ex = enemy.x;
          const ey = enemy.y;
          enemy.x = w.x;
          enemy.y = w.y;
          w.x = ex;
          w.y = ey;
          this.spawnBurst(w.x, w.y, accent, 18);
          this.spawnBurst(enemy.x, enemy.y, accent, 18);
          this.visualEffects.push({
            kind: 'beam',
            x: enemy.x,
            y: enemy.y,
            x2: w.x,
            y2: w.y,
            radius: 18,
            color: accent,
            secondaryColor: '#fdf4ff',
            life: 18,
            maxLife: 18,
            seed: Math.floor(this.vfxRng() * 10000),
          });
          this.addLog(`${w.name} swapped positions with ${enemy.name}!`, 'warn');
        }
        finishInstantCast();
        break;
      }

      case 'targeted-terrain': {
        const tx = Math.max(24, Math.min(this.terrain.width - 24, targetX));
        const ty = Math.max(30, Math.min(this.terrain.height - 30, targetY));
        if (spellId === 'rock-slab' || spellId === 'vine-bridge' || spellId === 'stepping-stone') {
          this.terrain.addTerrainRect(tx, ty, 78, 16, accent);
        } else {
          this.terrain.addTerrainCircle(tx, ty, 28, accent);
        }
        this.spawnBurst(tx, ty, accent, 14);
        finishInstantCast();
        break;
      }

      case 'targeted-hazard': {
        const tx = Math.max(24, Math.min(this.terrain.width - 24, targetX));
        const ty = Math.max(30, Math.min(this.terrain.height - 30, targetY));
        const kind: HazardEntity['kind'] =
          spellId === 'rising-star'
            ? 'rising-star'
            : spellId === 'black-hole' || spellId === 'gravity-well'
              ? 'black-hole'
              : spellId === 'arcane-mist'
                ? 'mist'
                : 'aura';
        this.hazards.push({
          id: this.nextId('haz'),
          ownerId: w.id,
          kind,
          x: tx,
          y: ty,
          radius: kind === 'black-hole' ? 110 : 54,
          damage: kind === 'rising-star' ? 24 : 15,
          element: cfg.element,
          turnsRemaining: 5,
          maxTurns: 5,
          color: accent,
        });
        this.spawnBurst(tx, ty, accent, 18);
        finishInstantCast();
        break;
      }

      case 'targeted-strike': {
        const tx = Math.max(24, Math.min(this.terrain.width - 24, targetX));
        const ty = Math.max(30, Math.min(this.terrain.height - 20, targetY));
        if (cfg.special === 'fissure') {
          this.terrain.carveFissure(tx, 26);
          this.applyExplosion(tx, ty, 60, cfg.damage, 6, w.id, cfg.element, false);
          this.spawnElementalExplosion(tx, ty, 58, cfg.element);
          finishInstantCast();
        } else {
          for (let i = 0; i < cfg.projectileCount + flameExtraProj; i++) {
            const offset = (i - (cfg.projectileCount + flameExtraProj - 1) / 2) * 24;
            this.projectiles.push({
              id: this.nextId(`sky-${i}`),
              ownerId: w.id,
              spellId,
              name: spell.name,
              x: tx + offset,
              y: 12 - i * 24,
              vx: 0,
              vy: 9.5,
              radius: 7,
              gravityScale: 0.4,
              windScale: 0,
              damage: cfg.damage + bonusDmg,
              healing: 0,
              blastRadius: cfg.blastRadius,
              knockback: cfg.knockback,
              element: cfg.element,
              bouncesLeft: 0,
              fuseFrames: 0,
              homingStrength: 0,
              clusterCount: 0,
              clusterChildRadius: 18,
              clusterChildDamage: 14,
              pierceShield: cfg.pierceShield,
              isMud: false,
              raisesUndead: false,
              spawnsAura: false,
              spawnsNapalm: spellId === 'meteor-shower',
              color: accent,
              ageFrames: 0,
              trail: [],
              isFreshWater: cfg.isFreshWater,
            });
          }
          this.pendingFreeActionResolve = cfg.freeAction;
          this.phase = 'resolving';
        }
        break;
      }

      case 'personal-shield': {
        if (cfg.special === 'invuln') {
          w.invulnTurns = 3;
          this.spawnFloatingText(w.x, w.y - 26, 'Invulnerable (3t)', '#fef08a');
        } else {
          w.shield = Math.min(150, w.shield + Math.max(40, cfg.shieldAmount));
          if (spellId === 'flame-shield') w.flameShieldTurns = 3;
          if (spellId === 'wind-shield') w.windShieldTurns = 3;
          if (spellId === 'arcane-zero-shield') w.zeroShieldTurns = 3;
          this.spawnFloatingText(w.x, w.y - 26, `+${Math.max(40, cfg.shieldAmount)} Shield`, '#60a5fa');
        }
        this.spawnBurst(w.x, w.y, '#60a5fa', 16);
        this.visualEffects.push({
          kind: 'nova',
          x: w.x,
          y: w.y,
          radius: 36,
          color: w.invulnTurns > 0 ? '#fef08a' : '#60a5fa',
          secondaryColor: '#ffffff',
          life: 20,
          maxLife: 20,
          seed: Math.floor(this.vfxRng() * 10000),
        });
        finishInstantCast();
        break;
      }

      case 'personal-flash':
      case 'personal-melee': {
        const reach = cfg.archetype === 'personal-melee' ? (altExtend ? 38 : 22) : altExtend ? 28 : 0;
        const bx = w.x + Math.cos(angleRad) * reach;
        const by = w.y + Math.sin(angleRad) * reach;
        if (cfg.special === 'imp-detonate') {
          const imps = this.minions.filter((m) => m.alive && m.ownerId === w.id && m.isImp);
          for (const imp of imps) {
            imp.alive = false;
            this.applyExplosion(imp.x, imp.y, 48, 22 + Math.round(imp.hp * 0.3), 7, w.id, 'arcane', false);
            this.spawnElementalExplosion(imp.x, imp.y, 48, 'arcane');
          }
          if (imps.length === 0) {
            this.applyExplosion(bx, by, 84, 24, 9, w.id, 'arcane', false);
          }
        } else {
          this.applyExplosion(bx, by, cfg.blastRadius, cfg.damage + bonusDmg, cfg.knockback, w.id, cfg.element, false, w.id);
        }
        this.spawnElementalExplosion(bx, by, Math.max(44, cfg.blastRadius || 48), cfg.element);
        finishInstantCast();
        break;
      }

      case 'personal-buff': {
        if (cfg.special === 'energiser') {
          w.energiserTurns = 5;
          if (w.familiarBookId === 'arcane' && w.familiarLevel >= 5) {
            w.energiserPermanent = true;
          }
          this.spawnFloatingText(w.x, w.y - 26, 'Energised!', '#a78bfa');
        } else if (cfg.special === 'dark-defences') {
          const owned = this.minions.filter((m) => m.alive && m.ownerId === w.id);
          let drained = 0;
          for (const m of owned) {
            drained += m.hp;
            m.alive = false;
          }
          const healAmt = Math.min(w.maxHp - w.hp, drained > 0 ? drained : 45);
          w.hp += healAmt;
          this.spawnFloatingText(w.x, w.y - 26, `+${healAmt} HP`, '#4ade80');
        } else {
          w.hp = Math.min(w.maxHp, w.hp + 25);
          this.spawnFloatingText(w.x, w.y - 26, `+25 HP`, '#4ade80');
        }
        finishInstantCast();
        break;
      }

      case 'personal-transform': {
        if (cfg.special === 'lichdom') {
          w.lichForm = true;
          w.shield += 35;
          this.spawnFloatingText(w.x, w.y - 26, 'LICHDOM!', '#c084fc');
          this.addLog(`${w.name} transformed into an Undead Lich!`, 'warn');
        } else {
          w.flying = true;
          this.spawnFloatingText(w.x, w.y - 26, 'Flight Unlocked!', '#7dd3fc');
        }
        this.spawnBurst(w.x, w.y, accent, 20);
        finishInstantCast();
        break;
      }

      case 'tower': {
        const tower = createTowerEntity(this.nextId('twr'), w, spellId, spell, accent);
        this.towers.push(tower);
        this.spawnFloatingText(w.x, w.y - 36, `${tower.name} (${tower.hp} HP)`, accent);
        finishInstantCast();
        break;
      }

      case 'minion': {
        const requested = spellId === 'summon-imps' || spellId === 'summon-pixies' ? 3 : 1;
        const activeCount = this.minions.filter((m) => m.alive && m.ownerId === w.id).length;
        const remainingSlots = Math.max(1, getMaxMinionCap(w) - activeCount);
        const count = Math.min(requested, remainingSlots);
        let summonedName = spell.name.replace(/^Summon\s+/i, '');
        for (let i = 0; i < count; i++) {
          const mx = Math.max(24, Math.min(this.terrain.width - 24, w.x + w.facing * (34 + i * 24)));
          const minion = createMinionEntity(
            this.nextId(`min-${i}`),
            w,
            spellId,
            spell,
            mx,
            w.y - 12,
            accent
          );
          if (w.arcaneMonster && spellId === 'summon-imps') {
            minion.hp = ARCANE_MONSTER_IMP_HP;
            minion.maxHp = ARCANE_MONSTER_IMP_HP;
          }
          summonedName = minion.name;
          this.minions.push(minion);
        }
        this.spawnFloatingText(w.x, w.y - 30, `Summoned ${summonedName}`, accent);
        finishInstantCast();
        break;
      }

      case 'arena': {
        if (cfg.special === 'quake') {
          for (const twr of this.towers) {
            if (twr.alive && !twr.quakeImmune) {
              twr.hp -= 45;
              if (twr.hp <= 0) twr.alive = false;
            }
          }
          for (const wiz of this.wizards) {
            if (wiz.alive) {
              wiz.vy = -4.5;
              wiz.grounded = false;
              this.damageWizard(wiz, 18, w.id, 'stone', false);
            }
          }
        } else if (cfg.special === 'swallowing-pit') {
          for (const m of this.minions) {
            if (m.alive && !m.undead) {
              m.alive = false;
              this.hazards.push({
                id: `pit-${m.id}`,
                ownerId: w.id,
                kind: 'aura',
                x: m.x,
                y: m.y,
                radius: 46,
                damage: 15,
                element: 'death',
                turnsRemaining: 4,
                maxTurns: 4,
                color: '#a855f7',
              });
            }
          }
        } else if (cfg.special === 'redo' && w.lastTurnSnapshot) {
          w.x = w.lastTurnSnapshot.x;
          w.y = w.lastTurnSnapshot.y;
          w.hp = Math.max(w.hp, w.lastTurnSnapshot.hp);
          w.shield = Math.max(w.shield, w.lastTurnSnapshot.shield);
          this.spawnFloatingText(w.x, w.y - 28, 'REDO!', '#f59e0b');
        } else {
          this.hazards.push({
            id: this.nextId('arena'),
            ownerId: w.id,
            kind: 'volcano',
            x: this.terrain.width * 0.5,
            y: this.waterY - 26,
            radius: 72,
            damage: 28,
            element: cfg.element,
            turnsRemaining: 5,
            maxTurns: 5,
            color: accent,
          });
        }
        finishInstantCast();
        break;
      }
    }

    this.emitSnapshot();
    return true;
  }

  castMinionAbility(
    wizardId: string,
    minionId: string,
    abilityId: string,
    angleRad: number,
    power: number,
    targetX: number,
    targetY: number
  ): boolean {
    return this.recorded(
      () => ({
        type: 'packet',
        packet: { type: 'MINION_ABILITY', wizardId, minionId, abilityId, angleRad, power, targetX, targetY },
      }),
      () => this.castMinionAbilityImpl(wizardId, minionId, abilityId, angleRad, power, targetX, targetY)
    );
  }

  private castMinionAbilityImpl(
    wizardId: string,
    minionId: string,
    abilityId: string,
    angleRad: number,
    power: number,
    targetX: number,
    targetY: number
  ): boolean {
    const owner = this.wizards.find((w) => w.id === wizardId);
    if (!owner || !owner.alive || this.phase !== 'aiming') return false;
    if (this.turnDelayRemaining > 0) return false;
    const active = this.getActiveWizard();
    if (!active || active.id !== owner.id) return false;

    const m = this.minions.find(
      (x) => x.alive && x.ownerId === owner.id && x.id === minionId
    );
    if (!m || m.actedThisTurn) return false;

    const ab = m.abilities.find((a) => a.id === abilityId) ?? m.abilities[0];
    if (!ab || !isMinionAbilityUnlocked(ab, owner)) return false;

    m.actedThisTurn = true;
    this.addLog(`${m.name} used ${ab.name}!`, 'info');

    switch (ab.kind) {
      case 'self-destruct': {
        m.alive = false;
        if (m.riderId) {
          const rider = this.wizards.find((w) => w.id === m.riderId);
          if (rider) this.dismountRider(rider);
        }
        // Self-destruct affects owner too if adjacent!
        this.applyExplosion(m.x, m.y, ab.blastRadius, ab.damage, ab.knockback, owner.id, ab.element, false);
        this.spawnBurst(m.x, m.y, m.color, 22);
        break;
      }
      case 'melee':
      case 'gust': {
        const bx = m.x + Math.cos(angleRad) * 22;
        const by = m.y + Math.sin(angleRad) * 22;
        this.applyExplosion(
          bx,
          by,
          ab.blastRadius,
          ab.damage,
          ab.knockback,
          owner.id,
          ab.element,
          false,
          undefined,
          m.id
        );
        this.spawnBurst(bx, by, m.color, 16);
        break;
      }
      case 'tunnel': {
        for (let step = 1; step <= 3; step++) {
          const tx = m.x + Math.cos(angleRad) * (step * 18);
          const ty = m.y + Math.sin(angleRad) * (step * 18);
          this.terrain.carveCircle(tx, ty, 15);
          this.applyExplosion(tx, ty, ab.blastRadius, Math.round(ab.damage / 2), ab.knockback, owner.id, ab.element, false, owner.id, m.id);
        }
        m.x = roundFix(Math.max(18, Math.min(this.terrain.width - 18, m.x + Math.cos(angleRad) * 18)));
        m.y = roundFix(Math.min(this.waterY - 12, m.y + Math.sin(angleRad) * 18));
        this.spawnBurst(m.x, m.y, '#d97706', 14);
        break;
      }
      case 'teleport-owner': {
        const cx = Math.max(24, Math.min(this.terrain.width - 24, targetX));
        const cy = Math.max(24, Math.min(this.waterY - 22, targetY));
        if (owner.mountedOnId) this.dismountRider(owner);
        this.spawnBurst(owner.x, owner.y, '#38bdf8', 14);
        owner.x = cx;
        owner.y = cy;
        owner.vx = 0;
        owner.vy = 0;
        owner.grounded = false;
        this.spawnBurst(owner.x, owner.y, '#ffd447', 18);
        this.spawnFloatingText(owner.x, owner.y - 24, ab.name, '#ffd447');
        break;
      }
      case 'heal': {
        const healVal = ab.healing ?? 25;
        for (const wiz of this.wizards) {
          if (wiz.alive && wiz.team === owner.team && Math.hypot(wiz.x - m.x, wiz.y - m.y) <= ab.blastRadius + 24) {
            const h = Math.min(wiz.maxHp - wiz.hp, healVal);
            wiz.hp += h;
            this.spawnFloatingText(wiz.x, wiz.y - 22, `+${h}`, '#4ade80');
          }
        }
        break;
      }
      case 'projectile': {
        const speed = (Math.max(18, Math.min(100, power)) / 100) * MAX_LAUNCH_SPEED;
        const ox = m.x + Math.cos(angleRad) * (m.radius + 8);
        const oy = m.y + Math.sin(angleRad) * (m.radius + 8);
        this.projectiles.push({
          id: this.nextId('mproj'),
          ownerId: owner.id,
          spellId: m.spellId,
          name: ab.name,
          x: ox,
          y: oy,
          vx: roundFix(Math.cos(angleRad) * speed),
          vy: roundFix(Math.sin(angleRad) * speed),
          radius: 5,
          gravityScale: 0.9,
          windScale: 0.35,
          damage: ab.damage,
          healing: 0,
          blastRadius: ab.blastRadius,
          knockback: ab.knockback,
          element: ab.element,
          bouncesLeft: 0,
          fuseFrames: 0,
          homingStrength: 0,
          clusterCount: 0,
          clusterChildRadius: 14,
          clusterChildDamage: 10,
          pierceShield: false,
          isMud: false,
          raisesUndead: false,
          spawnsAura: false,
          spawnsNapalm: false,
          color: m.color,
          ageFrames: 0,
          trail: [],
        });
        this.pendingFreeActionResolve = true;
        this.phase = 'resolving';
        break;
      }
      case 'bolt': {
        const count = ab.projectileCount ?? 5;
        this.boltVolleys.push({
          volleyId: this.nextId('mvolley'),
          ownerId: owner.id,
          originMinionId: m.id,
          spellId: m.spellId,
          name: ab.name,
          angleRad,
          altExtend: false,
          remaining: count,
          intervalFrames: 2,
          timer: 0,
          damage: ab.damage,
          blastRadius: ab.blastRadius,
          knockback: ab.knockback,
          element: ab.element,
          pierceShield: false,
          isMud: false,
          raisesUndead: false,
          spawnsAura: false,
          spawnsNapalm: false,
          color: m.color,
        });
        this.pendingFreeActionResolve = true;
        this.phase = 'resolving';
        break;
      }
    }

    this.emitSnapshot();
    return true;
  }

  private findNearestEnemy(caster: WizardEntity, x: number, y: number): WizardEntity | null {
    let best: WizardEntity | null = null;
    let bestDist = Infinity;
    for (const wiz of this.wizards) {
      if (!wiz.alive || wiz.team === caster.team) continue;
      const d = Math.hypot(wiz.x - x, wiz.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = wiz;
      }
    }
    return best;
  }

  stepFrame(dtSeconds: number): void {
    this.stepAccumulated(dtSeconds);
  }

  stepAccumulated(dtSeconds: number): number {
    const clamped = Math.min(0.1, Math.max(0, dtSeconds));
    this.accumulator += clamped;
    let steps = 0;

    while (this.accumulator + 1e-9 >= FIXED_DT) {
      if (this.moveInput.dx !== 0 || this.moveInput.jump !== 'none') {
        this.moveSelectedUnit(this.moveInput.dx, this.moveInput.jump);
        this.moveInput.jump = 'none';
      }
      this.stepFixed();
      this.accumulator = Math.max(0, this.accumulator - FIXED_DT);
      steps += 1;
    }

    return steps;
  }

  private spawnBoltFromVolley(v: PendingBoltVolley): void {
    const caster = this.wizards.find((w) => w.id === v.ownerId);
    if (!caster || !caster.alive) return;
    const originMinion = v.originMinionId
      ? this.minions.find((m) => m.id === v.originMinionId && m.alive)
      : undefined;
    const origin = originMinion
      ? {
          x: roundFix(originMinion.x + Math.cos(v.angleRad) * (originMinion.radius + 8)),
          y: roundFix(originMinion.y + Math.sin(v.angleRad) * (originMinion.radius + 8)),
        }
      : computeSpellOrigin(caster.x, caster.y, v.angleRad, v.altExtend, (x, y) =>
          this.terrain.isSolid(x, y)
        );
    const boltIdx = v.remaining;
    const jitterAngle = v.angleRad + ((boltIdx % 3) - 1) * 0.015;
    this.projectiles.push({
      id: this.nextId(`bolt-${boltIdx}`),
      ownerId: v.ownerId,
      spellId: v.spellId,
      name: v.name,
      x: origin.x,
      y: origin.y,
      vx: roundFix(Math.cos(jitterAngle) * BOLT_MUZZLE_SPEED),
      vy: roundFix(Math.sin(jitterAngle) * BOLT_MUZZLE_SPEED),
      radius: 4,
      gravityScale: 0.12,
      windScale: 0.05,
      damage: v.damage,
      healing: 0,
      blastRadius: v.blastRadius,
      knockback: v.knockback,
      element: v.element,
      bouncesLeft: 0,
      fuseFrames: 0,
      homingStrength: 0,
      clusterCount: 0,
      clusterChildRadius: 18,
      clusterChildDamage: 12,
      pierceShield: v.pierceShield,
      isMud: v.isMud,
      raisesUndead: v.raisesUndead,
      spawnsAura: v.spawnsAura,
      spawnsNapalm: v.spawnsNapalm,
      color: v.color,
      ageFrames: 0,
      trail: [],
      isBolt: true,
      volleyId: v.volleyId,
    });
  }

  private spawnWaterDroplets(p: ProjectileEntity): void {
    const count = 12;
    this.spawnBurst(p.x, this.waterY - 2, '#38bdf8', 22);
    for (let i = 0; i < count; i++) {
      const frac = i / (count - 1);
      const a = -Math.PI * 0.88 + frac * Math.PI * 0.76;
      const spd = 5.4 + (i % 4) * 1.1;
      this.projectiles.push({
        id: `${p.id}-drop-${i}`,
        ownerId: p.ownerId,
        spellId: p.spellId,
        name: 'Water Droplet',
        x: p.x,
        y: this.waterY - 6,
        vx: roundFix(Math.cos(a) * spd),
        vy: roundFix(Math.sin(a) * spd),
        radius: 3.5,
        gravityScale: 0.85,
        windScale: 0.3,
        damage: 8,
        healing: 0,
        blastRadius: 16,
        knockback: 6.5,
        element: 'water',
        bouncesLeft: 1,
        fuseFrames: 0,
        homingStrength: 0,
        clusterCount: 0,
        clusterChildRadius: 12,
        clusterChildDamage: 6,
        pierceShield: false,
        isMud: false,
        raisesUndead: false,
        spawnsAura: false,
        spawnsNapalm: false,
        color: '#38bdf8',
        ageFrames: 0,
        trail: [],
        isWaterDroplet: true,
      });
    }
  }

  private stepArrowGuidance(p: ProjectileEntity): void {
    const stage = p.arrowStage ?? 'exhausted';
    if (stage === 'launch') {
      p.vx += this.wind * p.windScale * 0.4;
      p.vy += GRAVITY * 0.35;
      if (p.ageFrames >= 14) {
        p.arrowStage = 'turn';
        p.arrowSpeed = Math.max(9, Math.hypot(p.vx, p.vy));
      }
      return;
    }

    if (stage === 'turn') {
      const tx = p.arrowTargetX ?? p.x;
      const ty = p.arrowTargetY ?? p.y;
      const speed = p.arrowSpeed ?? Math.max(9, Math.hypot(p.vx, p.vy));
      const turnRadius = Math.max(12, p.arrowTurnRadius ?? 185);
      const curAngle = Math.atan2(p.vy, p.vx);
      const desiredAngle = Math.atan2(ty - p.y, tx - p.x);
      let diff = desiredAngle - curAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const maxTurn = speed / turnRadius;
      const stepTurn = Math.max(-maxTurn, Math.min(maxTurn, diff));
      const nextAngle = curAngle + stepTurn;
      p.vx = roundFix(Math.cos(nextAngle) * speed);
      p.vy = roundFix(Math.sin(nextAngle) * speed);

      if (Math.abs(diff) <= maxTurn + 0.04) {
        p.arrowStage = 'lock';
        p.arrowPrevDist = Math.hypot(tx - p.x, ty - p.y);
      }
      return;
    }

    if (stage === 'lock') {
      const tx = p.arrowTargetX ?? p.x;
      const ty = p.arrowTargetY ?? p.y;
      const dist = Math.hypot(tx - p.x, ty - p.y);
      if (p.arrowPrevDist !== undefined && dist > p.arrowPrevDist + 3) {
        const passes = (p.arrowPassesLeft ?? 1) - 1;
        p.arrowPassesLeft = passes;
        if (passes > 0) {
          p.arrowStage = 'turn';
          p.arrowTurnRadius = Math.round((p.arrowTurnRadius ?? 185) * 1.35);
        } else {
          p.arrowStage = 'exhausted';
        }
      }
      p.arrowPrevDist = dist;
      return;
    }

    p.vx += this.wind * p.windScale;
    p.vy += GRAVITY * p.gravityScale;
  }

  private stepFixed(): void {
    this.inStep = true;
    try {
      this.stepFixedImpl();
    } finally {
      this.inStep = false;
    }
  }

  private stepFixedImpl(): void {
    this.frameCounter += 1;
    if (this.phase === 'finished') return;

    // 1. Update Turn Delay, Turn Timer, and Countdown Bank during aiming
    if (this.phase === 'aiming') {
      const active = this.getActiveWizard();
      if (this.turnDelayRemaining > 0) {
        this.turnDelayRemaining = Math.max(0, roundFix(this.turnDelayRemaining - FIXED_DT, 10000));
        this.usingCountdownBank = false;
      } else if (this.turnTimerSeconds > 0) {
        this.turnTimerSeconds = Math.max(0, roundFix(this.turnTimerSeconds - FIXED_DT, 10000));
        this.usingCountdownBank = false;
      } else if (active && active.countdownBankSeconds > 0) {
        this.usingCountdownBank = true;
        active.countdownBankSeconds = Math.max(
          0,
          roundFix(active.countdownBankSeconds - FIXED_DT, 10000)
        );
        if (active.countdownBankSeconds <= 0) {
          this.endTurn();
        }
      } else {
        this.endTurn();
      }
    }

    // 2. Step Wizard gravity, mount sync & water drowning
    for (const w of this.wizards) {
      if (!w.alive) continue;
      if (w.dismountCooldownFrames > 0) w.dismountCooldownFrames -= 1;

      if (w.mountedOnId) {
        const mount = this.minions.find((m) => m.id === w.mountedOnId && m.alive);
        if (!mount) {
          this.dismountRider(w);
        } else {
          const seatY = roundFix(mount.y - mount.radius - 10);
          // If rider hopped upward via High Jump, let gravity pull them back down onto the mount
          if (w.y < seatY - 1 || w.vy < 0) {
            this.stepEntityPhysics(w, GRAVITY);
            if (w.vy >= 0 && w.y >= seatY - 2 && Math.abs(w.x - mount.x) <= mount.radius + 12) {
              w.x = mount.x;
              w.y = seatY;
              w.vx = 0;
              w.vy = 0;
              w.grounded = true;
            }
          } else {
            w.x = mount.x;
            w.y = seatY;
            w.vx = 0;
            w.vy = 0;
            w.grounded = true;
          }
          continue;
        }
      }

      this.stepEntityPhysics(w, w.flying ? 0.08 : GRAVITY);
      if (w.y >= this.waterY - 6 && w.y < this.waterY) {
        const res = applyWaterCleanseAndShieldStrip(w);
        if (res.cleansedBleed) {
          this.spawnFloatingText(w.x, w.y - 24, 'Bleed Cleansed!', '#38bdf8');
        }
      }
      if (w.y >= this.waterY) {
        applyWaterCleanseAndShieldStrip(w);
        this.handleWaterDrown(w);
      }
    }

    if (this.phase === 'aiming') {
      stepBookEntityTriggers(this.asBookContext(), this.getActiveWizard()?.id ?? '');
    }

    // 3. Step Minions & Floating Towers
    for (const m of this.minions) {
      if (!m.alive) continue;
      this.stepEntityPhysics(m, m.flying ? 0.05 : GRAVITY);
      if (m.y >= this.waterY) {
        if (m.waterWalk) {
          m.y = roundFix(this.waterY - m.radius);
          m.vy = 0;
          m.grounded = true;
        } else {
          if (m.riderId) {
            const rider = this.wizards.find((w) => w.id === m.riderId);
            if (rider) this.dismountRider(rider);
          }
          m.alive = false;
          this.spawnBurst(m.x, this.waterY, '#38bdf8', 10);
        }
      }
    }

    for (const t of this.towers) {
      if (t.alive && t.floatingAscent) {
        stepFloatingTower(t, this.wizards, (x, y) => this.terrain.isSolid(x, y));
      }
    }

    // 4. Process Bolt Volleys & Step Projectiles
    if (this.phase === 'resolving') {
      const nextVolleys: PendingBoltVolley[] = [];
      for (const v of this.boltVolleys) {
        if (this.abortedVolleyIds.has(v.volleyId) || v.remaining <= 0) continue;
        if (v.timer <= 0) {
          this.spawnBoltFromVolley(v);
          v.remaining -= 1;
          v.timer = v.intervalFrames;
        } else {
          v.timer -= 1;
        }
        if (v.remaining > 0 && !this.abortedVolleyIds.has(v.volleyId)) {
          nextVolleys.push(v);
        }
      }
      this.boltVolleys = nextVolleys;

      const stillFlying: ProjectileEntity[] = [];
      for (const p of this.projectiles) {
        p.ageFrames += 1;
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 14) p.trail.shift();

        // Ambient elemental trail particles (strictly visual-only RNG!)
        if (p.ageFrames % 2 === 0 && !p.frozenByStaticShield) {
          const pal = ELEMENT_VFX[p.element] ?? ELEMENT_VFX.normal;
          const trailKind: ParticleEffect['kind'] =
            p.element === 'flame'
              ? this.vfxRng() > 0.45
                ? 'spark'
                : 'smoke'
              : p.element === 'frost'
                ? 'snowflake'
                : p.element === 'water'
                  ? 'droplet'
                  : p.element === 'nature'
                    ? 'leaf'
                    : p.element === 'arcane' || p.element === 'light'
                      ? 'star'
                      : 'wisp';
          this.particles.push({
            x: p.x + (this.vfxRng() - 0.5) * 6,
            y: p.y + (this.vfxRng() - 0.5) * 6,
            vx: -p.vx * 0.14 + (this.vfxRng() - 0.5) * 0.7,
            vy: -p.vy * 0.14 + (this.vfxRng() - 0.5) * 0.7,
            radius: trailKind === 'smoke' ? 3 + this.vfxRng() * 3.5 : 1.5 + this.vfxRng() * 2.2,
            color: trailKind === 'smoke' ? pal.smoke : this.vfxRng() > 0.4 ? pal.mid : pal.core,
            alpha: 0.9,
            life: trailKind === 'smoke' ? 22 : 15,
            maxLife: trailKind === 'smoke' ? 22 : 15,
            kind: trailKind,
            rotation: this.vfxRng() * Math.PI * 2,
            spin: (this.vfxRng() - 0.5) * 0.25,
            gravity: trailKind === 'smoke' ? -0.03 : p.element === 'water' ? 0.08 : 0.01,
            additive: trailKind !== 'smoke',
          });
        }

        // Frozen mid-air by Static Shield (Book of Cogs)
        if (p.frozenByStaticShield) {
          if (p.ageFrames < 90) {
            stillFlying.push(p);
          }
          continue;
        }

        // Sticky bomb tracking attached target
        if (p.stickyUnitId) {
          const stuckWiz = this.wizards.find((w) => w.id === p.stickyUnitId && w.alive);
          if (stuckWiz) {
            p.x = stuckWiz.x + 8;
            p.y = stuckWiz.y - 4;
            p.vx = 0;
            p.vy = 0;
          } else {
            p.stickyUnitId = null;
          }
          if (p.fuseFrames > 0 && p.ageFrames >= p.fuseFrames) {
            this.detonateProjectile(p);
          } else {
            stillFlying.push(p);
          }
          continue;
        }

        if (p.arrowStage) {
          this.stepArrowGuidance(p);
        } else {
          p.vx += this.wind * p.windScale;
          p.vy += GRAVITY * p.gravityScale;
        }

        stepBookProjectileEffects(this.asBookContext(), p);
        if (p.frozenByStaticShield) {
          stillFlying.push(p);
          continue;
        }

        if (p.whisperPhaseFrames && p.whisperPhaseFrames > 0) {
          p.whisperPhaseFrames -= 1;
        }

        const steps = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy) / 4));
        let exploded = false;
        let spawnedDroplets = false;

        for (let s = 0; s < steps; s++) {
          p.x = roundFix(p.x + p.vx / steps);
          p.y = roundFix(p.y + p.vy / steps);

          // Water Ball waterline skip -> 12 bouncing water droplets
          if (p.spellId === 'water-ball' && !p.isWaterDroplet && p.y >= this.waterY - 2) {
            this.spawnWaterDroplets(p);
            spawnedDroplets = true;
            break;
          }

          if (p.x < -60 || p.x > this.terrain.width + 60 || p.y > this.waterY + 20) {
            exploded = true;
            break;
          }

          if (p.fuseFrames > 0 && p.ageFrames >= p.fuseFrames) {
            exploded = true;
            break;
          }

          if (p.whisperPhaseFrames && p.whisperPhaseFrames > 0) {
            continue;
          }

          // Check tower hit
          const hitTower = this.towers.find(
            (t) =>
              t.alive &&
              Math.abs(p.x - t.x) <= t.width / 2 + p.radius &&
              p.y >= t.y - t.height / 2 &&
              p.y <= t.y + t.height / 2
          );
          if (hitTower) {
            exploded = true;
            break;
          }

          // Check wizard hit (skip owner on first 12 frames unless point-blank bolt)
          const hitWiz = this.wizards.find(
            (wiz) =>
              wiz.alive &&
              (wiz.id !== p.ownerId || p.ageFrames > 12) &&
              Math.hypot(p.x - wiz.x, p.y - wiz.y) <= 16 + p.radius
          );
          if (hitWiz) {
            if (p.bouncesLeft > 0 && p.fuseFrames > 0 && Math.hypot(p.vx, p.vy) <= 2.8 && p.ageFrames > 3) {
              p.stickyUnitId = hitWiz.id;
              p.vx = 0;
              p.vy = 0;
              break;
            }
            exploded = true;
            break;
          }

          // Check terrain hit
          if (this.terrain.isSolid(p.x, p.y)) {
            if (p.bouncesLeft > 0) {
              const normal = estimateTerrainNormal(
                this.terrain.solidMask,
                this.terrain.width,
                this.terrain.height,
                p.x,
                p.y,
                3
              );
              const refl = reflectVelocity(p.vx, p.vy, normal.nx, normal.ny, 0.58, 0.78);
              p.x = roundFix(p.x + normal.nx * 2.5);
              p.y = roundFix(p.y + normal.ny * 2.5);
              p.vx = refl.vx;
              p.vy = refl.vy;
              if (!refl.stuck) {
                p.bouncesLeft -= 1;
              } else {
                p.vx = 0;
                p.vy = 0;
              }
              break;
            } else {
              exploded = true;
              break;
            }
          }
        }

        if (spawnedDroplets) {
          continue;
        }

        if (exploded) {
          this.detonateProjectile(p);
        } else {
          stillFlying.push(p);
        }
      }

      this.projectiles = stillFlying;
      if (this.projectiles.length === 0 && this.boltVolleys.length === 0) {
        this.abortedVolleyIds.clear();
        if (this.pendingFreeActionResolve) {
          this.pendingFreeActionResolve = false;
          this.phase = 'aiming';
          this.selectFirstCastableSpell();
          this.emitSnapshot();
        } else {
          this.endTurn();
        }
      }
    }

    // 5. Step Transition Pause
    if (this.phase === 'turn-transition') {
      this.transitionFrames -= 1;
      if (this.transitionFrames <= 0) {
        this.beginNextTurn();
      }
    }

    // 6. Update Floating Text & Particles
    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.y += ft.vy;
      ft.life -= 1;
      return ft.life > 0;
    });

    this.particles = this.particles.filter((pt) => {
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += pt.gravity ?? 0.08;
      if (pt.rotation !== undefined && pt.spin !== undefined) {
        pt.rotation += pt.spin;
      }
      pt.life -= 1;
      pt.alpha = Math.max(0, pt.life / pt.maxLife);
      return pt.life > 0;
    });

    this.visualEffects = this.visualEffects.filter((ef) => {
      ef.life -= 1;
      return ef.life > 0;
    });

    // Periodic snapshot for smooth timer ticks
    if (this.frameCounter % 15 === 0) {
      this.emitSnapshot();
    }
  }

  private stepEntityPhysics(
    ent: WizardEntity | MinionEntity,
    grav: number
  ): void {
    const prevX = ent.x;
    const prevY = ent.y;
    const wasGrounded = ent.grounded;
    const halfH = 'radius' in ent ? ent.radius : 12;

    ent.vy = roundFix(Math.min(12, ent.vy + grav));

    const candX = roundFix(Math.max(14, Math.min(this.terrain.width - 14, ent.x + ent.vx)));
    if (!this.terrain.isSolid(candX, ent.y - 2) || !this.terrain.isSolid(candX, ent.y - 10)) {
      ent.x = candX;
    } else {
      ent.vx = 0;
    }
    ent.vx = roundFix(ent.vx * (wasGrounded ? GROUND_DRAG : AIR_DRAG));

    const nextY = roundFix(ent.y + ent.vy);
    ent.standingOnUnitId = null;

    // Unit-on-unit solid-top collision (Laddering)
    let landedOnUnit = false;
    if (ent.vy >= 0) {
      for (const other of this.wizards) {
        if (!other.alive || other.id === ent.id) continue;
        if ('mountedOnId' in ent && ent.mountedOnId === other.id) continue;
        if (other.standingOnUnitId === ent.id || other.mountedOnId === ent.id) continue;
        const otherTop = other.y - 12;
        if (
          Math.abs(other.x - ent.x) <= 18 &&
          prevY + halfH <= otherTop + 6 &&
          nextY + halfH >= otherTop - 2
        ) {
          ent.y = roundFix(otherTop - halfH);
          ent.vy = 0;
          ent.grounded = true;
          ent.standingOnUnitId = other.id;
          landedOnUnit = true;
          break;
        }
      }
      if (!landedOnUnit) {
        for (const other of this.minions) {
          if (!other.alive || other.id === ent.id) continue;
          if ('riderId' in ent && other.id === ent.id) continue;
          if (other.riderId === ent.id || other.standingOnUnitId === ent.id) continue;
          const otherTop = other.y - other.radius;
          if (
            Math.abs(other.x - ent.x) <= other.radius + 7 &&
            prevY + halfH <= otherTop + 6 &&
            nextY + halfH >= otherTop - 2
          ) {
            ent.y = roundFix(otherTop - halfH);
            ent.vy = 0;
            ent.grounded = true;
            ent.standingOnUnitId = other.id;
            landedOnUnit = true;
            break;
          }
        }
      }
    }

    if (!landedOnUnit) {
      if (ent.vy >= 0 && this.terrain.isSolid(ent.x, nextY + halfH)) {
        let surfaceY = nextY;
        for (let i = 0; i < 12; i++) {
          if (!this.terrain.isSolid(ent.x, surfaceY + halfH - 1)) break;
          surfaceY -= 1;
        }
        ent.y = roundFix(surfaceY);
        ent.vy = 0;
        ent.grounded = true;
      } else {
        if (ent.vy < 0 && this.terrain.isSolid(ent.x, nextY - halfH)) {
          ent.vy = 0;
        } else {
          ent.y = nextY;
        }
        ent.grounded = false;
      }
    }

    this.propagateCarriedUnits(ent.id, roundFix(ent.x - prevX), roundFix(ent.y - prevY));
  }

  private detonateProjectile(p: ProjectileEntity): void {
    // Point-blank bolt self-damage safeguard: abort remaining volley shots if a bolt explodes in caster's face
    if (p.isBolt && p.volleyId) {
      const owner = this.wizards.find((w) => w.id === p.ownerId && w.alive);
      if (owner && Math.hypot(owner.x - p.x, owner.y - p.y) <= p.blastRadius + 18) {
        this.abortedVolleyIds.add(p.volleyId);
        this.boltVolleys = this.boltVolleys.filter((v) => v.volleyId !== p.volleyId);
        this.spawnFloatingText(owner.x, owner.y - 30, 'Volley Aborted!', '#fb7185');
      }
    }

    if (p.isMud) {
      this.terrain.addTerrainCircle(p.x, p.y, 24, '#6b5532');
    } else if (p.healing > 0 && p.damage === 0) {
      // Pure heal orb
      for (const wiz of this.wizards) {
        if (wiz.alive && Math.hypot(wiz.x - p.x, wiz.y - p.y) <= p.blastRadius + 14) {
          if (wiz.lichForm && p.element === 'light') {
            this.damageWizard(wiz, 40, p.ownerId, 'light', false);
          } else {
            const healed = Math.min(wiz.maxHp - wiz.hp, p.healing);
            wiz.hp += healed;
            this.spawnFloatingText(wiz.x, wiz.y - 24, `+${healed}`, '#4ade80');
          }
        }
      }
    } else {
      this.applyExplosion(
        p.x,
        p.y,
        p.blastRadius,
        p.damage,
        p.knockback,
        p.ownerId,
        p.element,
        p.pierceShield,
        undefined,
        undefined,
        p.spellId,
        p.isFreshWater,
        p.allowSelfArcane
      );
    }

    if (p.spawnsAura) {
      this.hazards.push({
        id: `haz-${p.id}`,
        ownerId: p.ownerId,
        kind: 'aura',
        x: p.x,
        y: p.y,
        radius: 50,
        damage: 15,
        element: p.element,
        turnsRemaining: 4,
        maxTurns: 4,
        color: p.color,
      });
    }

    if (p.spawnsNapalm) {
      this.hazards.push({
        id: `nap-${p.id}`,
        ownerId: p.ownerId,
        kind: 'napalm',
        x: p.x,
        y: p.y,
        radius: 38,
        damage: 12,
        element: 'flame',
        turnsRemaining: 3,
        maxTurns: 3,
        color: '#f97316',
      });
    }

    // Cluster split children
    if (p.clusterCount > 0) {
      for (let i = 0; i < p.clusterCount; i++) {
        const a = -Math.PI * 0.85 + (i / (p.clusterCount - 1)) * Math.PI * 0.7;
        this.projectiles.push({
          ...p,
          id: `${p.id}-c${i}`,
          x: p.x,
          y: p.y - 8,
          vx: Math.cos(a) * 5.2,
          vy: Math.sin(a) * 6.5,
          radius: 4,
          damage: p.clusterChildDamage,
          blastRadius: p.clusterChildRadius,
          knockback: 4,
          bouncesLeft: 0,
          fuseFrames: 0,
          clusterCount: 0,
          ageFrames: 0,
          trail: [],
        });
      }
    }

    this.spawnElementalExplosion(p.x, p.y, p.blastRadius || 28, p.element);
  }

  applyExplosion(
    cx: number,
    cy: number,
    radius: number,
    baseDamage: number,
    knockback: number,
    ownerId: string,
    element: ProjectileEntity['element'],
    pierceShield: boolean,
    ignoreWizardId?: string,
    ignoreMinionId?: string,
    spellId?: string,
    isFreshWater?: boolean,
    allowSelfArcane?: boolean
  ): void {
    this.emitSound(
      element === 'storm' ? { type: 'lightning' } : { type: 'explosion', element, radius }
    );
    this.terrain.carveCircle(cx, cy, Math.round(radius * 0.72));
    if (element === 'frost' && cy >= this.waterY - 28) {
      this.terrain.addTerrainRect(cx, this.waterY - 4, Math.max(44, radius), 12, '#bae6fd');
    }

    // Damage Towers first & record sheltered wizards (Zero Overflow Damage)
    const shelteredWizardIds = new Set<string>();
    for (const t of this.towers) {
      if (!t.alive) continue;
      const dist = Math.hypot(t.x - cx, t.y - cy);
      if (dist <= radius + 24) {
        if (!pierceShield) {
          for (const wiz of this.wizards) {
            if (
              wiz.alive &&
              Math.abs(t.x - wiz.x) <= 22 &&
              Math.abs(t.y - wiz.y) <= 34
            ) {
              shelteredWizardIds.add(wiz.id);
            }
          }
          const res = applyTowerDamage(t, baseDamage, element);
          if (res.healed > 0) {
            this.spawnFloatingText(t.x, t.y - 26, `+${res.healed} Tower`, '#a78bfa');
          } else if (res.damageDealt > 0) {
            this.spawnFloatingText(t.x, t.y - 26, `-${res.damageDealt}`, '#f97316');
          }
          if (res.destroyed) {
            this.spawnBurst(t.x, t.y, t.color, 18);
            this.addLog(`${t.name} shattered (0 overflow)!`, 'info');
          }
        }
      }
    }

    // Damage Minions (also hits mounts independently of rider for 2x team threat)
    for (const m of this.minions) {
      if (!m.alive || m.id === ignoreMinionId) continue;
      const dist = Math.hypot(m.x - cx, m.y - cy);
      if (dist <= radius + 16) {
        const falloff = Math.max(0.35, 1 - dist / (radius + 32));
        const dmg = Math.max(5, Math.round(baseDamage * falloff));
        this.damageMinion(m, dmg, ownerId, element, knockback * falloff, cx);
      }
    }

    // Damage Wizards
    for (const wiz of this.wizards) {
      if (!wiz.alive || wiz.id === ignoreWizardId) continue;
      if (!pierceShield && shelteredWizardIds.has(wiz.id)) continue;
      const dist = Math.hypot(wiz.x - cx, wiz.y - cy);
      if (dist <= radius + 18) {
        const falloff = Math.max(0.35, 1 - dist / (radius + 26));
        const dmg = Math.max(4, Math.round(baseDamage * falloff));
        const kbMag = knockback * falloff;
        if (wiz.mountedOnId && kbMag >= 6.0) {
          this.dismountRider(wiz);
          this.spawnFloatingText(wiz.x, wiz.y - 34, 'Unseated!', '#fbbf24');
        }
        const ang = Math.atan2(wiz.y - cy - 6, wiz.x - cx);
        wiz.vx = roundFix(wiz.vx + Math.cos(ang) * kbMag);
        wiz.vy = roundFix(wiz.vy + Math.sin(ang) * kbMag - 2.2);
        wiz.grounded = false;
        this.damageWizard(
          wiz,
          dmg,
          ownerId,
          element,
          pierceShield,
          spellId,
          isFreshWater,
          allowSelfArcane
        );
      }
    }
  }

  damageMinion(
    m: MinionEntity,
    rawDmg: number,
    attackerId: string,
    element: ProjectileEntity['element'],
    knockback: number,
    sourceX: number
  ): void {
    if (!m.alive) return;
    if (m.immunities.includes(element)) {
      this.spawnFloatingText(m.x, m.y - 18, 'Immune!', '#fef08a');
      return;
    }
    if (m.healedBy.includes(element)) {
      const heal = Math.min(m.maxHp - m.hp, rawDmg);
      m.hp += heal;
      this.spawnFloatingText(m.x, m.y - 18, `+${heal}`, '#4ade80');
      return;
    }

    let dmg = rawDmg;
    if (m.classification === 'undead' && element === 'light') {
      dmg *= 2;
    }

    const kbDir = m.x >= sourceX ? 1 : -1;
    m.vx = roundFix(m.vx + kbDir * knockback * 0.65);
    m.vy = roundFix(m.vy - Math.max(1.5, knockback * 0.45));
    m.grounded = false;
    m.hp -= dmg;
    this.spawnFloatingText(m.x, m.y - 18, `-${dmg}`, '#f97316');

    if (m.hp <= 0) {
      if (m.riderId) {
        const rider = this.wizards.find((w) => w.id === m.riderId);
        if (rider) this.dismountRider(rider);
      }
      const wasImp = m.isImp;
      const attacker = this.wizards.find((w) => w.id === attackerId);
      if (element === 'death' && m.classification === 'living' && attacker) {
        convertMinionToZombie(m, attacker);
        this.spawnBurst(m.x, m.y, '#a855f7', 16);
        this.spawnFloatingText(m.x, m.y - 26, 'Zombified!', '#c084fc');
        this.addLog(`${m.name} rose under ${attacker.name}'s control!`, 'warn');
        return;
      }

      m.hp = 0;
      m.alive = false;
      if (wasImp) {
        this.applyExplosion(m.x, m.y, 44, 22, 7.5, m.ownerId, 'arcane', false, undefined, m.id);
      }
    }
  }

  damageWizard(
    wiz: WizardEntity,
    rawDmg: number,
    attackerId: string,
    element: ProjectileEntity['element'],
    pierceShield: boolean,
    spellId?: string,
    isFreshWater?: boolean,
    allowSelfArcane?: boolean
  ): void {
    if (!wiz.alive) return;
    if (wiz.invulnTurns > 0) {
      this.spawnFloatingText(wiz.x, wiz.y - 26, 'Immune!', '#fef08a');
      return;
    }

    const monsterAttacker = this.wizards.find((a) => a.id === attackerId);
    if (monsterAttacker?.arcaneMonster && element === 'arcane') {
      rawDmg = Math.round(rawDmg * ARCANE_MONSTER_ARCANE_MULT);
    }
    if (wiz.arcaneMonster && element === 'arcane' && rawDmg > 0) {
      wiz.hp = Math.min(wiz.maxHp, wiz.hp + rawDmg);
      this.spawnFloatingText(wiz.x, wiz.y - 24, `+${rawDmg}`, '#4ade80');
      return;
    }
    const elemRes = resolveWizardElementalDamage({
      wiz,
      rawDmg,
      attackerId,
      element,
      spellId,
      isFreshWater,
      allowSelfArcane,
    });
    if (elemRes.immuneReason) {
      this.spawnFloatingText(wiz.x, wiz.y - 26, elemRes.immuneReason, '#c084fc');
      return;
    }
    if (elemRes.healAmt > 0) {
      wiz.hp += elemRes.healAmt;
      this.spawnFloatingText(wiz.x, wiz.y - 24, `+${elemRes.healAmt}`, '#4ade80');
      return;
    }

    let dmg = elemRes.finalDmg;
    if (wiz.arcaneMonster && dmg > 0) {
      dmg = Math.max(1, dmg - ARCANE_MONSTER_STONE_REDUCTION);
    }
    // Zero Shield caps heavy hits
    if (wiz.zeroShieldTurns > 0 && dmg > 25) {
      dmg = 25;
    }

    if (elemRes.applyBleed) {
      wiz.bleedTurns = elemRes.applyBleed.turns;
      wiz.bleedDamage = elemRes.applyBleed.damage;
      wiz.bleedOwnerId = attackerId;
    }

    // Check sheltering Tower (Zero Overflow Damage!)
    const tower = findShelteringTower(wiz, this.towers);
    if (tower && !pierceShield) {
      const res = applyTowerDamage(tower, dmg, element);
      if (res.healed > 0) {
        this.spawnFloatingText(tower.x, tower.y - 26, `+${res.healed} Tower`, '#a78bfa');
      } else if (res.damageDealt > 0) {
        this.spawnFloatingText(tower.x, tower.y - 26, `-${res.damageDealt}`, '#f97316');
      }
      if (res.destroyed) {
        this.spawnBurst(tower.x, tower.y, tower.color, 18);
      }
      return;
    }

    if (!pierceShield && wiz.shield > 0) {
      const blocked = Math.min(wiz.shield, dmg);
      wiz.shield -= blocked;
      dmg -= blocked;
    }

    if (dmg > 0) {
      wiz.hp -= dmg;
      this.spawnFloatingText(wiz.x, wiz.y - 24, `-${dmg}`, '#ef4444');
      const attacker = this.wizards.find((a) => a.id === attackerId);
      if (attacker && attacker.id !== wiz.id) {
        attacker.damageDealt += dmg;
        const tally = (this.elementDamageBy[attacker.id] ??= {});
        tally[element] = (tally[element] ?? 0) + dmg;
      }
      this.addLog(`${wiz.name} took ${dmg} ${element} damage.`, 'damage');
    } else {
      this.spawnFloatingText(wiz.x, wiz.y - 24, 'Blocked', '#60a5fa');
    }

    if (wiz.hp <= 0) {
      this.handleWizardDeath(wiz, attackerId, element);
    }
  }

  private handleWaterDrown(wiz: WizardEntity): void {
    if (!wiz.alive) return;
    wiz.hp = 0;
    wiz.alive = false;
    this.emitSound({ type: 'splash' });
    this.spawnBurst(wiz.x, this.waterY, '#38bdf8', 24);
    this.spawnFloatingText(wiz.x, this.waterY - 24, 'Drowned!', '#38bdf8');
    this.addLog(`${wiz.name} fell into the ${this.terrain.palette.liquidTop} depths!`, 'warn');
    this.checkWinCondition();
  }

  private handleWizardDeath(
    wiz: WizardEntity,
    attackerId: string,
    element: ProjectileEntity['element']
  ): void {
    // Underdark Soul Jar resurrection (unless Light damage)
    if (
      wiz.familiarBookId === 'underdark' &&
      wiz.familiarLevel > 0 &&
      !wiz.soulJarUsed &&
      wiz.soulJarX !== null &&
      wiz.soulJarY !== null &&
      element !== 'light'
    ) {
      wiz.soulJarUsed = true;
      wiz.x = wiz.soulJarX;
      wiz.y = wiz.soulJarY;
      wiz.hp = wiz.familiarLevel * 20;
      wiz.vx = 0;
      wiz.vy = 0;
      this.spawnBurst(wiz.x, wiz.y, '#a855f7', 26);
      this.spawnFloatingText(wiz.x, wiz.y - 28, `Soul Jar (+${wiz.hp} HP)!`, '#c084fc');
      this.addLog(`${wiz.name} resurrected at their Soul Jar (${wiz.hp} HP)!`, 'heal');
      return;
    }

    wiz.hp = 0;
    wiz.alive = false;
    const attacker = this.wizards.find((a) => a.id === attackerId);
    if (attacker && attacker.id !== wiz.id) attacker.kills += 1;
    this.spawnBurst(wiz.x, wiz.y, wiz.color, 28);
    this.addLog(`${wiz.name} has been defeated!`, 'warn');
    this.checkWinCondition();
  }

  endTurn(): void {
    const wid = this.getActiveWizard()?.id ?? '';
    this.recorded(
      () => ({ type: 'packet', packet: { type: 'END_TURN', wizardId: wid } }),
      () => this.endTurnImpl()
    );
  }

  private endTurnImpl(): void {
    if (this.phase === 'finished') return;
    const endingWiz = this.getActiveWizard();
    if (endingWiz && this.turnNumber === 1) {
      for (const t of this.towers) {
        if (t.alive && t.isWatchtower && t.ownerId === endingWiz.id && t.crumbleOnTurn === 1) {
          t.alive = false;
          t.hp = 0;
          this.applyExplosion(t.x, t.y, 44, 30, 8, 'watchtower', 'stone', false);
          this.spawnBurst(t.x, t.y, '#94a3b8', 18);
          this.addLog(`${endingWiz.name}'s Watchtower crumbled!`, 'warn');
        }
      }
    }
    if (this.checkWinCondition()) return;
    this.phase = 'turn-transition';
    this.transitionFrames = 24;
    this.emitSnapshot();
  }

  private beginNextTurn(): void {
    if (this.phase === 'finished') return;

    // Advance to next living wizard
    const total = this.wizards.length;
    let nextIdx = this.activeWizardIndex;
    for (let step = 1; step <= total; step++) {
      const candidate = (this.activeWizardIndex + step) % total;
      if (this.wizards[candidate].alive) {
        nextIdx = candidate;
        if (candidate <= this.activeWizardIndex) {
          this.turnNumber += 1;
          if (this.turnNumber > MAX_TURNS_DRAW && !this.settings.sandbox) {
            this.phase = 'finished';
            this.winnerLabel = 'Draw — 60-Turn Limit Reached!';
            this.addLog(this.winnerLabel, 'victory');
            this.emitSnapshot();
            return;
          }
          this.wind =
            this.settings.windEnabled === false
              ? 0
              : roundFix(Math.max(-0.085, Math.min(0.085, this.wind + randRange(this.rng, -0.025, 0.025))));
          if (this.turnNumber === 1) {
            this.spawnWatchtowers();
          }
          if (this.turnNumber >= 1) {
            this.processRoundStartEffects();
          }
        }
        break;
      }
    }

    this.activeWizardIndex = nextIdx;
    const active = this.getActiveWizard();
    if (!active || !active.alive) {
      this.checkWinCondition();
      return;
    }

    // Tick active wizard's cooldowns & buffs (only from Turn 1 onward)
    if (this.turnNumber >= 1) {
      for (const k of Object.keys(active.cooldowns)) {
        if (active.cooldowns[k] > 0) active.cooldowns[k] -= 1;
      }
      if (active.invulnTurns > 0) active.invulnTurns -= 1;
      if (active.energiserTurns > 0) active.energiserTurns -= 1;
      if (active.flameShieldTurns > 0) active.flameShieldTurns -= 1;
      if (active.windShieldTurns > 0) active.windShieldTurns -= 1;
      if (active.staticShieldTurns > 0) active.staticShieldTurns -= 1;
      if (active.stormShieldTurns > 0) active.stormShieldTurns -= 1;
      if (active.bearFormTurns > 0) active.bearFormTurns -= 1;
      if (active.santaFormTurns > 0) active.santaFormTurns -= 1;
      if (active.apparitionTurns > 0) active.apparitionTurns -= 1;
      if (active.zeroShieldTurns > 0) active.zeroShieldTurns -= 1;
      if (active.frozenTurns > 0) active.frozenTurns -= 1;
      if (active.chilledTurns > 0) active.chilledTurns -= 1;

      if (active.bleedTurns > 0) {
        active.bleedTurns -= 1;
        const bleedDmg = active.bleedDamage || 8;
        active.hp -= bleedDmg;
        this.spawnFloatingText(active.x, active.y - 26, `-${bleedDmg} Bleed`, '#e11d48');
        if (active.hp <= 0) {
          this.handleWizardDeath(active, active.bleedOwnerId ?? 'bleed', 'blood');
        }
      }

      if (active.familiarBookId === 'overlight' && active.familiarLevel > 0) {
        const gain = active.familiarLevel;
        active.shield = Math.min(50, active.shield + gain);
      }
    }

    active.lastTurnSnapshot = {
      x: active.x,
      y: active.y,
      hp: active.hp,
      shield: active.shield,
    };

    if (this.turnNumber >= 1) {
      // Reset active player's minions for direct C/N control & apply -5 HP Undead decay
      for (const m of this.minions) {
        if (!m.alive || m.ownerId !== active.id) continue;
        m.actedThisTurn = false;
        m.spawnedThisTurn = false;
        if (m.classification === 'undead') {
          m.hp -= 5;
          this.spawnFloatingText(m.x, m.y - 18, '-5 Undead', '#a855f7');
          if (m.hp <= 0) {
            if (m.riderId) {
              const rider = this.wizards.find((w) => w.id === m.riderId);
              if (rider) this.dismountRider(rider);
            }
            m.hp = 0;
            m.alive = false;
            this.addLog(`${m.name} withered from Undead decay.`, 'warn');
          }
        }
      }
    }

    const timepieceBonus =
      active.familiarBookId === 'cogs' && active.familiarLevel > 0
        ? Math.max(1, Math.floor(this.settings.turnSeconds / 5))
        : 0;
    this.selectedUnitId = active.id;
    this.selectedMinionAbilityId = null;
    this.turnTimerSeconds = this.settings.turnSeconds + timepieceBonus;
    this.turnDelayRemaining = this.settings.turnDelaySeconds;
    this.usingCountdownBank = false;
    this.cycleIndex = 0;
    this.phase = 'aiming';
    this.selectFirstCastableSpell();
    this.checkWinCondition();
    this.captureFullTurnSnapshot();
    this.emitSnapshot();
    this.onTurnComplete?.({
      turnNumber: this.turnNumber,
      activeWizardIndex: this.activeWizardIndex,
      frameTick: this.frameCounter,
      hash: hashEngineState(this),
    });
  }

  private processRoundStartEffects(): void {
    if (this.settings.dynamicSpellbooks && this.turnNumber >= 2) {
      for (const w of this.wizards) {
        if (!w.alive || w.arcaneMonster) continue;
        w.spellIds = dynamicSwap(w.spellIds, this.spellById, this.bookById, this.settings, this.rng);
      }
      this.addLog('Dynamic Spellbooks rotated 1 spell for each Arcanist.', 'info');
    }
    // Seasonal effects
    if (this.arenaSeason === 'spring') {
      for (const w of this.wizards) {
        if (w.alive) w.hp = Math.min(w.maxHp, w.hp + 10);
      }
    }

    // Tick portals & traps lifetimes
    for (const p of this.portals) {
      if (!p.alive) continue;
      p.turnsRemaining -= 1;
      if (p.turnsRemaining <= 0) p.alive = false;
    }
    this.portals = this.portals.filter((p) => p.alive);

    for (const tr of this.traps) {
      if (!tr.alive) continue;
      tr.turnsRemaining -= 1;
      if (tr.turnsRemaining <= 0) tr.alive = false;
    }
    this.traps = this.traps.filter((tr) => tr.alive);

    // Towers heal/decay
    for (const t of this.towers) {
      if (!t.alive) continue;
      if (t.healPerTurn > 0) {
        t.hp = Math.min(t.maxHp, t.hp + t.healPerTurn);
        const owner = this.wizards.find((w) => w.id === t.ownerId && w.alive);
        if (owner && Math.abs(owner.x - t.x) < 28) {
          owner.hp = Math.min(owner.maxHp, owner.hp + t.healPerTurn);
        }
      }
    }

    // Aura Stacking: Den of Darkness, Swarm/Sand Mite, and Lichdom project independent auras
    const auraSources: Array<{
      sourceId: string;
      ownerId: string;
      x: number;
      y: number;
      radius: number;
      damage: number;
    }> = [];
    for (const t of this.towers) {
      if (t.alive && t.hasDecayAura) {
        auraSources.push({ sourceId: t.id, ownerId: t.ownerId, x: t.x, y: t.y, radius: 56, damage: 15 });
      }
    }
    for (const m of this.minions) {
      if (m.alive && m.hasDecayAura) {
        auraSources.push({ sourceId: m.id, ownerId: m.ownerId, x: m.x, y: m.y, radius: 52, damage: 15 });
      }
    }
    for (const w of this.wizards) {
      if (w.alive && w.lichForm) {
        auraSources.push({ sourceId: w.id, ownerId: w.id, x: w.x, y: w.y, radius: 52, damage: 15 });
      }
    }

    for (const src of auraSources) {
      for (const wiz of this.wizards) {
        if (!wiz.alive || wiz.id === src.sourceId || wiz.id === src.ownerId) continue;
        if (Math.hypot(wiz.x - src.x, wiz.y - src.y) <= src.radius + 14) {
          this.damageWizard(wiz, src.damage, src.ownerId, 'death', false);
        }
      }
      for (const m of this.minions) {
        if (!m.alive || m.id === src.sourceId || m.ownerId === src.ownerId) continue;
        if (Math.hypot(m.x - src.x, m.y - src.y) <= src.radius + m.radius) {
          this.damageMinion(m, src.damage, src.ownerId, 'death', 0, src.x);
        }
      }
    }

    // Hazards tick
    const nextHazards: HazardEntity[] = [];
    for (const h of this.hazards) {
      h.turnsRemaining -= 1;
      for (const wiz of this.wizards) {
        if (!wiz.alive) continue;
        const d = Math.hypot(wiz.x - h.x, wiz.y - h.y);
        if (h.kind === 'black-hole' && d < h.radius * 1.5) {
          const pullAng = Math.atan2(h.y - wiz.y, h.x - wiz.x);
          wiz.vx += Math.cos(pullAng) * 4.5;
          wiz.vy += Math.sin(pullAng) * 4.5 - 1.5;
          wiz.grounded = false;
        }
        if (d <= h.radius + 14) {
          this.damageWizard(wiz, h.damage, h.ownerId, h.element, false);
        }
      }
      for (const m of this.minions) {
        if (!m.alive) continue;
        const d = Math.hypot(m.x - h.x, m.y - h.y);
        if (d <= h.radius + m.radius) {
          this.damageMinion(m, h.damage, h.ownerId, h.element, 0, h.x);
        }
      }
      if (h.turnsRemaining > 0) nextHazards.push(h);
    }
    this.hazards = nextHazards;

    // Converging Armageddon triggers at Turn >= armageddonTurn
    if (
      this.settings.armageddon !== 'none' &&
      this.turnNumber >= this.settings.armageddonTurn
    ) {
      if (this.turnNumber === this.settings.armageddonTurn) {
        this.addLog(
          `ARMAGEDDON BEGINS: ${this.settings.armageddon.replace(/-/g, ' ').toUpperCase()}!`,
          'warn'
        );
      }
      this.triggerConvergingArmageddon();
    }
  }

  private pickConvergingStrikeXs(count: number): number[] {
    const turnsIn = Math.max(0, this.turnNumber - this.settings.armageddonTurn);
    // Progressively converge inward from outer edges (0.06..0.16 & 0.84..0.94 -> 0.40..0.60)
    const conv = Math.min(1, turnsIn / 8);
    const leftMin = 0.06 + conv * 0.3;
    const leftMax = 0.16 + conv * 0.28;
    const rightMin = 0.84 - conv * 0.28;
    const rightMax = 0.94 - conv * 0.3;

    const xs: number[] = [];
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      const ratio = fromLeft
        ? randRange(this.rng, leftMin, leftMax)
        : randRange(this.rng, rightMin, rightMax);
      xs.push(Math.round(Math.max(48, Math.min(this.terrain.width - 48, this.terrain.width * ratio))));
    }
    this.lastArmageddonStrikeXs = xs;
    return xs;
  }

  private triggerConvergingArmageddon(): void {
    const arm = this.settings.armageddon;
    const activeWiz = this.getActiveWizard();

    if (arm === 'rising-water') {
      this.lastArmageddonStrikeXs = [Math.round(this.terrain.width / 2)];
      this.waterY = Math.max(140, this.waterY - 22);
      return;
    }

    if (arm === 'fissure-quake') {
      const xs = this.pickConvergingStrikeXs(2);
      for (const fx of xs) {
        this.terrain.carveFissure(fx, 18);
      }
      return;
    }

    if (arm === 'volcano-eruption') {
      // Volcano scales with active player's Familiar level
      const famLv = activeWiz?.familiarLevel ?? 0;
      const dmg = 18 + famLv * 5;
      const radius = 34 + famLv * 4;
      const xs = this.pickConvergingStrikeXs(2 + (famLv >= 3 ? 1 : 0));
      for (const sx of xs) {
        const sy = this.terrain.findGroundY(sx, 20) ?? this.waterY - 20;
        this.applyExplosion(sx, sy, radius, dmg, 7.5, 'armageddon', 'flame', false);
        this.spawnBurst(sx, sy, '#ef4444', 18);
      }
      return;
    }

    if (arm === 'arcane-arrows') {
      // Fires upward from below waterline, harmless to active turn caster
      const xs = this.pickConvergingStrikeXs(4);
      const immuneId = activeWiz?.id;
      for (const sx of xs) {
        const sy = this.terrain.findGroundY(sx, Math.max(40, this.waterY - 220)) ?? this.waterY - 40;
        this.applyExplosion(
          sx,
          sy,
          28,
          16,
          5.5,
          immuneId ?? 'armageddon',
          'arcane',
          false,
          immuneId,
          undefined,
          'arcane-arrow',
          false,
          false
        );
        this.spawnBurst(sx, this.waterY - 8, '#c084fc', 14);
      }
      return;
    }

    if (arm === 'sky-ray') {
      const xs = this.pickConvergingStrikeXs(2);
      for (const sx of xs) {
        const sy = this.terrain.findGroundY(sx, 8) ?? this.waterY - 16;
        this.applyExplosion(sx, sy, 36, 26, 6, 'armageddon', 'light', true);
        this.spawnBurst(sx, sy, '#fde047', 18);
      }
      return;
    }

    if (arm === 'summon-monkeys' && activeWiz) {
      const xs = this.pickConvergingStrikeXs(1);
      const sx = xs[0];
      const sy = (this.terrain.findGroundY(sx, 20) ?? this.waterY - 40) - 16;
      const currentOwned = this.minions.filter(
        (m) => m.alive && m.ownerId === activeWiz.id
      ).length;
      if (currentOwned < getMaxMinionCap(activeWiz)) {
        const monkey = createMinionEntity(
          this.nextId('monkey'),
          activeWiz,
          'summon-monkey',
          this.spellById.get('summon-monkey'),
          sx,
          sy,
          activeWiz.color
        );
        this.minions.push(monkey);
        this.spawnBurst(sx, sy, '#14b8a6', 14);
      } else {
        this.applyExplosion(sx, sy, 28, 15, 4, 'armageddon', 'nature', false);
      }
      return;
    }

    if (arm === 'summon-wolf') {
      const xs = this.pickConvergingStrikeXs(1);
      const sx = xs[0];
      const sy = (this.terrain.findGroundY(sx, 20) ?? this.waterY - 40) - 16;
      const baseOwner = activeWiz ?? this.wizards[0];
      if (baseOwner) {
        const neutralOwner = {
          ...baseOwner,
          id: 'armageddon',
          team: -1,
          familiarBookId: null,
          familiarLevel: 0,
        };
        const wolf = createMinionEntity(
          this.nextId('wolf'),
          neutralOwner,
          'summon-wolf',
          undefined,
          sx,
          sy,
          '#94a3b8'
        );
        this.minions.push(wolf);
        this.spawnBurst(sx, sy, '#22c55e', 14);
      }
      return;
    }

    if (arm === 'presents') {
      const xs = this.pickConvergingStrikeXs(2);
      for (const sx of xs) {
        const sy = (this.terrain.findGroundY(sx, 20) ?? this.waterY - 26) - 10;
        this.traps.push({
          id: this.nextId('present'),
          ownerId: 'armageddon',
          team: -1,
          kind: 'present',
          x: sx,
          y: sy,
          radius: 16,
          damage: 0,
          invisibleToEnemies: false,
          turnsRemaining: 4,
          color: '#f43f5e',
          alive: true,
        });
        this.spawnBurst(sx, sy, '#f43f5e', 10);
      }
      return;
    }

    if (arm === 'duplication' && activeWiz) {
      const xs = this.pickConvergingStrikeXs(1);
      const sx = xs[0];
      const sy = (this.terrain.findGroundY(sx, 20) ?? this.waterY - 40) - 16;
      const currentOwned = this.minions.filter(
        (m) => m.alive && m.ownerId === activeWiz.id
      ).length;
      if (currentOwned < getMaxMinionCap(activeWiz)) {
        const phantom = createMinionEntity(
          this.nextId('phantom'),
          activeWiz,
          'summon-dark-knight',
          this.spellById.get('summon-dark-knight'),
          sx,
          sy,
          activeWiz.color
        );
        phantom.name = 'Phantom Clone';
        phantom.hp = 40;
        phantom.maxHp = 40;
        this.minions.push(phantom);
        this.spawnBurst(sx, sy, '#94a3b8', 16);
      }
      return;
    }

    if (arm === 'storm') {
      const xs = this.pickConvergingStrikeXs(2);
      this.emitSound({ type: 'lightning' });
      for (const sx of xs) {
        const sy = this.terrain.findGroundY(sx, 8) ?? this.waterY - 20;
        this.applyExplosion(sx, sy, 34, 24, 6.5, 'armageddon', 'storm', false);
        this.spawnBurst(sx, sy, '#38bdf8', 18);
      }
      return;
    }

    if (arm === 'rain-of-clams') {
      const xs = this.pickConvergingStrikeXs(3);
      for (const sx of xs) {
        const sy = this.terrain.findGroundY(sx, 8) ?? this.waterY - 16;
        this.applyExplosion(sx, sy, 36, 16, 11, 'armageddon', 'water', false);
        this.spawnBurst(sx, sy, '#06b6d4', 16);
      }
      return;
    }

    if (arm === 'acid-storm') {
      const xs = this.pickConvergingStrikeXs(4);
      for (const sx of xs) {
        const sy = this.terrain.findGroundY(sx, 8) ?? this.waterY - 16;
        this.applyExplosion(sx, sy, 28, 14, 4, 'armageddon', 'nature', false);
        this.spawnBurst(sx, sy, '#84cc16', 14);
      }
      return;
    }

    if (arm === 'blizzard') {
      const xs = this.pickConvergingStrikeXs(3);
      for (const sx of xs) {
        const sy = this.terrain.findGroundY(sx, 8) ?? this.waterY - 16;
        this.applyExplosion(sx, sy, 32, 16, 5, 'armageddon', 'frost', false);
        this.spawnBurst(sx, sy, '#bae6fd', 14);
      }
      return;
    }

    if (
      arm === 'comet-shower' ||
      arm === 'arcane-meteor' ||
      arm === 'shooting-stars' ||
      arm === 'rain-of-chaos'
    ) {
      const count = arm === 'rain-of-chaos' ? 4 : 2;
      const dmg = arm === 'rain-of-chaos' ? 15 : 28;
      const rad = arm === 'rain-of-chaos' ? 28 : 44;
      const kb = arm === 'arcane-meteor' ? 10 : 7;
      const xs = this.pickConvergingStrikeXs(count);
      for (const sx of xs) {
        const sy = this.terrain.findGroundY(sx, 8) ?? this.waterY - 20;
        this.applyExplosion(sx, sy, rad, dmg, kb, 'armageddon', 'arcane', false);
        this.spawnBurst(sx, sy, '#a855f7', 18);
      }
      return;
    }

    // Default fiery barrage: meteor-rain / rain-of-fire
    const xs = this.pickConvergingStrikeXs(3);
    for (const sx of xs) {
      const sy = this.terrain.findGroundY(sx, 8) ?? this.waterY - 20;
      this.applyExplosion(sx, sy, 38, 22, 6, 'armageddon', 'flame', false);
      this.spawnBurst(sx, sy, '#f97316', 18);
    }
  }

  surrenderWizard(wizardId: string): void {
    this.recorded(
      () => ({ type: 'packet', packet: { type: 'SURRENDER', wizardId } }),
      () => this.surrenderWizardImpl(wizardId)
    );
  }

  private surrenderWizardImpl(wizardId: string): void {
    const w = this.wizards.find((x) => x.id === wizardId);
    if (!w || !w.alive) return;
    w.hp = 0;
    w.alive = false;
    this.addLog(`${w.name} surrendered.`, 'warn');
    this.checkWinCondition();
    if (this.phase !== 'finished' && this.getActiveWizard()?.id === wizardId) {
      this.endTurn();
    }
    this.emitSnapshot();
  }

  private checkWinCondition(): boolean {
    if (this.settings.sandbox) return false;
    const living = this.wizards.filter((w) => w.alive);
    const livingTeams = new Set(living.map((w) => w.team));
    if (living.length === 0) {
      this.phase = 'finished';
      this.winnerLabel = 'Draw — All Arcanists Fell!';
      this.addLog(this.winnerLabel, 'victory');
      this.emitSound({ type: 'victory' });
      this.emitSnapshot();
      this.onTurnComplete?.({
        turnNumber: this.turnNumber,
        activeWizardIndex: this.activeWizardIndex,
        frameTick: this.frameCounter,
        hash: hashEngineState(this),
      });
      return true;
    } else if (livingTeams.size === 1) {
      this.phase = 'finished';
      this.winnerLabel =
        this.settings.gameMode === 'teams'
          ? `Team ${living[0].team} Wins!`
          : `${living[0].name} Wins the Match!`;
      this.addLog(this.winnerLabel, 'victory');
      this.emitSound({ type: 'victory' });
      this.emitSnapshot();
      this.onTurnComplete?.({
        turnNumber: this.turnNumber,
        activeWizardIndex: this.activeWizardIndex,
        frameTick: this.frameCounter,
        hash: hashEngineState(this),
      });
      return true;
    }
    return false;
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      id: this.nextId('ft'),
      x,
      y,
      vy: -0.7,
      text,
      color,
      life: 54,
      maxLife: 54,
    });
  }

  private spawnElementalExplosion(
    x: number,
    y: number,
    blastRadius: number,
    element: DamageElement
  ): void {
    const pal = ELEMENT_VFX[element] ?? ELEMENT_VFX.normal;
    const rad = Math.max(24, blastRadius);
    const seed = Math.floor(this.vfxRng() * 10000);

    // Primary expanding shockwave
    this.visualEffects.push({
      kind: 'shockwave',
      x,
      y,
      radius: rad * 1.45,
      color: pal.mid,
      secondaryColor: pal.core,
      life: 20,
      maxLife: 20,
      seed,
    });

    // Secondary dramatic flash depending on element
    if (element === 'storm') {
      const boltCount = 2;
      for (let i = 0; i < boltCount; i++) {
        const a = -Math.PI / 2 + (this.vfxRng() - 0.5) * 1.1;
        this.visualEffects.push({
          kind: 'lightning',
          x,
          y,
          x2: x + Math.cos(a) * (rad * 2.2),
          y2: y + Math.sin(a) * (rad * 2.2),
          radius: rad,
          color: pal.core,
          secondaryColor: pal.mid,
          life: 14,
          maxLife: 14,
          seed: seed + i * 31,
        });
      }
    } else if (element === 'arcane' || element === 'light' || element === 'death') {
      this.visualEffects.push({
        kind: 'nova',
        x,
        y,
        radius: rad * 1.2,
        color: pal.mid,
        secondaryColor: pal.core,
        life: 18,
        maxLife: 18,
        seed: seed + 17,
      });
    }

    // Smoke / mist billow
    const smokeCount = Math.min(14, Math.max(6, Math.round(rad / 5)));
    for (let i = 0; i < smokeCount; i++) {
      const a = this.vfxRng() * Math.PI * 2;
      const spd = 0.4 + this.vfxRng() * 2.0;
      const maxLife = 26 + Math.floor(this.vfxRng() * 18);
      this.particles.push({
        x: x + (this.vfxRng() - 0.5) * 10,
        y: y + (this.vfxRng() - 0.5) * 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 0.6,
        radius: 4 + this.vfxRng() * Math.max(4, rad * 0.14),
        color: pal.smoke,
        alpha: 0.72,
        life: maxLife,
        maxLife,
        kind: 'smoke',
        gravity: -0.04,
        additive: false,
      });
    }

    // Crisp elemental sparks / shards / droplets / snowflakes
    const burstCount = Math.min(28, Math.max(12, Math.round(rad / 2.4)));
    const particleKind: ParticleEffect['kind'] =
      element === 'frost'
        ? 'snowflake'
        : element === 'water'
          ? 'droplet'
          : element === 'stone'
            ? 'shard'
            : element === 'nature'
              ? 'leaf'
              : element === 'arcane' || element === 'light'
                ? 'star'
                : 'spark';
    for (let i = 0; i < burstCount; i++) {
      const a = (i / burstCount) * Math.PI * 2 + (this.vfxRng() - 0.5) * 0.35;
      const spd = 1.6 + this.vfxRng() * (2.6 + rad * 0.06);
      const maxLife = 18 + Math.floor(this.vfxRng() * 18);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 1.1,
        radius: 2 + this.vfxRng() * 3.4,
        color: this.vfxRng() > 0.35 ? pal.mid : pal.core,
        alpha: 1,
        life: maxLife,
        maxLife,
        kind: particleKind,
        rotation: a,
        spin: (this.vfxRng() - 0.5) * 0.35,
        gravity: element === 'stone' ? 0.18 : element === 'water' ? 0.14 : 0.07,
        additive: particleKind !== 'shard' && particleKind !== 'leaf',
      });
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + this.vfxRng() * 0.4;
      const spd = 1.2 + this.vfxRng() * 4.2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 1.2,
        radius: 2 + this.vfxRng() * 3.5,
        color,
        alpha: 1,
        life: 24 + Math.floor(this.vfxRng() * 18),
        maxLife: 42,
      });
    }
  }

  applyTurnActionPacket(packet: TurnActionPacket): void {
    if (packet.type === 'MOVE_POS' || packet.type === 'MOVE_MINION') {
      this.recorded(() => ({ type: 'packet', packet }), () => undefined);
    }
    if (packet.type === 'MOVE_POS') {
      const w = this.wizards.find((x) => x.id === packet.wizardId);
      if (w) {
        w.x = packet.x;
        w.y = packet.y;
        w.vx = packet.vx;
        w.vy = packet.vy;
        w.facing = packet.facing;
        w.grounded = packet.grounded;
      }
    } else if (packet.type === 'MOVE_INPUT') {
      if (this.getActiveWizard()?.id === packet.wizardId) {
        this.moveSelectedUnit(packet.dx, packet.jump);
      }
    } else if (packet.type === 'CAST_SPELL') {
      this.castSpell(
        packet.wizardId,
        packet.spellId,
        packet.angleRad,
        packet.power,
        packet.targetX,
        packet.targetY,
        { altExtend: packet.altExtend, fuseSeconds: packet.fuseSeconds }
      );
    } else if (packet.type === 'SELECT_UNIT') {
      if (this.getActiveWizard()?.id === packet.wizardId) {
        this.selectUnit(packet.unitId);
      }
    } else if (packet.type === 'MOVE_MINION') {
      const m = this.minions.find((x) => x.id === packet.minionId && x.ownerId === packet.wizardId);
      if (m) {
        m.x = packet.x;
        m.y = packet.y;
        m.vx = packet.vx;
        m.vy = packet.vy;
        m.facing = packet.facing;
        m.grounded = packet.grounded;
      }
    } else if (packet.type === 'MINION_ABILITY') {
      this.castMinionAbility(
        packet.wizardId,
        packet.minionId,
        packet.abilityId,
        packet.angleRad,
        packet.power,
        packet.targetX,
        packet.targetY
      );
    } else if (packet.type === 'UPGRADE_FAMILIAR') {
      this.upgradeFamiliar(packet.wizardId);
    } else if (packet.type === 'FLIP_FACING') {
      this.flipFacingImpl(packet.wizardId);
    } else if (packet.type === 'END_TURN') {
      if (this.getActiveWizard()?.id === packet.wizardId) {
        this.endTurn();
      }
    } else if (packet.type === 'SURRENDER') {
      this.surrenderWizard(packet.wizardId);
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    viewWidth: number,
    viewHeight: number,
    camX: number,
    camY: number,
    zoom: number,
    aim: AimOverlayState
  ): void {
    const { palette, width: worldW, height: worldH } = this.terrain;

    // 1. Multi-layer Parallax Sky Backdrop
    drawParallaxBackdrop(
      ctx,
      this.terrain.mapStyle,
      palette,
      viewWidth,
      viewHeight,
      camX,
      camY,
      this.frameCounter / 60
    );

    ctx.save();
    ctx.translate(viewWidth / 2, viewHeight / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // Subtle soft atmospheric vignette beyond arena edges (no hard border or wireframe)
    const leftEdgeGrad = ctx.createLinearGradient(-160, 0, 0, 0);
    leftEdgeGrad.addColorStop(0, 'rgba(6, 9, 18, 0.55)');
    leftEdgeGrad.addColorStop(1, 'rgba(6, 9, 18, 0)');
    ctx.fillStyle = leftEdgeGrad;
    ctx.fillRect(-1200, -400, 1200, worldH + 900);

    const rightEdgeGrad = ctx.createLinearGradient(worldW, 0, worldW + 160, 0);
    rightEdgeGrad.addColorStop(0, 'rgba(6, 9, 18, 0)');
    rightEdgeGrad.addColorStop(1, 'rgba(6, 9, 18, 0.55)');
    ctx.fillStyle = rightEdgeGrad;
    ctx.fillRect(worldW, -400, 1200, worldH + 900);

    // 2. Destructible Terrain Bitmap
    if (this.terrain.canvas) {
      ctx.drawImage(this.terrain.canvas, 0, 0);
    }

    // 3. Persistent Hazards, Portals & Traps
    const activeWiz = this.getActiveWizard();
    const timeSec = this.frameCounter / 60;
    drawHazardsPortalsTraps(ctx, this.hazards, this.portals, this.traps, activeWiz?.id, timeSec);

    // 4. Towers
    for (const t of this.towers) {
      if (!t.alive) continue;
      drawTowerEntity(ctx, t, timeSec);
    }

    // 5. Minions
    for (const m of this.minions) {
      if (!m.alive) continue;
      drawMinionEntity(ctx, m, this.selectedUnitId === m.id, timeSec);
    }

    // 6. Wizards
    const ntpsHideEnemies = this.settings.ntps && this.turnNumber === 0;
    if (ntpsHideEnemies && activeWiz) {
      const half = worldW / 2;
      const activeIdx = this.wizards.findIndex((x) => x.id === activeWiz.id);
      const isLeft = activeIdx >= 0 && activeIdx < this.wizards.length / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(34, 197, 94, 0.08)';
      ctx.fillRect(isLeft ? 0 : half, 0, half, worldH);
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.6)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(half, 0);
      ctx.lineTo(half, worldH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#86efac';
      ctx.font = 'bold 14px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.fillText('SECRET SPAWN ZONE (NTPS)', isLeft ? half * 0.5 : half * 1.5, 42);
      ctx.restore();
    }

    for (const w of this.wizards) {
      if (!w.alive) continue;
      if (ntpsHideEnemies && activeWiz && w.id !== activeWiz.id && w.team !== activeWiz.team) {
        continue;
      }
      const isCurrent = activeWiz?.id === w.id && this.selectedUnitId === w.id;
      const bookAccent = w.familiarBookId
        ? this.bookById.get(w.familiarBookId)?.accentColor ?? w.color
        : w.color;

      // Floating Familiar Spirit beside wizard + Ground contact shadow + shields
      drawWizardFamiliar(ctx, w, bookAccent, timeSec);
      drawWizardAuras(ctx, w, isCurrent, timeSec);

      // Animated Paper-Doll Wizard Outfit
      drawWizardOutfit(ctx, w.x, w.y, w.facing, w.outfit ?? DEFAULT_WIZARD_OUTFIT, {
        primaryFallback: w.color,
        lichForm: w.lichForm,
        flying: w.flying || w.shiningPowerActive,
        walking: Math.abs(w.vx) > 0.25 && w.grounded,
        casting: isCurrent && aim.isCharging,
        timeSec,
      });
    }

    // 7. Authentic Arcanists Aim Trajectory / Tapered Power Bar / Range & Placement Overlay
    const selectedMinion = this.getSelectedMinion();
    if (
      activeWiz &&
      activeWiz.alive &&
      this.phase === 'aiming' &&
      activeWiz.controller === 'human'
    ) {
      const cfg = this.combatById.get(aim.selectedSpellId) ?? null;
      const prevShot = activeWiz.lastShot ?? aim.lastShot;
      const archetype = cfg?.archetype ?? null;
      const origin = computeSpellOrigin(activeWiz.x, activeWiz.y, aim.angleRad, aim.altExtend, (x, y) =>
        this.terrain.isSolid(x, y)
      );
      const previewPower = archetype === 'projectile-bolt' ? 90 : aim.power;
      const launchSpeed =
        archetype === 'projectile-bolt'
          ? BOLT_MUZZLE_SPEED
          : (previewPower / 100) * MAX_LAUNCH_SPEED;
      const targetValidation =
        cfg && cfg.archetype.startsWith('targeted')
          ? this.validateTargetedCast(activeWiz, aim.selectedSpellId, aim.targetX, aim.targetY)
          : { ok: true, maxRange: Infinity };

      drawArcanistsAimOverlay(ctx, {
        wizard: activeWiz,
        selectedMinion,
        archetype,
        angleRad: aim.angleRad,
        power: aim.power,
        isCharging: aim.isCharging,
        targetX: aim.targetX,
        targetY: aim.targetY,
        arrowTargetX: aim.arrowTargetX,
        arrowTargetY: aim.arrowTargetY,
        altExtend: aim.altExtend,
        bombFuseSeconds: aim.bombFuseSeconds,
        showTrajectory: aim.showTrajectory,
        prevShot,
        origin,
        launchSpeed,
        wind: this.wind,
        gravityScale: cfg?.gravityScale ?? 1,
        windScale: cfg?.windScale ?? 0.45,
        blastRadius: cfg?.blastRadius ?? 36,
        isSolid: (x, y) => this.terrain.isSolid(x, y),
        targetValidation,
        timeSec,
      });
    }

    // 7b. Wizard Overhead HP/Shield Bars & Nameplates drawn cleanly above aim overlays
    for (const w of this.wizards) {
      if (!w.alive) continue;
      if (ntpsHideEnemies && activeWiz && w.id !== activeWiz.id && w.team !== activeWiz.team) {
        continue;
      }
      const isCurrent = activeWiz?.id === w.id && this.selectedUnitId === w.id;
      const shelter = findShelteringTower(w, this.towers);
      drawWizardOverheadHud(ctx, w, shelter, isCurrent);
    }

    // 8. Projectiles
    for (const p of this.projectiles) {
      drawSpellProjectile(ctx, p, timeSec);
    }

    // 9. Shockwaves, Lightning, Particles & Floating Numbers
    drawVisualEffects(ctx, this.visualEffects);
    drawEnhancedParticles(ctx, this.particles);

    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life / 20);
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090b16';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 10. Animated Liquid Plane (Water / Lava / Acid / Void)
    drawLiquidPlane(ctx, this.waterY, worldW, worldH, palette, this.settings.mapStyle, timeSec);

    ctx.restore();
  }

  renderMinimap(canvas: HTMLCanvasElement, camX: number, camY: number, viewW: number, viewH: number, zoom: number): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const mw = canvas.width;
    const mh = canvas.height;
    const sx = mw / this.terrain.width;
    const sy = mh / this.terrain.height;

    this.terrain.renderPreview(canvas);

    // Draw liquid line accurately if water rose
    const waterTop = this.waterY * sy;
    ctx.fillStyle = this.terrain.palette.liquidTop;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(0, waterTop, mw, mh - waterTop);
    ctx.globalAlpha = 1;

    // Towers & Wizards dots
    for (const t of this.towers) {
      if (!t.alive) continue;
      ctx.fillStyle = t.color;
      ctx.fillRect(t.x * sx - 2, t.y * sy - 3, 4, 6);
    }

    const active = this.getActiveWizard();
    for (const w of this.wizards) {
      if (!w.alive) continue;
      ctx.fillStyle = w.color;
      ctx.strokeStyle = active?.id === w.id ? '#ffd447' : '#090b16';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(w.x * sx, w.y * sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Camera viewport box
    const vw = (viewW / zoom) * sx;
    const vh = (viewH / zoom) * sy;
    const vx = camX * sx - vw / 2;
    const vy = camY * sy - vh / 2;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(vx, vy, vw, vh);
  }
}
