import type {
  ArenaSeason,
  DamageElement,
  HazardEntity,
  MinionEntity,
  PortalEntity,
  ProjectileEntity,
  TowerEntity,
  TrapEntity,
  VisualEffect,
  WizardEntity,
} from '../../types/match';
import type { Spell } from '../../types/spells';
import type { SpellCombatConfig } from '../spellCombat';
import type { TerrainEngine } from '../terrain';

export type BookCastResult =
  | 'handled-end-turn'
  | 'handled-free-action'
  | 'handled-resolving'
  | 'fallback';

export interface BookCastParams {
  caster: WizardEntity;
  spell: Spell;
  cfg: SpellCombatConfig;
  angleRad: number;
  power: number;
  targetX: number;
  targetY: number;
  altExtend: boolean;
  accent: string;
}

export interface BookEngineContext {
  wizards: WizardEntity[];
  minions: MinionEntity[];
  towers: TowerEntity[];
  projectiles: ProjectileEntity[];
  hazards: HazardEntity[];
  portals: PortalEntity[];
  traps: TrapEntity[];
  terrain: TerrainEngine;
  waterY: number;
  turnNumber: number;
  arenaSeason: ArenaSeason;
  wind: number;
  turnTimerSeconds: number;
  spellById: Map<string, Spell>;
  addTurnSeconds(delta: number): void;
  setWind(nextWind: number): void;
  raiseWater(deltaPx: number): void;
  setArenaSeason(season: ArenaSeason): void;
  restoreLastTurnSnapshot(): boolean;
  endTurn(): void;
  nextId(prefix: string): string;
  nextRandom(): number;
  vfxRandom(): number;
  spawnFloatingText(x: number, y: number, text: string, color: string): void;
  spawnBurst(x: number, y: number, color: string, count: number): void;
  spawnElementalExplosion(x: number, y: number, radius: number, element: DamageElement): void;
  spawnWaterSplash(x: number, y: number, color?: string): void;
  pushVisualEffect(fx: VisualEffect): void;
  addLog(text: string, tone?: 'info' | 'damage' | 'heal' | 'warn' | 'victory'): void;
  applyExplosion(
    cx: number,
    cy: number,
    radius: number,
    baseDamage: number,
    knockback: number,
    ownerId: string,
    element: DamageElement,
    pierceShield: boolean,
    ignoreWizardId?: string,
    ignoreMinionId?: string,
    spellId?: string,
    isFreshWater?: boolean,
    allowSelfArcane?: boolean
  ): void;
  damageWizard(
    wiz: WizardEntity,
    rawDmg: number,
    attackerId: string,
    element: DamageElement,
    pierceShield: boolean,
    spellId?: string,
    isFreshWater?: boolean,
    allowSelfArcane?: boolean
  ): void;
  damageMinion(
    m: MinionEntity,
    rawDmg: number,
    attackerId: string,
    element: DamageElement,
    knockback: number,
    sourceX: number
  ): void;
}
