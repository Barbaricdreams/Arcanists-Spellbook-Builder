import { expect, it } from 'vitest';
import data from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import type { MapStyleId } from '../../types/match';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { createInitialAimState } from '../aiming';
import { MatchEngine } from '../matchEngine';
import { MAP_PALETTES } from '../mapGenerators';
import { hashEngineState } from '../stateHash';
import { FIXED_DT } from '../physics';

const { spellById, bookById } = createLookupMaps(data as SpellsDatabase);

// Validate the drawing commands on CI without requiring a DOM or a native canvas.
function brush() {
  let depth = 0;
  let calls = 0;
  const commands = (name: string) => (...args: unknown[]) => {
    if (args.some(n => typeof n === 'number' && !Number.isFinite(n))) throw Error(name);
    if (name === 'save') depth++;
    if (name === 'restore' && --depth < 0) throw Error('Unmatched canvas restore');
    if (name === 'measureText') return { width: 40 };
    if (name.endsWith('Gradient')) return { addColorStop: commands('addColorStop') };
    calls++;
  };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (target, name: string) => target[name] ?? commands(name),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, check() { expect(depth).toBe(0); expect(calls).toBeGreaterThan(0); } };
}

function duel(mapStyle: MapStyleId, spell: string) {
  return new MatchEngine({
    ...DEFAULT_MATCH_SETTINGS, mapStyle, seed: 202612, shufflePlayers: false, sandbox: true,
    armageddon: 'none', windEnabled: false, turnDelaySeconds: 0, zeroShield: false, ftt: false, ntps: false,
  }, [buildDefaultSlot(0, 'human', [spell], '', 'A'), buildDefaultSlot(1, 'human', [spell], '', 'B')],
  spellById, bookById);
}

it.each(Object.keys(MAP_PALETTES) as MapStyleId[])('renders %s with balanced drawing state and no gameplay mutations', map => {
  const e = duel(map, 'fire-ball');
  const checksum = hashEngineState(e);
  const { ctx, check } = brush();
  const aim = { ...createInitialAimState(e.selectedSpellId), power: 72, isCharging: true, showTrajectory: true };
  e.render(ctx, 1366, 768, 810, 360, 1, aim);
  e.render(ctx, 390, 844, 350, 180, 0.76, aim);
  check();
  expect(hashEngineState(e)).toBe(checksum);
});

it.each(['fire-ball', 'ice-ball', 'water-ball', 'arcane-gate'])('keeps %s in sync from release through resolution', spell => {
  const { ctx, check } = brush();
  const e = duel('grassy-hills', spell);
  const peer = duel('grassy-hills', spell);
  const aim = createInitialAimState(spell);
  for (const engine of [e, peer]) {
    engine.terrain.solidMask.fill(0);
    engine.terrain.addTerrainRect(500, 230, 900, 20, '#999999');
    Object.assign(engine.wizards[0], { x: 280, y: 208, grounded: true });
    Object.assign(engine.wizards[1], { x: 480, y: 208, grounded: true });
    expect(engine.castSpell(engine.wizards[0].id, spell, 0, 90, 475, 155)).toBe(true);
  }
  expect(e.visualEffects.some(fx => fx.kind === (spell === 'arcane-gate' ? 'portal-flash' : 'release'))).toBe(true);
  for (let step = 0; step < 100; step++) {
    if (step % 3 === 0) e.render(ctx, 980, 600, 470, 260, 1.25, aim);
    e.stepAccumulated(FIXED_DT);
    peer.stepAccumulated(FIXED_DT);
  }
  check();
  expect(hashEngineState(e)).toBe(hashEngineState(peer));
  expect(e.phase).toBe(peer.phase);
  expect(e.visualEffects.some(fx => fx.kind === 'release')).toBe(false);
});
