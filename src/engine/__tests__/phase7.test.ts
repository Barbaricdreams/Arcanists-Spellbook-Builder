import { describe, expect, it } from 'vitest';
import rawSpellsData from '../../data/spellsData.json';
import type { SpellsDatabase } from '../../types/spells';
import type { LobbyPlayerSlot, MatchSettings, TurnActionPacket } from '../../types/match';
import { createLookupMaps } from '../../utils/rules';
import { DEFAULT_MATCH_SETTINGS, buildDefaultSlot } from '../../utils/matchStorage';
import { MatchEngine } from '../matchEngine';
import { hashEngineState } from '../stateHash';
import {
  LockstepSyncController,
  catchUpEngineFromHistory,
  decodeRleMask,
  encodeRleMask,
  type LockstepNetMessage,
} from '../../network/lockstepSync';
import { buildIceServers, DEFAULT_NETWORK_RELAY } from '../../utils/settingsStorage';
import {
  addFriend,
  addIgnored,
  computeEloDelta,
  emptySocialState,
  isSenderIgnored,
  recordRatedMatch,
  setClanTag,
} from '../../utils/socialAndRating';

const spellsDb = rawSpellsData as SpellsDatabase;
const { spellById, bookById } = createLookupMaps(spellsDb);

function makeLoadout(): string[] {
  return [
    'arcane-gate',
    'fire-ball',
    'water-ball',
    'pebble-shot',
    'shock-bomb',
    'fire-arrow',
    'arcane-tower',
    'summon-imps',
    'protection-shield',
    'blink',
    'rain-of-fire',
    'meteor',
    'scatter-rock',
    'quake',
    'flame-shield',
    'frost-arrow',
  ];
}

function makeSettings(overrides: Partial<MatchSettings> = {}): MatchSettings {
  return {
    ...DEFAULT_MATCH_SETTINGS,
    seed: 912345,
    mapStyle: 'grassy-hills',
    armageddon: 'rising-water',
    armageddonTurn: 10,
    turnSeconds: 30,
    shufflePlayers: false,
    ...overrides,
  };
}

function makeSlots(): LobbyPlayerSlot[] {
  return [
    { ...buildDefaultSlot(0, 'human', makeLoadout(), '', 'HostWiz'), sessionToken: 'tok-host' },
    { ...buildDefaultSlot(1, 'human', makeLoadout(), '', 'PeerWiz'), sessionToken: 'tok-peer' },
  ];
}

interface BusNode {
  id: string;
  ctrl: LockstepSyncController;
}

/**
 * In-memory deterministic message bus connecting Host + Clients/Spectators.
 * Host relays LOCKSTEP_INPUT / TURN_CHECKSUM via its own controller; targeted messages
 * deliver only to the matching peer.
 */
function createNetworkBus() {
  const nodes = new Map<string, BusNode>();
  const queue: Array<{ from: string; to: string | 'all'; msg: LockstepNetMessage }> = [];

  const send = (from: string, to: string | 'all', msg: LockstepNetMessage) => {
    queue.push({ from, to, msg });
  };

  const flush = () => {
    let guard = 0;
    while (queue.length > 0 && guard < 500) {
      guard += 1;
      const item = queue.shift()!;
      if (item.to === 'all') {
        for (const [id, node] of nodes.entries()) {
          if (id === item.from) continue;
          // Clients/Spectators only talk to host; host broadcasts to all others
          if (item.from !== 'host' && id !== 'host') continue;
          node.ctrl.handleMessage(item.from, item.msg);
        }
      } else {
        const target = nodes.get(item.to);
        target?.ctrl.handleMessage(item.from, item.msg);
      }
    }
  };

  return { nodes, send, flush };
}

