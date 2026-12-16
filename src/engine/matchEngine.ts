import type { Spell, Spellbook } from '../types/spells';
import type {
  FloatingText,
  HazardEntity,
  LobbyPlayerSlot,
  MatchLogEntry,
  MatchSettings,
  MatchUiSnapshot,
  MinionEntity,
  ParticleEffect,
  ProjectileEntity,
  TowerEntity,
  TurnActionPacket,
  WizardEntity,
} from '../types/match';
import { mulberry32, randInt, randRange } from './prng';
import { TerrainEngine } from './terrain';
import { resolveSpellCombat, type SpellCombatConfig } from './spellCombat';

export interface AimOverlayState {
  angleRad: number;
  power: number;
  targetX: number;
  targetY: number;
  selectedSpellId: string;
  showTrajectory: boolean;
}

const GRAVITY = 0.28;
const MAX_LAUNCH_SPEED = 16.5;

export class MatchEngine {
  readonly settings: MatchSettings;
  readonly terrain: TerrainEngine;
  readonly spellById: Map<string, Spell>;
  readonly bookById: Map<string, Spellbook>;
  readonly combatById: Map<string, SpellCombatConfig>;
  private rng: () => number;

  wizards: WizardEntity[] = [];
  minions: MinionEntity[] = [];
  towers: TowerEntity[] = [];
  projectiles: ProjectileEntity[] = [];
  hazards: HazardEntity[] = [];
  floatingTexts: FloatingText[] = [];
  particles: ParticleEffect[] = [];
  logs: MatchLogEntry[] = [];

  turnNumber = 1;
  activeWizardIndex = 0;
  phase: MatchUiSnapshot['phase'] = 'aiming';
  turnTimerSeconds: number;
  transitionFrames = 0;
  wind = 0;
  waterY: number;
  winnerLabel: string | null = null;
  selectedSpellId = 'arcane-gate';

  private onSnapshot?: (snap: MatchUiSnapshot) => void;
  private frameCounter = 0;

