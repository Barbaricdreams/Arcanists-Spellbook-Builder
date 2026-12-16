import type { SpellArchetype } from './spellCombat';

export type AimMode = 'idle' | 'select-arrow-target' | 'charging-power' | 'placing-targeted';

export interface AimControllerState {
  mode: AimMode;
  selectedSpellId: string;
  angleRad: number;
  power: number;
  chargeDirection: 1 | -1;
  isCharging: boolean;
  cancelledCurrentPress: boolean;
  targetX: number;
  targetY: number;
  arrowTargetX: number | null;
  arrowTargetY: number | null;
  altExtend: boolean;
  bombFuseSeconds: number;
  showTrajectory: boolean;
  lastShot: { angleRad: number; power: number; spellId: string } | null;
}

export function createInitialAimState(spellId = 'arcane-gate'): AimControllerState {
  return {
    mode: 'idle',
    selectedSpellId: spellId,
    angleRad: -Math.PI / 4,
    power: 72,
    chargeDirection: 1,
    isCharging: false,
    cancelledCurrentPress: false,
    targetX: 800,
    targetY: 450,
    arrowTargetX: null,
    arrowTargetY: null,
    altExtend: false,
    bombFuseSeconds: 5,
    showTrajectory: true,
    lastShot: null,
  };
}

export function getDefaultModeForArchetype(archetype: SpellArchetype): AimMode {
  if (archetype === 'projectile-arrow') return 'select-arrow-target';
  if (archetype.startsWith('targeted')) return 'placing-targeted';
  return 'idle';
}

export function syncAimForSpell(
  state: AimControllerState,
  spellId: string,
  archetype: SpellArchetype,
  lastShot: { angleRad: number; power: number; spellId: string } | null
): void {
  state.selectedSpellId = spellId;
  state.isCharging = false;
  state.cancelledCurrentPress = false;
  state.arrowTargetX = null;
  state.arrowTargetY = null;
  state.mode = getDefaultModeForArchetype(archetype);
  state.lastShot = lastShot;
  if (!state.isCharging) {
    state.power = lastShot?.power ?? 72;
  }
}

export function beginLeftClick(
  state: AimControllerState,
  archetype: SpellArchetype,
  worldX: number,
  worldY: number
): 'mark-arrow' | 'start-charge' | 'cast-instant' | 'noop' {
  state.targetX = worldX;
  state.targetY = worldY;

  if (archetype === 'projectile-arrow' && state.arrowTargetX === null) {
    state.arrowTargetX = worldX;
    state.arrowTargetY = worldY;
    state.mode = 'idle';
    return 'mark-arrow';
  }

  if (archetype === 'projectile-bolt') {
    return 'cast-instant';
  }

  if (archetype.startsWith('projectile-')) {
    state.mode = 'charging-power';
    state.isCharging = true;
    state.power = 8;
    state.chargeDirection = 1;
    state.cancelledCurrentPress = false;
    return 'start-charge';
  }

  return 'cast-instant';
}

export function advanceCharge(state: AimControllerState, dtSeconds: number): void {
  if (!state.isCharging) return;
  state.power = Math.min(100, state.power + dtSeconds * 80);
}

export function cancelChargeOrTarget(
  state: AimControllerState,
  archetype: SpellArchetype
): 'cancelled-charge' | 'cleared-arrow-target' | 'none' {
  if (state.isCharging) {
    state.isCharging = false;
    state.mode = getDefaultModeForArchetype(archetype);
    if (archetype === 'projectile-arrow' && state.arrowTargetX !== null) {
      state.mode = 'idle';
    }
    state.cancelledCurrentPress = true;
    return 'cancelled-charge';
  }

  if (archetype === 'projectile-arrow' && state.arrowTargetX !== null) {
    state.arrowTargetX = null;
    state.arrowTargetY = null;
    state.mode = 'select-arrow-target';
    return 'cleared-arrow-target';
  }

  return 'none';
}

export function releaseLeftClick(state: AimControllerState): { shouldFire: boolean; power: number } {
  if (state.cancelledCurrentPress) {
    state.cancelledCurrentPress = false;
    return { shouldFire: false, power: state.power };
  }

  if (state.isCharging) {
    state.isCharging = false;
    state.mode = 'idle';
    return { shouldFire: true, power: Math.max(8, Math.min(100, Math.round(state.power))) };
  }

  return { shouldFire: false, power: state.power };
}