function playOneLockstepTurn(
  host: MatchEngine,
  peers: Array<{ eng: MatchEngine; ctrl: LockstepSyncController }>,
  hostCtrl: LockstepSyncController,
  bus: ReturnType<typeof createNetworkBus>,
  turnIdx: number
): void {
  const active = host.getActiveWizard()!;
  const isHostTurn = active.id === host.wizards[0].id;
  const actorEng = isHostTurn ? host : peers[0].eng;
  const actorCtrl = isHostTurn ? hostCtrl : peers[0].ctrl;

  // Quantized movement burst
  const dx: -1 | 1 = turnIdx % 2 === 0 ? 1 : -1;
  for (let m = 0; m < 4; m++) {
    const movePkt: TurnActionPacket = {
      type: 'MOVE_INPUT',
      wizardId: active.id,
      dx,
      jump: m === 0 ? 'high' : 'none',
    };
    actorEng.applyTurnActionPacket(movePkt);
    actorCtrl.sendLocalAction(movePkt);
    bus.flush();
    for (const e of [host, ...peers.map((p) => p.eng)]) {
      e.stepOneFixedFrame();
    }
    for (const c of [hostCtrl, ...peers.map((p) => p.ctrl)]) {
      c.flushReadyFrames();
    }
  }

  // Cast a Tier-1 spell or summon/tower depending on turn number to exercise terrain, minions & towers
  let spellId = 'fire-ball';
  if (turnIdx === 0) spellId = 'summon-imps';
  else if (turnIdx === 1) spellId = 'arcane-tower';
  else if (turnIdx % 5 === 0) spellId = 'water-ball';
  else if (turnIdx % 3 === 0) spellId = 'pebble-shot';

  const enemy = actorEng.wizards.find((w) => w.id !== active.id)!;
  const angle = enemy.x >= active.x ? -0.65 : -Math.PI + 0.65;
  const castPkt: TurnActionPacket = {
    type: 'CAST_SPELL',
    wizardId: active.id,
    spellId,
    angleRad: angle,
    power: 72,
    targetX: enemy.x,
    targetY: enemy.y,
  };
  actorEng.applyTurnActionPacket(castPkt);
  actorCtrl.sendLocalAction(castPkt);
  bus.flush();

  // Step all peers frame-by-frame until turn advances back to aiming
  for (let f = 0; f < 240; f++) {
    for (const c of [hostCtrl, ...peers.map((p) => p.ctrl)]) {
      c.flushReadyFrames();
    }
    for (const e of [host, ...peers.map((p) => p.eng)]) {
      e.stepOneFixedFrame();
    }
    bus.flush();
    if (host.phase === 'aiming' && peers.every((p) => p.eng.phase === 'aiming')) {
      break;
    }
  }
}