  constructor(
    settings: MatchSettings,
    slots: LobbyPlayerSlot[],
    spellById: Map<string, Spell>,
    bookById: Map<string, Spellbook>,
    onSnapshot?: (snap: MatchUiSnapshot) => void
  ) {
    this.settings = { ...settings };
    this.spellById = spellById;
    this.bookById = bookById;
    this.onSnapshot = onSnapshot;
    this.rng = mulberry32(settings.seed ^ 0x9e3779b9);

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
    this.turnTimerSeconds = settings.turnSeconds;

    this.initWizards(slots);
    this.wind = randRange(this.rng, -0.065, 0.065);
    this.selectFirstCastableSpell();
    this.addLog(`Match begun on ${settings.mapStyle} (${this.wizards.length} Arcanists).`, 'info');
    this.emitSnapshot();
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

    this.wizards = orderedSlots.map((slot, idx) => {
      let spellIds = [...slot.spellIds];
      if (this.settings.randomSpellbooks && allBookIds.length > 0) {
        const randBook = this.bookById.get(allBookIds[randInt(this.rng, 0, allBookIds.length - 1)]);
        if (randBook) {
          const eq = randBook.spells
            .filter((s) => s.tier !== 'familiar')
            .sort((a, b) => Number(a.tier) - Number(b.tier))
            .map((s) => s.id);
          spellIds = ['arcane-gate', ...eq.filter((id) => id !== 'arcane-gate')].slice(0, 16);
        }
      }

      // Detect if all equippable spells of one book are equipped -> Familiar book
      let familiarBookId: string | null = null;
      if (!this.settings.noFamiliar) {
        for (const book of this.bookById.values()) {
          const eq = book.spells.filter((s) => s.tier !== 'familiar').map((s) => s.id);
          if (eq.length > 0 && eq.every((id) => spellIds.includes(id))) {
            familiarBookId = book.id;
            break;
          }
        }
      }

      const startFamLevel = this.settings.elementals5 && familiarBookId ? 5 : 0;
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
        color: slot.color,
        controller: slot.controller,
        aiDifficulty: slot.aiDifficulty,
        peerId: slot.peerId,
        x: sp.x,
        y: sp.y,
        vx: 0,
        vy: 0,
        facing: idx < orderedSlots.length / 2 ? 1 : -1,
        grounded: false,
        hp: this.settings.startingHealth,
        maxHp: this.settings.startingHealth,
        shield: this.settings.zeroShield ? 35 : 0,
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
        lichForm: false,
        invulnTurns: 0,
        energiserTurns: 0,
        energiserPermanent: false,
        flameShieldTurns: 0,
        windShieldTurns: 0,
        zeroShieldTurns: this.settings.zeroShield ? 2 : 0,
        frozenTurns: 0,
        damageDealt: 0,
        spellsCast: 0,
        kills: 0,
        lastTurnSnapshot: { x: sp.x, y: sp.y, hp: this.settings.startingHealth, shield: 0 },
      };
    });
  }

  getActiveWizard(): WizardEntity | undefined {
    return this.wizards[this.activeWizardIndex];
  }

  private addLog(text: string, tone: MatchLogEntry['tone'] = 'info'): void {
    this.logs.unshift({
      id: `log-${this.turnNumber}-${this.logs.length}-${Math.random().toString(36).slice(2, 6)}`,
      turn: this.turnNumber,
      text,
      tone,
    });
    if (this.logs.length > 60) this.logs.length = 60;
  }

  emitSnapshot(): void {
    if (!this.onSnapshot) return;
    const active = this.getActiveWizard();
    this.onSnapshot({
      turnNumber: this.turnNumber,
      activeWizardId: active?.id ?? '',
      phase: this.phase,
      timeLeftSeconds: Math.max(0, Math.ceil(this.turnTimerSeconds)),
      wind: this.wind,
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
    });
  }

  canWizardCastSpell(wizard: WizardEntity, spellId: string): { ok: boolean; reason?: string } {
    const spell = this.spellById.get(spellId);
    const cfg = this.combatById.get(spellId);
    if (!spell || !cfg) return { ok: false, reason: 'Unknown spell' };
    if (!wizard.alive) return { ok: false, reason: 'Defeated' };
    if (wizard.frozenTurns > 0) return { ok: false, reason: 'Frozen this turn' };

    if (
      wizard.lichForm &&
      spell.bookId !== 'arcane' &&
      spell.bookId !== 'underdark'
    ) {
      return { ok: false, reason: 'Lichdom restricts casting to Arcane & Underdark' };
    }

    const cd = wizard.cooldowns[spellId] ?? 0;
    if (cd > 0) return { ok: false, reason: `On cooldown (${cd}t)` };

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

  private selectFirstCastableSpell(): void {
    const w = this.getActiveWizard();
    if (!w) return;
    if (this.canWizardCastSpell(w, this.selectedSpellId).ok) return;
    const allAvailable = [...w.spellIds, ...w.familiarSpells];
    const valid = allAvailable.find((id) => this.canWizardCastSpell(w, id).ok);
    this.selectedSpellId = valid ?? w.spellIds[0] ?? 'arcane-gate';
  }

  moveActiveWizard(dx: number, jumpType: 'none' | 'short' | 'high'): void {
    const w = this.getActiveWizard();
    if (!w || !w.alive || this.phase !== 'aiming') return;
    if (this.settings.noMovement || w.frozenTurns > 0) return;

    if (dx !== 0) {
      w.facing = dx > 0 ? 1 : -1;
      const moveSpeed = w.flying ? 3.4 : 2.1;
      const nextX = Math.max(18, Math.min(this.terrain.width - 18, w.x + dx * moveSpeed));

      if (w.flying) {
        if (!this.terrain.isSolid(nextX, w.y)) {
          w.x = nextX;
        }
      } else {
        // Automatic 7px slope step-up
        let stepped = false;
        for (let stepUp = 0; stepUp <= 7; stepUp++) {
          if (!this.terrain.isSolid(nextX, w.y + 10 - stepUp)) {
            w.x = nextX;
            w.y = w.y - stepUp;
            stepped = true;
            break;
          }
        }
        if (!stepped && !this.terrain.isSolid(nextX, w.y - 4)) {
          w.x = nextX;
        }
      }
    }

    if (w.flying && jumpType !== 'none') {
      w.vy = -3.4;
      w.grounded = false;
    } else if (w.grounded && jumpType !== 'none') {
      if (jumpType === 'short') {
        w.vy = -6.2;
        w.vx = w.facing * 2.4;
      } else {
        w.vy = -8.4;
        w.vx = w.facing * 1.4;
      }
      w.grounded = false;
    }
  }

  upgradeFamiliar(wizardId: string): boolean {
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
    targetY: number
  ): boolean {
    const w = this.wizards.find((x) => x.id === wizardId);
    if (!w || !w.alive || this.phase !== 'aiming') return false;
    const check = this.canWizardCastSpell(w, spellId);
    if (!check.ok) return false;

    const spell = this.spellById.get(spellId)!;
    const cfg = this.combatById.get(spellId)!;

    // Record usage & book cast count
    w.spellsCast += 1;
    w.chargesUsed[spellId] = (w.chargesUsed[spellId] ?? 0) + 1;
    if (cfg.cooldownTurns > 0) {
      w.cooldowns[spellId] = cfg.cooldownTurns + 1;
    }
    w.bookCastCounts[spell.bookId] = (w.bookCastCounts[spell.bookId] ?? 0) + 1;

    // Break invuln if casting another spell
    if (w.invulnTurns > 0 && spellId !== 'invulnerability-shield') {
      w.invulnTurns = 0;
    }

    // Blood cost self-damage
    if (cfg.special === 'blood-cost' && w.hp > 20) {
      w.hp -= 12;
      this.spawnFloatingText(w.x, w.y - 22, '-12 HP (Blood)', '#fb7185');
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

    this.addLog(`${w.name} cast ${spell.name}!`, 'info');

    // Execute by archetype
    switch (cfg.archetype) {
      case 'projectile-ball':
      case 'projectile-bomb':
      case 'projectile-arrow':
      case 'projectile-bolt': {
        const speed = (Math.max(15, Math.min(100, power)) / 100) * MAX_LAUNCH_SPEED;
        for (let i = 0; i < cfg.projectileCount; i++) {
          const spread =
            cfg.projectileCount > 1 ? (i - (cfg.projectileCount - 1) / 2) * 0.08 : 0;
          const a = angleRad + spread;
          this.projectiles.push({
            id: `proj-${this.frameCounter}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            ownerId: w.id,
            spellId,
            name: spell.name,
            x: w.x + Math.cos(a) * 18,
            y: w.y - 8 + Math.sin(a) * 18,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed,
            radius: cfg.archetype === 'projectile-bolt' ? 4 : 6,
            gravityScale: cfg.gravityScale,
            windScale: cfg.windScale,
            damage: cfg.damage + bonusDmg,
            healing: cfg.healing,
            blastRadius: cfg.blastRadius,
            knockback: cfg.knockback,
            element: cfg.element,
            bouncesLeft: cfg.bounces,
            fuseFrames: cfg.fuseFrames,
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
          });
        }
        this.phase = 'resolving';
        break;
      }

      case 'targeted-teleport': {
        const clampedX = Math.max(24, Math.min(this.terrain.width - 24, targetX));
        const clampedY = Math.max(24, Math.min(this.waterY - 22, targetY));
        this.spawnBurst(w.x, w.y, accent, 16);
        w.x = clampedX;
        w.y = clampedY;
        w.vx = 0;
        w.vy = 0;
        w.grounded = false;
        this.spawnBurst(w.x, w.y, '#7dd3fc', 22);
        this.spawnFloatingText(w.x, w.y - 24, spell.name, '#7dd3fc');
        this.endTurn();
        break;
      }

      case 'targeted-swap': {
        // Find enemy closest to targetX/targetY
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
          this.addLog(`${w.name} swapped positions with ${enemy.name}!`, 'warn');
        }
        this.endTurn();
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
        this.endTurn();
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
          id: `haz-${this.turnNumber}-${Math.random().toString(36).slice(2, 6)}`,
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
        this.endTurn();
        break;
      }

      case 'targeted-strike': {
        const tx = Math.max(24, Math.min(this.terrain.width - 24, targetX));
        const ty = Math.max(30, Math.min(this.terrain.height - 20, targetY));
        if (cfg.special === 'fissure') {
          this.terrain.carveFissure(tx, 26);
          this.applyExplosion(tx, ty, 60, cfg.damage, 6, w.id, cfg.element, false);
          this.spawnBurst(tx, ty, '#d97706', 30);
          this.endTurn();
        } else {
          // Drop projectiles from top of screen onto target zone
          for (let i = 0; i < cfg.projectileCount; i++) {
            const offset = (i - (cfg.projectileCount - 1) / 2) * 24;
            this.projectiles.push({
              id: `sky-${this.frameCounter}-${i}-${Math.random().toString(36).slice(2, 6)}`,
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
            });
          }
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
        this.endTurn();
        break;
      }

      case 'personal-flash': {
        if (cfg.special === 'imp-detonate') {
          const imps = this.minions.filter((m) => m.alive && m.ownerId === w.id && m.isImp);
          for (const imp of imps) {
            imp.alive = false;
            this.applyExplosion(imp.x, imp.y, 48, 22 + Math.round(imp.hp * 0.3), 7, w.id, 'arcane', false);
          }
          if (imps.length === 0) {
            this.applyExplosion(w.x, w.y, 84, 24, 9, w.id, 'arcane', false);
          }
        } else {
          this.applyExplosion(w.x, w.y, cfg.blastRadius, cfg.damage + bonusDmg, cfg.knockback, w.id, cfg.element, false, w.id);
        }
        this.spawnBurst(w.x, w.y, accent, 24);
        this.endTurn();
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
        this.endTurn();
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
        this.endTurn();
        break;
      }

      case 'tower': {
        const startHp =
          spellId === 'arcane-tower' && w.familiarBookId === 'arcane'
            ? w.familiarLevel >= 5
              ? 75
              : w.familiarLevel >= 3
                ? 50
                : 25
            : spellId === 'fortress'
              ? 175
              : spellId === 'castle-of-light'
                ? 120
                : 100;
        this.towers.push({
          id: `twr-${this.turnNumber}-${Math.random().toString(36).slice(2, 6)}`,
          ownerId: w.id,
          team: w.team,
          spellId,
          name: spell.name,
          icon: spell.icon,
          x: w.x,
          y: w.y - 8,
          width: 34,
          height: 56,
          hp: startHp,
          maxHp: startHp,
          healPerTurn: spellId === 'castle-of-light' ? 10 : spellId === 'den-of-darkness' ? 10 : 0,
          hasDecayAura: spellId === 'den-of-darkness',
          quakeImmune: spellId === 'clock-tower',
          arcaneAbsorb: spellId === 'arcane-tower',
          color: accent,
          alive: true,
        });
        this.spawnFloatingText(w.x, w.y - 36, spell.name, accent);
        this.endTurn();
        break;
      }

      case 'minion': {
        const count = spellId === 'summon-imps' || spellId === 'summon-pixies' ? 3 : 1;
        const isUndead = spell.tags.includes('undead') || spell.bookId === 'underdark';
        const isFlying = spell.tags.includes('flight') || spell.id.includes('dragon') || spell.id.includes('pegasus');
        const hp = spell.tier === 3 ? 150 : spell.tier === 2 ? 110 : 65;
        const dmg = spell.tier === 3 ? 35 : spell.tier === 2 ? 28 : 18;
        for (let i = 0; i < count; i++) {
          const mx = Math.max(24, Math.min(this.terrain.width - 24, w.x + w.facing * (34 + i * 24)));
          this.minions.push({
            id: `min-${this.turnNumber}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            ownerId: w.id,
            team: w.team,
            spellId,
            name: spell.name.replace(/^Summon\s+/i, ''),
            icon: spell.icon,
            x: mx,
            y: w.y - 12,
            vx: 0,
            vy: 0,
            hp,
            maxHp: hp,
            damage: dmg,
            flying: isFlying,
            undead: isUndead,
            isImp: spellId === 'summon-imps',
            hasDecayAura: spellId === 'summon-swarm',
            mountable: spellId === 'summon-pegasus' || spell.tags.includes('mount'),
            color: accent,
            alive: true,
            turnsRemaining: 10,
          });
        }
        if (spell.tags.includes('mount') && !w.flying) {
          w.flying = true;
          w.mountedName = spell.name.replace(/^Summon\s+/i, '');
        }
        this.spawnFloatingText(w.x, w.y - 30, `Summoned ${spell.name.replace(/^Summon\s+/i, '')}`, accent);
        this.endTurn();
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
          // Volcano or generic arena storm
          this.hazards.push({
            id: `arena-${this.turnNumber}`,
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
        this.endTurn();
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
    this.frameCounter += 1;
    if (this.phase === 'finished') return;

    // 1. Update Turn Timer during aiming
    if (this.phase === 'aiming') {
      this.turnTimerSeconds -= dtSeconds;
      if (this.turnTimerSeconds <= 0) {
        this.endTurn();
      }
    }

    // 2. Step Wizard gravity & water drowning
    for (const w of this.wizards) {
      if (!w.alive) continue;
      this.stepEntityPhysics(w, w.flying ? 0.08 : GRAVITY);
      if (w.y >= this.waterY) {
        this.handleWaterDrown(w);
      }
    }

    // 3. Step Minions
    for (const m of this.minions) {
      if (!m.alive) continue;
      this.stepEntityPhysics(m, m.flying ? 0.05 : GRAVITY);
      if (m.y >= this.waterY) {
        m.alive = false;
        this.spawnBurst(m.x, this.waterY, '#38bdf8', 10);
      }
    }

    // 4. Step Projectiles
    if (this.phase === 'resolving') {
      const stillFlying: ProjectileEntity[] = [];
      for (const p of this.projectiles) {
        p.ageFrames += 1;
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 14) p.trail.shift();

        // Homing arrow steering
        if (p.homingStrength > 0 && p.ageFrames > 10) {
          const caster = this.wizards.find((w) => w.id === p.ownerId);
          if (caster) {
            const target = this.findNearestEnemy(caster, p.x, p.y);
            if (target) {
              const tx = target.x - p.x;
              const ty = target.y - p.y;
              const len = Math.max(1, Math.hypot(tx, ty));
              p.vx += (tx / len) * p.homingStrength;
              p.vy += (ty / len) * p.homingStrength;
            }
          }
        }

        p.vx += this.wind * p.windScale;
        p.vy += GRAVITY * p.gravityScale;

        // Sub-step collision so fast shots never tunnel through thin ground
        const steps = Math.max(1, Math.ceil(Math.hypot(p.vx, p.vy) / 4));
        let exploded = false;

        for (let s = 0; s < steps; s++) {
          p.x += p.vx / steps;
          p.y += p.vy / steps;

          if (p.x < -60 || p.x > this.terrain.width + 60 || p.y > this.waterY + 20) {
            exploded = true;
            break;
          }

          if (p.fuseFrames > 0 && p.ageFrames >= p.fuseFrames) {
            exploded = true;
            break;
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

          // Check wizard hit (skip owner on first 10 frames)
          const hitWiz = this.wizards.find(
            (wiz) =>
              wiz.alive &&
              (wiz.id !== p.ownerId || p.ageFrames > 12) &&
              Math.hypot(p.x - wiz.x, p.y - wiz.y) <= 16 + p.radius
          );
          if (hitWiz) {
            exploded = true;
            break;
          }

          // Check terrain hit
          if (this.terrain.isSolid(p.x, p.y)) {
            if (p.bouncesLeft > 0) {
              p.bouncesLeft -= 1;
              p.vy = -Math.abs(p.vy) * 0.58;
              p.vx *= 0.72;
              p.y -= 5;
            } else {
              exploded = true;
              break;
            }
          }
        }

        if (exploded) {
          this.detonateProjectile(p);
        } else {
          stillFlying.push(p);
        }
      }

      this.projectiles = stillFlying;
      if (this.projectiles.length === 0) {
        this.endTurn();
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
      pt.vy += 0.08;
      pt.life -= 1;
      pt.alpha = Math.max(0, pt.life / pt.maxLife);
      return pt.life > 0;
    });

    // Periodic snapshot for smooth timer ticks
    if (this.frameCounter % 15 === 0) {
      this.emitSnapshot();
    }
  }

  private stepEntityPhysics(
    ent: { x: number; y: number; vx: number; vy: number; grounded: boolean } | MinionEntity,
    grav: number
  ): void {
    const isGroundedObj = 'grounded' in ent ? ent : null;
    ent.vy = Math.min(12, ent.vy + grav);
    ent.x = Math.max(14, Math.min(this.terrain.width - 14, ent.x + ent.vx));
    ent.vx *= 0.86;

    const nextY = ent.y + ent.vy;
    if (ent.vy >= 0 && this.terrain.isSolid(ent.x, nextY + 12)) {
      // Snap cleanly onto ground surface
      let surfaceY = nextY;
      for (let i = 0; i < 12; i++) {
        if (!this.terrain.isSolid(ent.x, surfaceY + 11)) break;
        surfaceY -= 1;
      }
      ent.y = surfaceY;
      ent.vy = 0;
      if (isGroundedObj) isGroundedObj.grounded = true;
    } else {
      if (ent.vy < 0 && this.terrain.isSolid(ent.x, nextY - 12)) {
        ent.vy = 0;
      } else {
        ent.y = nextY;
      }
      if (isGroundedObj) isGroundedObj.grounded = false;
    }
  }

  private detonateProjectile(p: ProjectileEntity): void {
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
        p.pierceShield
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

    this.spawnBurst(p.x, p.y, p.color, 20);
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
    ignoreWizardId?: string
  ): void {
    this.terrain.carveCircle(cx, cy, Math.round(radius * 0.72));

    // Damage Towers first
    for (const t of this.towers) {
      if (!t.alive) continue;
      const dist = Math.hypot(t.x - cx, t.y - cy);
      if (dist <= radius + 24) {
        const dmg = element === 'stone' ? Math.round(baseDamage * 1.4) : baseDamage;
        if (t.arcaneAbsorb && element === 'arcane') {
          t.hp = Math.min(100, t.hp + dmg);
          this.spawnFloatingText(t.x, t.y - 26, `+${dmg} Tower`, '#a78bfa');
        } else {
          t.hp -= dmg;
          this.spawnFloatingText(t.x, t.y - 26, `-${dmg}`, '#f97316');
          if (t.hp <= 0) t.alive = false;
        }
      }
    }

    // Damage Minions
    for (const m of this.minions) {
      if (!m.alive) continue;
      const dist = Math.hypot(m.x - cx, m.y - cy);
      if (dist <= radius + 16) {
        const dmg = Math.max(5, Math.round(baseDamage * (1 - dist / (radius + 32))));
        m.hp -= dmg;
        m.vy -= knockback * 0.5;
        if (m.hp <= 0) m.alive = false;
      }
    }

    // Damage Wizards
    for (const wiz of this.wizards) {
      if (!wiz.alive || wiz.id === ignoreWizardId) continue;
      const dist = Math.hypot(wiz.x - cx, wiz.y - cy);
      if (dist <= radius + 18) {
        const falloff = Math.max(0.35, 1 - dist / (radius + 26));
        const dmg = Math.max(4, Math.round(baseDamage * falloff));
        const ang = Math.atan2(wiz.y - cy - 6, wiz.x - cx);
        wiz.vx += Math.cos(ang) * knockback * falloff;
        wiz.vy += Math.sin(ang) * knockback * falloff - 2.2;
        wiz.grounded = false;
        this.damageWizard(wiz, dmg, ownerId, element, pierceShield);
      }
    }
  }

  private damageWizard(
    wiz: WizardEntity,
    rawDmg: number,
    attackerId: string,
    element: ProjectileEntity['element'],
    pierceShield: boolean
  ): void {
    if (!wiz.alive) return;
    if (wiz.invulnTurns > 0) {
      this.spawnFloatingText(wiz.x, wiz.y - 26, 'Immune!', '#fef08a');
      return;
    }

    let dmg = rawDmg;
    // Overlight deals 2x vs Lich
    if (wiz.lichForm && element === 'light') {
      dmg *= 2;
    }
    // Lich healed by Death
    if (wiz.lichForm && element === 'death') {
      const heal = Math.min(wiz.maxHp - wiz.hp, dmg);
      wiz.hp += heal;
      this.spawnFloatingText(wiz.x, wiz.y - 24, `+${heal} Death`, '#4ade80');
      return;
    }
    // Pet Rock flat damage reduction
    if (wiz.familiarBookId === 'stone' && wiz.familiarLevel > 0) {
      dmg = Math.max(1, dmg - wiz.familiarLevel);
    }
    // Zero Shield caps heavy hits
    if (wiz.zeroShieldTurns > 0 && dmg > 25) {
      dmg = 25;
    }

    // Check sheltering Tower
    const tower = this.towers.find(
      (t) => t.alive && Math.abs(t.x - wiz.x) <= 22 && Math.abs(t.y - wiz.y) <= 32
    );
    if (tower && !pierceShield) {
      const absorbed = Math.min(tower.hp, dmg);
      tower.hp -= absorbed;
      dmg -= absorbed;
      if (tower.hp <= 0) tower.alive = false;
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
    if (this.phase === 'finished') return;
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
          this.wind = Math.max(-0.085, Math.min(0.085, this.wind + randRange(this.rng, -0.025, 0.025)));
          this.processRoundStartEffects();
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

    // Tick active wizard's cooldowns & buffs
    for (const k of Object.keys(active.cooldowns)) {
      if (active.cooldowns[k] > 0) active.cooldowns[k] -= 1;
    }
    if (active.invulnTurns > 0) active.invulnTurns -= 1;
    if (active.energiserTurns > 0) active.energiserTurns -= 1;
    if (active.flameShieldTurns > 0) active.flameShieldTurns -= 1;
    if (active.windShieldTurns > 0) active.windShieldTurns -= 1;
    if (active.zeroShieldTurns > 0) active.zeroShieldTurns -= 1;
    if (active.frozenTurns > 0) active.frozenTurns -= 1;

    // Overlight Cherub passive shielding
    if (active.familiarBookId === 'overlight' && active.familiarLevel > 0) {
      const gain = active.familiarLevel;
      active.shield = Math.min(50, active.shield + gain);
    }

    // Save snapshot for Redo
    active.lastTurnSnapshot = {
      x: active.x,
      y: active.y,
      hp: active.hp,
      shield: active.shield,
    };

    // Allied minion turn actions (simple hop & strike nearest enemy)
    for (const m of this.minions) {
      if (!m.alive || m.ownerId !== active.id) continue;
      const enemy = this.findNearestEnemy(active, m.x, m.y);
      if (enemy) {
        const dist = Math.hypot(enemy.x - m.x, enemy.y - m.y);
        if (dist <= 48) {
          this.damageWizard(enemy, m.damage, active.id, m.undead ? 'death' : 'normal', false);
          this.spawnBurst(enemy.x, enemy.y, m.color, 10);
        } else {
          const dir = enemy.x > m.x ? 1 : -1;
          m.vx = dir * 2.6;
          m.vy = m.flying ? -2.2 : -4.2;
        }
      }
    }

    this.turnTimerSeconds = this.settings.turnSeconds;
    this.phase = 'aiming';
    this.selectFirstCastableSpell();
    this.checkWinCondition();
    this.emitSnapshot();
  }

  private processRoundStartEffects(): void {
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
      if (h.turnsRemaining > 0) nextHazards.push(h);
    }
    this.hazards = nextHazards;

    // Armageddon triggers at Turn >= armageddonTurn
    if (
      this.settings.armageddon !== 'none' &&
      this.turnNumber >= this.settings.armageddonTurn
    ) {
      if (this.turnNumber === this.settings.armageddonTurn) {
        this.addLog(`ARMAGEDDON BEGINS: ${this.settings.armageddon.replace('-', ' ').toUpperCase()}!`, 'warn');
      }
      if (this.settings.armageddon === 'rising-water') {
        this.waterY = Math.max(140, this.waterY - 22);
      } else if (this.settings.armageddon === 'fissure-quake') {
        const fx = randRange(this.rng, 140, this.terrain.width - 140);
        this.terrain.carveFissure(fx, 18);
      } else {
        // Drop 2 random Armageddon strikes
        for (let i = 0; i < 2; i++) {
          const sx = randRange(this.rng, 100, this.terrain.width - 100);
          const sy = this.terrain.findGroundY(sx, 20) ?? this.waterY - 20;
          this.applyExplosion(sx, sy, 38, 22, 6, 'armageddon', 'flame', false);
          this.spawnBurst(sx, sy, '#f97316', 18);
        }
      }
    }
  }

  surrenderWizard(wizardId: string): void {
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
      this.emitSnapshot();
      return true;
    } else if (livingTeams.size === 1) {
      this.phase = 'finished';
      this.winnerLabel =
        this.settings.gameMode === 'teams'
          ? `Team ${living[0].team} Wins!`
          : `${living[0].name} Wins the Match!`;
      this.addLog(this.winnerLabel, 'victory');
      this.emitSnapshot();
      return true;
    }
    return false;
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      id: `ft-${this.frameCounter}-${Math.random()}`,
      x,
      y,
      vy: -0.7,
      text,
      color,
      life: 54,
      maxLife: 54,
    });
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 1.2 + Math.random() * 4.2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 1.2,
        radius: 2 + Math.random() * 3.5,
        color,
        alpha: 1,
        life: 24 + Math.floor(Math.random() * 18),
        maxLife: 42,
      });
    }
  }

  applyTurnActionPacket(packet: TurnActionPacket): void {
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
    } else if (packet.type === 'CAST_SPELL') {
      this.castSpell(
        packet.wizardId,
        packet.spellId,
        packet.angleRad,
        packet.power,
        packet.targetX,
        packet.targetY
      );
    } else if (packet.type === 'UPGRADE_FAMILIAR') {
      this.upgradeFamiliar(packet.wizardId);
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

    // 1. Sky Background
    const skyGrad = ctx.createLinearGradient(0, 0, 0, viewHeight);
    skyGrad.addColorStop(0, palette.skyTop);
    skyGrad.addColorStop(1, palette.skyBottom);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, viewWidth, viewHeight);

    ctx.save();
    ctx.translate(viewWidth / 2, viewHeight / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // Subtle world boundary dashed box (inspired by screenshot 4)
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.strokeRect(0, 0, worldW, worldH);
    ctx.setLineDash([]);

    // 2. Destructible Terrain Bitmap
    ctx.drawImage(this.terrain.canvas, 0, 0);

    // 3. Persistent Hazards
    for (const h of this.hazards) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = h.color;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = h.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 4. Towers
    for (const t of this.towers) {
      if (!t.alive) continue;
      ctx.save();
      ctx.fillStyle = t.color;
      ctx.strokeStyle = '#090b16';
      ctx.lineWidth = 2.5;
      ctx.fillRect(t.x - t.width / 2, t.y - t.height / 2, t.width, t.height);
      ctx.strokeRect(t.x - t.width / 2, t.y - t.height / 2, t.width, t.height);
      // Battlements
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(t.x - t.width / 2 - 2, t.y - t.height / 2 - 6, 10, 7);
      ctx.fillRect(t.x + t.width / 2 - 8, t.y - t.height / 2 - 6, 10, 7);
      // Tower HP
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${t.hp}`, t.x, t.y - t.height / 2 - 10);
      ctx.restore();
    }

    // 5. Minions
    for (const m of this.minions) {
      if (!m.alive) continue;
      ctx.save();
      ctx.fillStyle = m.color;
      ctx.strokeStyle = '#090b16';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${m.hp}`, m.x, m.y - 14);
      ctx.restore();
    }

    // 6. Wizards
    const activeWiz = this.getActiveWizard();
    for (const w of this.wizards) {
      if (!w.alive) continue;
      const isCurrent = activeWiz?.id === w.id;

      ctx.save();
      // Active golden ring under feet
      if (isCurrent) {
        ctx.strokeStyle = '#ffd447';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(w.x, w.y + 12, 16, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Shield bubble
      if (w.shield > 0 || w.invulnTurns > 0) {
        ctx.strokeStyle = w.invulnTurns > 0 ? '#fef08a' : '#60a5fa';
        ctx.fillStyle = w.invulnTurns > 0 ? 'rgba(254,240,138,0.16)' : 'rgba(96,165,250,0.16)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(w.x, w.y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Wizard Body (cartoon outlined robe + hat)
      ctx.fillStyle = w.lichForm ? '#581c87' : w.color;
      ctx.strokeStyle = '#090b16';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(w.x - 10, w.y + 12);
      ctx.lineTo(w.x - 7, w.y - 4);
      ctx.lineTo(w.x + 7, w.y - 4);
      ctx.lineTo(w.x + 10, w.y + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Head
      ctx.fillStyle = w.lichForm ? '#cbd5e1' : '#fde68a';
      ctx.beginPath();
      ctx.arc(w.x, w.y - 9, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pointed Hat
      ctx.fillStyle = w.lichForm ? '#3b0764' : '#1e1b4b';
      ctx.beginPath();
      ctx.moveTo(w.x - 11, w.y - 12);
      ctx.lineTo(w.x + 11, w.y - 12);
      ctx.lineTo(w.x + w.facing * 2, w.y - 26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Overhead Name + HP
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#090b16';
      ctx.fillText(`${w.name} (${w.hp})`, w.x + 1, w.y - 33);
      ctx.fillStyle = isCurrent ? '#ffd447' : '#f8fafc';
      ctx.fillText(`${w.name} (${w.hp})`, w.x, w.y - 34);
      ctx.restore();
    }

    // 7. Aim Trajectory Preview / Targeting Reticle
    if (
      activeWiz &&
      activeWiz.alive &&
      this.phase === 'aiming' &&
      activeWiz.controller === 'human' &&
      aim.showTrajectory
    ) {
      const cfg = this.combatById.get(aim.selectedSpellId);
      if (cfg && cfg.archetype.startsWith('targeted')) {
        ctx.save();
        ctx.strokeStyle = '#ffd447';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(aim.targetX, aim.targetY, 16, 0, Math.PI * 2);
        ctx.moveTo(aim.targetX - 22, aim.targetY);
        ctx.lineTo(aim.targetX + 22, aim.targetY);
        ctx.moveTo(aim.targetX, aim.targetY - 22);
        ctx.lineTo(aim.targetX, aim.targetY + 22);
        ctx.stroke();
        ctx.restore();
      } else if (cfg && cfg.archetype.startsWith('projectile')) {
        const speed = (aim.power / 100) * MAX_LAUNCH_SPEED;
        let px = activeWiz.x + Math.cos(aim.angleRad) * 18;
        let py = activeWiz.y - 8 + Math.sin(aim.angleRad) * 18;
        let pvx = Math.cos(aim.angleRad) * speed;
        let pvy = Math.sin(aim.angleRad) * speed;

        ctx.save();
        for (let step = 0; step < 26; step++) {
          pvx += this.wind * cfg.windScale;
          pvy += GRAVITY * cfg.gravityScale;
          px += pvx;
          py += pvy;
          if (step % 2 === 0) {
            ctx.fillStyle = `rgba(255, 212, 71, ${Math.max(0.15, 0.9 - step * 0.03)})`;
            ctx.beginPath();
            ctx.arc(px, py, 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
          if (this.terrain.isSolid(px, py)) break;
        }
        ctx.restore();
      }
    }

    // 8. Projectiles
    for (const p of this.projectiles) {
      ctx.save();
      // Trail
      if (p.trail.length > 1) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x, p.trail[0].y);
        for (const pt of p.trail) ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 9. Particles & Floating Numbers
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = pt.alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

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

    // 10. Liquid Plane (Water / Lava / Acid / Void)
    ctx.save();
    ctx.globalAlpha = 0.72;
    const liqGrad = ctx.createLinearGradient(0, this.waterY, 0, worldH + 120);
    liqGrad.addColorStop(0, palette.liquidTop);
    liqGrad.addColorStop(1, palette.liquidDeep);
    ctx.fillStyle = liqGrad;
    ctx.fillRect(-300, this.waterY, worldW + 600, worldH - this.waterY + 240);
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-300, this.waterY);
    ctx.lineTo(worldW + 300, this.waterY);
    ctx.stroke();
    ctx.restore();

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