describe('Phase 7: Lockstep Hash Sync, Resync Recovery, Spectators & Social/Rating', () => {
  it('compresses and decompresses destructible 1600x900 terrain masks losslessly via RLE', () => {
    const settings = makeSettings();
    const eng = new MatchEngine(settings, makeSlots(), spellById, bookById);
    eng.terrain.carveCircle(500, 420, 65);
    eng.terrain.carveCircle(920, 460, 48);

    const rle = encodeRleMask(eng.terrain.solidMask);
    expect(rle.length).toBeLessThan(eng.terrain.solidMask.length / 20);
    const decoded = decodeRleMask(rle, eng.terrain.solidMask.length);
    expect(decoded).toEqual(eng.terrain.solidMask);
  });

  it('runs a 20-turn 2-player online lockstep match with 0 checksum mismatches', () => {
    const settings = makeSettings({ seed: 202607, startingHealth: 600 });
    const slots = makeSlots();
    const bus = createNetworkBus();

    let hostCtrl!: LockstepSyncController;
    let clientCtrl!: LockstepSyncController;

    const host = new MatchEngine(
      settings,
      slots,
      spellById,
      bookById,
      undefined,
      undefined,
      (info) => hostCtrl.reportTurnComplete(info)
    );
    const client = new MatchEngine(
      settings,
      slots,
      spellById,
      bookById,
      undefined,
      undefined,
      (info) => clientCtrl.reportTurnComplete(info)
    );

    hostCtrl = new LockstepSyncController({
      role: 'host',
      localId: 'host',
      engine: host,
      sendToPeer: (to, msg) => bus.send('host', to, msg),
    });
    clientCtrl = new LockstepSyncController({
      role: 'client',
      localId: 'peer-1',
      engine: client,
      sendToPeer: (to, msg) => bus.send('peer-1', to, msg),
    });
    bus.nodes.set('host', { id: 'host', ctrl: hostCtrl });
    bus.nodes.set('peer-1', { id: 'peer-1', ctrl: clientCtrl });

    for (let t = 0; t < 22 && host.phase !== 'finished'; t++) {
      playOneLockstepTurn(host, [{ eng: client, ctrl: clientCtrl }], hostCtrl, bus, t);
    }

    expect(host.turnNumber).toBeGreaterThanOrEqual(10);
    expect(hostCtrl.stats.mismatchCount).toBe(0);
    expect(clientCtrl.stats.mismatchCount).toBe(0);
    expect(hostCtrl.stats.verifiedTurns).toBeGreaterThanOrEqual(18);
    expect(hashEngineState(client)).toBe(hashEngineState(host));
  });

  it('detects deliberate desync and recovers within 1 turn via Host RLE snapshot', () => {
    const settings = makeSettings({ seed: 884422, startingHealth: 400 });
    const slots = makeSlots();
    const bus = createNetworkBus();

    let hostCtrl!: LockstepSyncController;
    let clientCtrl!: LockstepSyncController;

    const host = new MatchEngine(
      settings,
      slots,
      spellById,
      bookById,
      undefined,
      undefined,
      (info) => hostCtrl.reportTurnComplete(info)
    );
    const client = new MatchEngine(
      settings,
      slots,
      spellById,
      bookById,
      undefined,
      undefined,
      (info) => clientCtrl.reportTurnComplete(info)
    );

    hostCtrl = new LockstepSyncController({
      role: 'host',
      localId: 'host',
      engine: host,
      sendToPeer: (to, msg) => bus.send('host', to, msg),
    });
    clientCtrl = new LockstepSyncController({
      role: 'client',
      localId: 'peer-1',
      engine: client,
      sendToPeer: (to, msg) => bus.send('peer-1', to, msg),
    });
    bus.nodes.set('host', { id: 'host', ctrl: hostCtrl });
    bus.nodes.set('peer-1', { id: 'peer-1', ctrl: clientCtrl });

    // Play 2 clean turns first
    for (let t = 0; t < 2; t++) {
      playOneLockstepTurn(host, [{ eng: client, ctrl: clientCtrl }], hostCtrl, bus, t);
    }
    expect(hashEngineState(client)).toBe(hashEngineState(host));

    // Inject artificial desync on Client (corrupt HP + carve bogus crater)
    client.wizards[0].hp = 190;
    client.terrain.carveCircle(420, 420, 28);
    expect(hashEngineState(client)).not.toBe(hashEngineState(host));

    // Play 1 more turn -> checksum mismatch triggers automatic Host RLE snapshot recovery
    playOneLockstepTurn(host, [{ eng: client, ctrl: clientCtrl }], hostCtrl, bus, 2);

    expect(hostCtrl.stats.mismatchCount).toBe(1);
    expect(hostCtrl.stats.resyncsSent).toBe(1);
    expect(clientCtrl.stats.resyncsApplied).toBe(1);
    expect(hashEngineState(client)).toBe(hashEngineState(host));

    // Next turn verifies cleanly with 0 new mismatches
    const prevMismatches = hostCtrl.stats.mismatchCount;
    playOneLockstepTurn(host, [{ eng: client, ctrl: clientCtrl }], hostCtrl, bus, 3);
    expect(hostCtrl.stats.mismatchCount).toBe(prevMismatches);
    expect(hashEngineState(client)).toBe(hashEngineState(host));
  });

  it('catches up a late-joining Spectator via history and watches live turns in sync', () => {
    const settings = makeSettings({ seed: 335577 });
    const slots = makeSlots();
    const bus = createNetworkBus();

    let hostCtrl!: LockstepSyncController;
    let clientCtrl!: LockstepSyncController;

    const host = new MatchEngine(
      settings,
      slots,
      spellById,
      bookById,
      undefined,
      undefined,
      (info) => hostCtrl.reportTurnComplete(info)
    );
    const client = new MatchEngine(
      settings,
      slots,
      spellById,
      bookById,
      undefined,
      undefined,
      (info) => clientCtrl.reportTurnComplete(info)
    );

    hostCtrl = new LockstepSyncController({
      role: 'host',
      localId: 'host',
      engine: host,
      sendToPeer: (to, msg) => bus.send('host', to, msg),
    });
    clientCtrl = new LockstepSyncController({
      role: 'client',
      localId: 'peer-1',
      engine: client,
      sendToPeer: (to, msg) => bus.send('peer-1', to, msg),
    });
    bus.nodes.set('host', { id: 'host', ctrl: hostCtrl });
    bus.nodes.set('peer-1', { id: 'peer-1', ctrl: clientCtrl });

    // Run 6 turns before Spectator joins
    for (let t = 0; t < 6; t++) {
      playOneLockstepTurn(host, [{ eng: client, ctrl: clientCtrl }], hostCtrl, bus, t);
    }

    const catchup = hostCtrl.buildSpectatorCatchup(settings, slots, [
      { peerId: 'spec-1', name: 'Watcher' },
    ]);
    if (catchup.type !== 'SPECTATOR_CATCHUP') throw new Error('Expected SPECTATOR_CATCHUP');

    let specCtrl!: LockstepSyncController;
    const caught = catchUpEngineFromHistory(
      catchup.settings,
      catchup.slots,
      catchup.replayEntries,
      catchup.totalFrames,
      catchup.snapshot,
      spellById,
      bookById,
      undefined,
      (info) => specCtrl.reportTurnComplete(info)
    );
    expect(caught.fastForwarded).toBe(true);
    expect(hashEngineState(caught.engine)).toBe(hashEngineState(host));

    specCtrl = new LockstepSyncController({
      role: 'spectator',
      localId: 'spec-1',
      engine: caught.engine,
      sendToPeer: (to, msg) => bus.send('spec-1', to, msg),
    });
    bus.nodes.set('spec-1', { id: 'spec-1', ctrl: specCtrl });

    // Play 3 more live turns with Spectator watching
    for (let t = 6; t < 9; t++) {
      playOneLockstepTurn(
        host,
        [
          { eng: client, ctrl: clientCtrl },
          { eng: caught.engine, ctrl: specCtrl },
        ],
        hostCtrl,
        bus,
        t
      );
    }

    expect(specCtrl.stats.mismatchCount).toBe(0);
    expect(hashEngineState(caught.engine)).toBe(hashEngineState(host));

    const firstFocus = caught.engine.cycleAllLivingUnits('');
    const secondFocus = caught.engine.cycleAllLivingUnits(firstFocus?.id ?? '');
    expect(firstFocus).not.toBeNull();
    expect(secondFocus).not.toBeNull();
    expect(secondFocus!.id).not.toBe(firstFocus!.id);
  });

  it('computes ELO deltas, manages Friends/Ignore/Clan, and builds custom TURN ICE servers', () => {
    expect(computeEloDelta(1000, 1000, true)).toBe(16);
    expect(computeEloDelta(1000, 1000, false)).toBe(-16);

    let social = emptySocialState();
    const winRes = recordRatedMatch(social, 1200, true);
    social = winRes.state;
    expect(winRes.delta).toBeGreaterThan(20);
    expect(social.rating).toBe(1000 + winRes.delta);
    expect(social.peakRating).toBe(social.rating);

    social = setClanTag(social, 'arc!');
    expect(social.clanTag).toBe('ARC');
    social = addFriend(social, 'Merlin');
    expect(social.friends).toEqual(['Merlin']);
    social = addIgnored(social, 'Spammer');
    expect(isSenderIgnored(social, 'spammer')).toBe(true);

    const defaultIce = buildIceServers(DEFAULT_NETWORK_RELAY);
    expect(defaultIce.length).toBe(1);
    const withTurn = buildIceServers({
      turnUrl: 'turn:relay.arcanists.example:3478',
      turnUsername: 'mage',
      turnCredential: 'secret',
      arcaneCityServerUrl: '',
    });
    expect(withTurn.length).toBe(2);
    expect(withTurn[1]).toEqual({
      urls: 'turn:relay.arcanists.example:3478',
      username: 'mage',
      credential: 'secret',
    });
  });
});
