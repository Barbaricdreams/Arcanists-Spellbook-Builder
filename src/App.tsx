import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Play, Settings, Shirt, Sparkles, Swords } from 'lucide-react';
import rawSpellsData from './data/spellsData.json';
import type { SavedBuild, Spell, Spellbook, SpellsDatabase } from './types/spells';
import type {
  AppScreen,
  ChatChannel,
  ChatMessage,
  LobbyPlayerSlot,
  MatchScheme,
  MatchSettings,
  SpectatorInfo,
  TurnActionPacket,
  WizardOutfit,
} from './types/match';
import {
  REQUIRED_SPELL_ID,
  canAddSpell,
  createLookupMaps,
  getDependentEquippedSpells,
  isRequiredSpell,
  normalizeLoadout,
} from './utils/rules';
import { analyzeBuild } from './utils/analyzer';
import {
  CURATED_PRESETS,
  createShareableBuildUrl,
  deleteSavedBuild,
  loadBuildFromUrl,
  loadDraftLoadout,
  loadSavedBuilds,
  saveBuildToStorage,
  saveDraftLoadout,
} from './utils/storage';
import {
  DEFAULT_MATCH_SETTINGS,
  QUICK_TEMPLATES,
  buildDefaultSlot,
  createRoomInviteUrl,
  createSpectateInviteUrl,
  MAP_STYLE_CATALOG,
  deleteMatchScheme,
  generateRoomCode,
  loadMatchSchemes,
  loadPlayerName,
  loadRoomCodeFromUrl,
  loadRoomJoinIntentFromUrl,
  saveMatchScheme,
  savePlayerName,
  type QuickMatchTemplate,
} from './utils/matchStorage';
import { P2PRoomManager } from './network/p2pRoom';
import {
  getOrCreateSessionToken,
  type LockstepNetMessage,
} from './network/lockstepSync';
import { ArcaneCityClient, type PublicRoomListing } from './network/arcaneCityClient';
import { BookSelectorBar } from './components/BookSelectorBar';
import { BookSpellWheel } from './components/BookSpellWheel';
import { PlayerSpellbookPanel } from './components/PlayerSpellbookPanel';
import { BuildAnalyzer } from './components/BuildAnalyzer';
import { SaveLoadModal } from './components/SaveLoadModal';
import { PrereqWarningModal } from './components/PrereqWarningModal';
import { LobbyScreen } from './components/LobbyScreen';
import { MatchSetupScreen } from './components/MatchSetupScreen';
import {
  MatchArena,
  type MatchSyncBridge,
  type SyncCatchupPayload,
} from './components/MatchArena';
import { CharacterCreationScreen } from './components/CharacterCreationScreen';
import { SettingsModal } from './components/SettingsModal';
import { ChooseBooksModal } from './components/ChooseBooksModal';
import { ReplayViewer } from './components/ReplayViewer';
import { GameSceneryBackdrop, TitleCloudsSvg } from './components/Icons';
import { loadSavedOutfit, saveOutfit } from './utils/outfitRenderer';
import {
  buildIceServers,
  loadUserSettings,
  saveUserSettings,
  type UserSettings,
} from './utils/settingsStorage';
import {
  isSenderIgnored,
  loadSocialState,
  recordRatedMatch,
  type SocialRatingState,
} from './utils/socialAndRating';
import { soundEngine } from './audio/soundEngine';
import {
  loadProgression,
  type ProgressionState,
} from './utils/progression';
import {
  deleteReplayFromLibraryAsync,
  loadReplayLibrary,
  loadReplayLibraryAsync,
  saveReplayToLibraryAsync,
  type ReplayFile,
  type ReplayLibraryItem,
} from './engine/replay';
import {
  createTournamentBracket,
  getActiveTournamentMatch,
  recordTournamentWinner,
  type TournamentBracket,
} from './utils/tournament';

const spellsDb = rawSpellsData as SpellsDatabase;

interface ToastState {
  message: string;
  isWarn?: boolean;
}

function nowTimeStr(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function App() {
  const { spellById, bookById } = useMemo(() => createLookupMaps(spellsDb), []);

  const [screen, setScreen] = useState<AppScreen>(() =>
    loadRoomCodeFromUrl() ? 'match-setup' : 'spell-selection'
  );
  const [charReturnScreen, setCharReturnScreen] = useState<'spell-selection' | 'lobby'>('lobby');
  const [playerName, setPlayerName] = useState<string>(() => loadPlayerName());
  const [wizardOutfit, setWizardOutfit] = useState<WizardOutfit>(() => loadSavedOutfit());
  const [userSettings, setUserSettings] = useState<UserSettings>(() => {
    const s = loadUserSettings();
    soundEngine.applySettings(s);
    return s;
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [progression, setProgression] = useState<ProgressionState>(() => loadProgression());
  const [replayLibrary, setReplayLibrary] = useState<ReplayLibraryItem[]>(() => loadReplayLibrary());
  const [activeReplay, setActiveReplay] = useState<ReplayFile | null>(null);
  const [chooseBooksOpen, setChooseBooksOpen] = useState(false);
  const [tournamentBracket, setTournamentBracket] = useState<TournamentBracket | null>(null);
  const [tournamentSettings, setTournamentSettings] = useState<MatchSettings | null>(null);
  const [activeMatchSlots, setActiveMatchSlots] = useState<LobbyPlayerSlot[] | null>(null);
  const [activeMatchSettings, setActiveMatchSettings] = useState<MatchSettings | null>(null);

  const [activeBookId, setActiveBookId] = useState<string>(spellsDb.books[0]?.id ?? 'arcane');
  const [loadoutIds, setLoadoutIds] = useState<string[]>(() => {
    const urlBuild = loadBuildFromUrl();
    return normalizeLoadout(
      urlBuild ?? loadDraftLoadout(),
      spellById,
      spellsDb.maxLoadoutSlots,
      spellsDb.level3MinLowerTierSpells
    );
  });

  const activeBook = bookById.get(activeBookId) ?? spellsDb.books[0];

  const [hoveredSpell, setHoveredSpell] = useState<Spell | null>(null);
  const [pinnedSpell, setPinnedSpell] = useState<Spell | null>(null);
  const [infoMode, setInfoMode] = useState<'book' | 'spell'>('book');
  const [showFamiliarSpells, setShowFamiliarSpells] = useState(false);
  const [savedBuilds, setSavedBuilds] = useState<SavedBuild[]>(() => loadSavedBuilds());
  const [saveLoadOpen, setSaveLoadOpen] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<{
    spell: Spell;
    dependents: Spell[];
  } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(() => {
    const urlBuild = loadBuildFromUrl();
    const room = loadRoomCodeFromUrl();
    if (room) return { message: `Joining online room ${room}...` };
    return urlBuild ? { message: 'Loaded shared build from URL!' } : null;
  });

  // Lobby, Match Setup & P2P State
  const [matchSettings, setMatchSettings] = useState<MatchSettings>(() => ({
    ...DEFAULT_MATCH_SETTINGS,
  }));
  const [lobbySlots, setLobbySlots] = useState<LobbyPlayerSlot[]>(() => [
    buildDefaultSlot(0, 'human', CURATED_PRESETS[0].spellIds, CURATED_PRESETS[0].id, loadPlayerName()),
    buildDefaultSlot(1, 'ai', CURATED_PRESETS[0].spellIds, CURATED_PRESETS[0].id, undefined, 'normal'),
  ]);
  const [matchSchemes, setMatchSchemes] = useState<MatchScheme[]>(() => loadMatchSchemes());
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'sys-welcome',
      sender: 'System',
      text: 'Welcome to Arcane City! Customize your 16-spell Grimoire, configure Match Options, or Host an Online P2P Room.',
      timestamp: nowTimeStr(),
      system: true,
    },
  ]);

  const [roomCode, setRoomCode] = useState<string | null>(() => loadRoomCodeFromUrl());
  const [isOnlineHost, setIsOnlineHost] = useState(false);
  const [isOnlineClient, setIsOnlineClient] = useState(false);
  const [isSpectator, setIsSpectator] = useState<boolean>(
    () => loadRoomJoinIntentFromUrl()?.role === 'spectator'
  );
  const [spectators, setSpectators] = useState<SpectatorInfo[]>([]);
  const [p2pStatus, setP2pStatus] = useState('Offline');
  const [myPeerId, setMyPeerId] = useState<string | null>(null);
  const [incomingPackets, setIncomingPackets] = useState<TurnActionPacket[]>([]);
  const [lockstepInbox, setLockstepInbox] = useState<
    Array<{ senderId: string; msg: LockstepNetMessage }>
  >([]);
  const [pendingCatchup, setPendingCatchup] = useState<SyncCatchupPayload | null>(null);
  const [socialState, setSocialState] = useState<SocialRatingState>(() => loadSocialState());
  const [publicRooms, setPublicRooms] = useState<PublicRoomListing[]>([]);
  const [arcadeServerStatus, setArcadeServerStatus] = useState<
    'offline' | 'connecting' | 'connected' | 'error'
  >('offline');
  const [sessionToken] = useState<string>(() => getOrCreateSessionToken());

  const p2pRef = useRef<P2PRoomManager | null>(null);
  const arcaneCityRef = useRef<ArcaneCityClient | null>(null);
  const matchSyncBridgeRef = useRef<MatchSyncBridge | null>(null);
  const latestSettingsRef = useRef(matchSettings);
  const latestSlotsRef = useRef(lobbySlots);
  const screenRef = useRef(screen);
  const spectatorsRef = useRef(spectators);
  const socialStateRef = useRef(socialState);
  latestSettingsRef.current = matchSettings;
  latestSlotsRef.current = lobbySlots;
  screenRef.current = screen;
  spectatorsRef.current = spectators;
  socialStateRef.current = socialState;

  // Keep Slot 0 synchronized with playerName, wizardOutfit, and active 16-spell loadoutIds
  useEffect(() => {
    setLobbySlots((prev) => {
      if (prev.length === 0) return prev;
      const first = prev[0];
      const nextName = playerName || 'Archmage';
      const sameIds =
        first.spellIds.length === loadoutIds.length &&
        first.spellIds.every((id, i) => id === loadoutIds[i]);
      const sameOutfit = JSON.stringify(first.outfit ?? null) === JSON.stringify(wizardOutfit);
      if (first.name === nextName && sameIds && sameOutfit) return prev;
      return [
        { ...first, name: nextName, spellIds: [...loadoutIds], outfit: wizardOutfit },
        ...prev.slice(1),
      ];
    });
  }, [loadoutIds, playerName, wizardOutfit]);

  useEffect(() => {
    saveDraftLoadout(loadoutIds);
  }, [loadoutIds]);

  useEffect(() => {
    void loadReplayLibraryAsync().then((items) => setReplayLibrary(items));
  }, []);

  const appendChat = useCallback((msg: ChatMessage) => {
    if (!msg.system && isSenderIgnored(socialStateRef.current, msg.sender)) return;
    setChatMessages((prev) => [...prev.slice(-49), msg]);
  }, []);

  // Optional Tier-B WebSocket server directory & ICE/TURN config sync
  useEffect(() => {
    p2pRef.current?.setIceServers(buildIceServers(userSettings.network));
    if (!arcaneCityRef.current) {
      arcaneCityRef.current = new ArcaneCityClient({
        onRooms: (rooms) => setPublicRooms(rooms),
        onStatus: (st) => setArcadeServerStatus(st),
        onChat: (msg) => appendChat(msg),
      });
    }
    arcaneCityRef.current.connect(userSettings.network.arcaneCityServerUrl);
    return () => {
      arcaneCityRef.current?.disconnect();
    };
  }, [userSettings.network, appendChat]);

  // Initialize P2PRoomManager lazily on mount
  useEffect(() => {
    const mgr = new P2PRoomManager({
      onStatusChange: (status, detail) => {
        setP2pStatus(detail ?? status);
        setMyPeerId(mgr.myPeerId);
        if (status === 'error') {
          setToast({ message: detail ?? 'P2P connection error', isWarn: true });
        }
      },
      onRoomState: (settings, slots) => {
        setMatchSettings(settings);
        setLobbySlots(slots);
      },
      onSpectatorsUpdate: (list) => {
        setSpectators(list);
      },
      onJoinRejected: (reason) => {
        setToast({ message: reason, isWarn: true });
        mgr.destroy();
        setRoomCode(null);
        setIsOnlineClient(false);
        setIsSpectator(false);
        setScreen('lobby');
      },
      onChat: (msg) => {
        appendChat(msg);
      },
      onStartMatch: (settings, slots) => {
        setPendingCatchup(null);
        setMatchSettings(settings);
        setLobbySlots(slots);
        setScreen('match');
      },
      onTurnAction: (packet) => {
        setIncomingPackets((prev) => [...prev, packet]);
      },
      onLockstepMessage: (senderId, msg) => {
        if (msg.type === 'SPECTATOR_CATCHUP') {
          setIsSpectator(true);
          setSpectators(msg.spectators);
          setMatchSettings(msg.settings);
          setLobbySlots(msg.slots);
          setPendingCatchup(msg);
          setScreen('match');
          return;
        }
        if (msg.type === 'RECONNECT_SYNC') {
          setIsSpectator(false);
          setMatchSettings(msg.settings);
          setLobbySlots(msg.slots);
          setPendingCatchup(msg);
          setScreen('match');
          setToast({ message: 'Reclaimed slot and re-synchronized match!' });
          return;
        }
        setLockstepInbox((prev) => [...prev, { senderId, msg }]);
      },
      onPeerJoinRequest: (peerId, name, peerSpellIds, outfit, role = 'player', peerSessionToken) => {
        if (role === 'spectator') {
          if (!latestSettingsRef.current.spectatorsEnabled) {
            mgr.sendToPeer(peerId, {
              type: 'JOIN_REJECTED',
              reason: 'Spectators are disabled in this room.',
            });
            return;
          }
          const nextSpecs = [
            ...spectatorsRef.current.filter((sp) => sp.peerId !== peerId),
            { peerId, name: name || 'Spectator' },
          ];
          setSpectators(nextSpecs);
          mgr.broadcast({ type: 'SPECTATORS_UPDATE', spectators: nextSpecs });
          mgr.sendToPeer(peerId, {
            type: 'ROOM_STATE',
            settings: latestSettingsRef.current,
            slots: latestSlotsRef.current,
          });
          if (screenRef.current === 'match' && matchSyncBridgeRef.current) {
            matchSyncBridgeRef.current.sendSpectatorCatchup(peerId, nextSpecs);
          }
          appendChat({
            id: `spec-${Date.now()}`,
            sender: 'System',
            text: `${name || 'Spectator'} is now spectating.`,
            timestamp: nowTimeStr(),
            system: true,
            channel: 'spectator',
          });
          return;
        }

        const cleanSpells = normalizeLoadout(
          peerSpellIds,
          spellById,
          spellsDb.maxLoadoutSlots,
          spellsDb.level3MinLowerTierSpells
        );
        let reclaimedSlotId: string | null = null;
        setLobbySlots((prev) => {
          const reconnectIdx = peerSessionToken
            ? prev.findIndex((s) => s.sessionToken && s.sessionToken === peerSessionToken)
            : -1;
          let next: LobbyPlayerSlot[];
          if (reconnectIdx >= 0) {
            reclaimedSlotId = prev[reconnectIdx].id;
            next = prev.map((s, idx) =>
              idx === reconnectIdx
                ? {
                    ...s,
                    controller: 'human',
                    peerId,
                    disconnected: false,
                    ready: true,
                  }
                : s
            );
          } else {
            const openIdx = prev.findIndex(
              (s, i) => i > 0 && (s.controller === 'remote' || s.controller === 'ai') && !s.peerId
            );
            if (openIdx >= 0) {
              next = prev.map((s, idx) =>
                idx === openIdx
                  ? {
                      ...s,
                      name: name || `Guest ${openIdx + 1}`,
                      controller: 'human',
                      peerId,
                      sessionToken: peerSessionToken,
                      disconnected: false,
                      spellIds: cleanSpells,
                      outfit: outfit ?? s.outfit,
                      ready: false,
                    }
                  : s
              );
            } else {
              const newIdx = prev.length;
              next = [
                ...prev,
                {
                  ...buildDefaultSlot(newIdx, 'human', cleanSpells, '', name || `Guest ${newIdx + 1}`),
                  peerId,
                  sessionToken: peerSessionToken,
                  outfit,
                  ready: false,
                },
              ];
            }
          }
          const updatedSettings = {
            ...latestSettingsRef.current,
            maxPlayers: Math.max(latestSettingsRef.current.maxPlayers, next.length),
          };
          setMatchSettings(updatedSettings);
          mgr.broadcast({ type: 'ROOM_STATE', settings: updatedSettings, slots: next });
          return next;
        });

        if (reclaimedSlotId && screenRef.current === 'match' && matchSyncBridgeRef.current) {
          matchSyncBridgeRef.current.sendReconnectSync(peerId, reclaimedSlotId);
        }

        appendChat({
          id: `join-${Date.now()}`,
          sender: 'System',
          text: reclaimedSlotId ? `${name} reconnected and reclaimed their slot.` : `${name} joined the room.`,
          timestamp: nowTimeStr(),
          system: true,
        });
      },
      onPeerPlayerUpdate: (peerId, data) => {
        setLobbySlots((prev) => {
          const next = prev.map((s) =>
            s.peerId === peerId
              ? {
                  ...s,
                  ready: data.ready,
                  name: data.name ?? s.name,
                  outfit: data.outfit ?? s.outfit,
                  spellIds: data.spellIds
                    ? normalizeLoadout(
                        data.spellIds,
                        spellById,
                        spellsDb.maxLoadoutSlots,
                        spellsDb.level3MinLowerTierSpells
                      )
                    : s.spellIds,
                }
              : s
          );
          mgr.broadcast({ type: 'ROOM_STATE', settings: latestSettingsRef.current, slots: next });
          return next;
        });
      },
      onPeerDisconnected: (peerId) => {
        if (spectatorsRef.current.some((sp) => sp.peerId === peerId)) {
          const nextSpecs = spectatorsRef.current.filter((sp) => sp.peerId !== peerId);
          setSpectators(nextSpecs);
          mgr.broadcast({ type: 'SPECTATORS_UPDATE', spectators: nextSpecs });
          return;
        }
        setLobbySlots((prev) => {
          const next = prev.map((s) =>
            s.peerId === peerId
              ? {
                  ...s,
                  disconnected: true,
                  ready: true,
                }
              : s
          );
          mgr.broadcast({ type: 'ROOM_STATE', settings: latestSettingsRef.current, slots: next });
          return next;
        });
      },
    });
    mgr.setIceServers(buildIceServers(userSettings.network));
    p2pRef.current = mgr;

    const intent = loadRoomJoinIntentFromUrl();
    if (intent) {
      setIsOnlineClient(true);
      setIsOnlineHost(false);
      setIsSpectator(intent.role === 'spectator');
      mgr.joinRoom(
        intent.roomCode,
        loadPlayerName(),
        loadoutIds,
        loadSavedOutfit(),
        intent.role,
        sessionToken
      );
    }

    return () => {
      mgr.destroy();
    };
  }, [appendChat, spellById, sessionToken]);

  useEffect(() => {
    const onHashChange = () => {
      const urlBuild = loadBuildFromUrl();
      if (urlBuild) {
        const valid = normalizeLoadout(
          urlBuild,
          spellById,
          spellsDb.maxLoadoutSlots,
          spellsDb.level3MinLowerTierSpells
        );
        setLoadoutIds(valid);
        setToast({ message: 'Loaded shared build from URL!' });
      }
      const intent = loadRoomJoinIntentFromUrl();
      if (intent && p2pRef.current) {
        setRoomCode(intent.roomCode);
        setIsOnlineClient(true);
        setIsOnlineHost(false);
        setIsSpectator(intent.role === 'spectator');
        setScreen('match-setup');
        p2pRef.current.joinRoom(
          intent.roomCode,
          playerName,
          loadoutIds,
          wizardOutfit,
          intent.role,
          sessionToken
        );
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [spellById, playerName, loadoutIds, wizardOutfit, sessionToken]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const analysis = useMemo(() => analyzeBuild(loadoutIds, spellsDb), [loadoutIds]);

  const unlockedFamiliarBook = useMemo(
    () => analysis.bookBreakdown.find((b) => b.familiarUnlocked)?.book ?? null,
    [analysis]
  );

  const showToast = (message: string, isWarn = false) => {
    setToast({ message, isWarn });
  };

  const handleSelectBook = (bookId: string) => {
    setActiveBookId(bookId);
    setInfoMode('book');
    setPinnedSpell(null);
    setHoveredSpell(null);
    setShowFamiliarSpells(false);
  };

  const handlePinSpell = (spell: Spell) => {
    setPinnedSpell(spell);
    setInfoMode('spell');
  };

  const attemptRemoveSpell = (spellId: string) => {
    if (isRequiredSpell(spellId)) {
      showToast(
        'Arcane Gate is required in Slot 1 of every Spellbook and cannot be removed.',
        true
      );
      return;
    }
    const spell = spellById.get(spellId);
    if (!spell) return;
    const dependents = getDependentEquippedSpells(
      spellId,
      loadoutIds,
      spellById,
      spellsDb.level3MinLowerTierSpells
    );
    if (dependents.length > 0) {
      setPendingRemoval({ spell, dependents });
      return;
    }
    setLoadoutIds((prev) => prev.filter((id) => id !== spellId));
  };

  const handleToggleSpell = (spell: Spell) => {
    if (spell.tier === 'familiar') {
      showToast(
        `${spell.name} unlocks automatically in-match at Familiar Lv ${spell.familiarLevelRequired ?? 1}.`
      );
      return;
    }

    if (loadoutIds.includes(spell.id)) {
      attemptRemoveSpell(spell.id);
      return;
    }

    const check = canAddSpell(
      spell,
      loadoutIds,
      spellById,
      spellsDb.maxLoadoutSlots,
      spellsDb.level3MinLowerTierSpells
    );
    if (!check.allowed) {
      showToast(check.reason ?? 'Cannot add spell.', true);
      return;
    }

    setLoadoutIds((prev) => [...prev, spell.id]);
  };

  const handleEquipFullBook = (book: Spellbook) => {
    const ordered = [...book.spells]
      .filter((s) => s.tier !== 'familiar')
      .sort((a, b) => Number(a.tier) - Number(b.tier));

    let next = [...loadoutIds];
    let added = 0;

    for (const spell of ordered) {
      if (next.length >= spellsDb.maxLoadoutSlots) break;
      if (
        canAddSpell(
          spell,
          next,
          spellById,
          spellsDb.maxLoadoutSlots,
          spellsDb.level3MinLowerTierSpells
        ).allowed
      ) {
        next.push(spell.id);
        added += 1;
      }
    }

    if (added === 0) {
      showToast(
        next.length >= spellsDb.maxLoadoutSlots
          ? `Your ${spellsDb.maxLoadoutSlots}-slot Spellbook is already full.`
          : `All equippable ${book.shortName} spells are already in your Spellbook.`,
        next.length >= spellsDb.maxLoadoutSlots
      );
      return;
    }

    setLoadoutIds(next);
    const totalBook = ordered.length;
    const nowInBook = next.filter((id) => spellById.get(id)?.bookId === book.id).length;
    if (nowInBook < totalBook) {
      showToast(
        `Added ${added} ${book.shortName} spells (stopped at ${spellsDb.maxLoadoutSlots}-slot limit).`,
        true
      );
    } else {
      showToast(
        `Equipped all ${totalBook} ${book.shortName} spells—${book.familiar.name} Familiar unlocked!`
      );
    }
  };

  const handleClearBook = (bookId: string) => {
    setLoadoutIds((prev) =>
      prev.filter((id) => id === REQUIRED_SPELL_ID || spellById.get(id)?.bookId !== bookId)
    );
    const book = bookById.get(bookId);
    if (book) {
      showToast(
        bookId === 'arcane'
          ? 'Removed optional Arcane spells (Arcane Gate remains locked in Slot 1).'
          : `Removed all ${book.shortName} spells from your Spellbook.`
      );
    }
  };

  const handleClearAll = () => {
    setLoadoutIds(
      normalizeLoadout([], spellById, spellsDb.maxLoadoutSlots, spellsDb.level3MinLowerTierSpells)
    );
    if (window.location.hash.includes('build=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    showToast('Cleared Spellbook (Arcane Gate remains locked in Slot 1).');
  };

  const handleConfirmCascadeRemove = () => {
    if (!pendingRemoval) return;
    const idsToDrop = new Set([
      pendingRemoval.spell.id,
      ...pendingRemoval.dependents.map((d) => d.id),
    ]);
    setLoadoutIds((prev) => prev.filter((id) => !idsToDrop.has(id)));
    showToast(
      `Removed ${pendingRemoval.spell.name} and ${pendingRemoval.dependents
        .map((d) => d.name)
        .join(', ')}.`
    );
    setPendingRemoval(null);
  };

  const handleSaveBuild = (name: string) => {
    const next = saveBuildToStorage(name, loadoutIds);
    setSavedBuilds(next);
    showToast(`Saved build "${name.trim() || 'Arcanist Build'}" to localStorage.`);
  };

  const handleLoadBuild = (build: SavedBuild) => {
    const validIds = normalizeLoadout(
      build.spellIds,
      spellById,
      spellsDb.maxLoadoutSlots,
      spellsDb.level3MinLowerTierSpells
    );
    setLoadoutIds(validIds);
    setSaveLoadOpen(false);
    showToast(`Loaded "${build.name}" (${validIds.length} spells).`);
  };

  const handleDeleteBuild = (id: string) => {
    const next = deleteSavedBuild(id);
    setSavedBuilds(next);
    showToast('Deleted saved build.');
  };

  const handleCopyShareLink = async () => {
    if (loadoutIds.length === 0) {
      showToast('Equip at least 1 spell before sharing a build link.', true);
      return;
    }
    const shareUrl = createShareableBuildUrl(loadoutIds);
    window.history.replaceState(null, '', `#build=${loadoutIds.join(',')}`);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Shareable build URL copied to clipboard!');
    } catch {
      showToast('Build URL updated in address bar—copy it to share with friends!');
    }
  };

  // Lobby & Match Handlers
  const handleLaunchTemplate = (tpl: QuickMatchTemplate) => {
    p2pRef.current?.destroy();
    setRoomCode(null);
    setIsOnlineHost(false);
    setIsOnlineClient(false);

    const nextSettings: MatchSettings = {
      ...DEFAULT_MATCH_SETTINGS,
      ...tpl.settings,
      seed: Math.floor(100000 + Math.random() * 899999),
    };
    if (tpl.id === 'preset-sino') {
      const maps = MAP_STYLE_CATALOG.map((m) => m.id);
      nextSettings.mapStyle = maps[Math.floor(Math.random() * maps.length)];
    }
    const nextSlots: LobbyPlayerSlot[] = [
      buildDefaultSlot(0, 'human', loadoutIds, '', playerName),
    ];
    for (let i = 1; i < nextSettings.maxPlayers; i++) {
      const preset = CURATED_PRESETS[(i - 1) % CURATED_PRESETS.length];
      nextSlots.push(
        buildDefaultSlot(
          i,
          'ai',
          preset.spellIds,
          preset.id,
          undefined,
          tpl.aiDifficulty
        )
      );
    }
    if (tpl.id === 'preset-sino' && nextSlots.length === 4) {
      const teams = [1, 1, 2, 2].sort(() => Math.random() - 0.5);
      nextSlots.forEach((s, idx) => {
        s.team = teams[idx];
      });
    }
    setMatchSettings(nextSettings);
    setLobbySlots(nextSlots);
    setScreen('match-setup');
  };

  const handleHostOnlineRoom = (mode: 'unrated' | 'rated' | 'team-rated' = 'unrated') => {
    const code = generateRoomCode();
    setRoomCode(code);
    setIsOnlineHost(true);
    setIsOnlineClient(false);
    setIsSpectator(false);
    setSpectators([]);
    setPendingCatchup(null);

    const isTeam = mode === 'team-rated';
    const isRated = mode === 'rated' || mode === 'team-rated';
    const nextSettings: MatchSettings = {
      ...DEFAULT_MATCH_SETTINGS,
      maxPlayers: isTeam ? 4 : 2,
      gameMode: isTeam ? 'teams' : 'ffa',
      elementalsLevel: isRated ? 3 : DEFAULT_MATCH_SETTINGS.elementalsLevel,
      whoCanJoin: isRated ? 'similar-rating' : 'invite-only',
      seed: Math.floor(100000 + Math.random() * 899999),
    };
    const nextSlots: LobbyPlayerSlot[] = [
      { ...buildDefaultSlot(0, 'human', loadoutIds, '', playerName), sessionToken },
      buildDefaultSlot(1, 'remote', CURATED_PRESETS[0].spellIds, CURATED_PRESETS[0].id, 'Waiting for Friend...'),
    ];
    if (isTeam) {
      nextSlots.push(
        buildDefaultSlot(2, 'remote', CURATED_PRESETS[1].spellIds, CURATED_PRESETS[1].id, 'Waiting for Ally...'),
        buildDefaultSlot(3, 'remote', CURATED_PRESETS[2].spellIds, CURATED_PRESETS[2].id, 'Waiting for Rival...')
      );
    }
    setMatchSettings(nextSettings);
    setLobbySlots(nextSlots);
    setScreen('match-setup');
    p2pRef.current?.hostRoom(code);
    arcaneCityRef.current?.publishRoom({
      roomCode: code,
      owner: playerName || 'Archmage',
      players: 1,
      maxPlayers: nextSettings.maxPlayers,
      avgRating: socialState.rating,
      mapStyle: nextSettings.mapStyle,
      optionsSummary: isRated ? 'Rated · Lv3 Elementals' : 'Unrated P2P',
      status: 'join',
      elapsedMinutes: 0,
      spectators: 0,
    });
    showToast(`Hosted Online Room ${code}! Click Invite Players to copy the join link.`);
  };

  const handleJoinOnlineRoom = (code: string) => {
    setRoomCode(code);
    setIsOnlineClient(true);
    setIsOnlineHost(false);
    setIsSpectator(false);
    setPendingCatchup(null);
    setScreen('match-setup');
    p2pRef.current?.joinRoom(code, playerName, loadoutIds, wizardOutfit, 'player', sessionToken);
  };

  const handleSpectateOnlineRoom = (code: string) => {
    setRoomCode(code);
    setIsOnlineClient(true);
    setIsOnlineHost(false);
    setIsSpectator(true);
    setPendingCatchup(null);
    setScreen('match-setup');
    p2pRef.current?.joinRoom(code, playerName, loadoutIds, wizardOutfit, 'spectator', sessionToken);
  };

  const handleSendChat = (text: string, channel: ChatChannel = 'lobby') => {
    const taggedSender = socialState.clanTag
      ? `[${socialState.clanTag}] ${playerName || 'Archmage'}`
      : playerName || 'Archmage';
    const msg: ChatMessage = {
      id: `chat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      sender: taggedSender,
      text,
      timestamp: nowTimeStr(),
      channel,
    };
    appendChat(msg);
    if (isOnlineHost || isOnlineClient) {
      p2pRef.current?.broadcast({ type: 'CHAT', message: msg });
    }
    arcaneCityRef.current?.sendLobbyChat(msg);
  };

  const handleUpdateSettings = (next: MatchSettings) => {
    setMatchSettings(next);
    if (isOnlineHost) {
      p2pRef.current?.broadcast({ type: 'ROOM_STATE', settings: next, slots: lobbySlots });
    }
  };

  const handleUpdateSlots = (next: LobbyPlayerSlot[]) => {
    setLobbySlots(next);
    if (isOnlineHost) {
      p2pRef.current?.broadcast({ type: 'ROOM_STATE', settings: matchSettings, slots: next });
    }
  };

  const launchWithSlots = (effectiveSlots: LobbyPlayerSlot[]) => {
    if (matchSettings.gameMode === 'tournament' && !isOnlineHost && !isOnlineClient) {
      const bracket = createTournamentBracket(effectiveSlots);
      const firstMatch = getActiveTournamentMatch(bracket);
      if (firstMatch) {
        const duelSettings: MatchSettings = {
          ...matchSettings,
          maxPlayers: 2,
          gameMode: 'ffa',
        };
        setTournamentBracket(bracket);
        setTournamentSettings(duelSettings);
        setActiveMatchSettings(duelSettings);
        setActiveMatchSlots([firstMatch.slotA, firstMatch.slotB]);
        setScreen('match');
        return;
      }
    }
    setTournamentBracket(null);
    setTournamentSettings(null);
    setActiveMatchSettings(null);
    setActiveMatchSlots(effectiveSlots);
    if (isOnlineHost) {
      p2pRef.current?.broadcast({
        type: 'START_MATCH',
        settings: matchSettings,
        slots: effectiveSlots,
      });
    }
    setScreen('match');
  };

  const handleStartMatch = () => {
    if (matchSettings.chooseBooks && !isOnlineClient) {
      setChooseBooksOpen(true);
      return;
    }
    launchWithSlots(lobbySlots);
  };

  const handleTournamentMatchComplete = (winnerSlotId: string) => {
    if (!tournamentBracket) return;
    const nextBracket = recordTournamentWinner(tournamentBracket, winnerSlotId);
    if (nextBracket.champion) {
      setTournamentBracket(null);
      setTournamentSettings(null);
      setActiveMatchSettings(null);
      setActiveMatchSlots(null);
      showToast(`Tournament Champion: ${nextBracket.champion.name}!`);
      setScreen('match-setup');
      return;
    }
    const nextMatch = getActiveTournamentMatch(nextBracket);
    if (!nextMatch) {
      setTournamentBracket(null);
      setScreen('match-setup');
      return;
    }
    const nextDuelSettings: MatchSettings = {
      ...(tournamentSettings ?? matchSettings),
      seed: Math.floor(100000 + Math.random() * 899999),
      maxPlayers: 2,
      gameMode: 'ffa',
    };
    setTournamentBracket(nextBracket);
    setTournamentSettings(nextDuelSettings);
    setActiveMatchSettings(nextDuelSettings);
    setActiveMatchSlots([nextMatch.slotA, nextMatch.slotB]);
  };

  const handleWatchReplay = (file: ReplayFile) => {
    setActiveReplay(file);
    setScreen('replay');
  };

  const handleImportReplay = (file: ReplayFile) => {
    void saveReplayToLibraryAsync(file).then((items) => setReplayLibrary(items));
    setActiveReplay(file);
    setScreen('replay');
    showToast(`Imported replay "${file.title}"`);
  };

  const handleDeleteReplay = (id: string) => {
    void deleteReplayFromLibraryAsync(id).then((items) => setReplayLibrary(items));
    showToast('Deleted replay.');
  };

  const handleCopyInviteLink = async () => {
    if (!roomCode) return;
    const url = createRoomInviteUrl(roomCode);
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Copied invite link for Room ${roomCode}!`);
    } catch {
      showToast(`Share Room Code ${roomCode} with your friends!`);
    }
  };

  const handleCopySpectateLink = async () => {
    if (!roomCode) return;
    const url = createSpectateInviteUrl(roomCode);
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Copied Spectate link for Room ${roomCode}!`);
    } catch {
      showToast(`Share Spectate Room Code ${roomCode}!`);
    }
  };

  return (
    <>
      {screen !== 'match' && screen !== 'replay' && <GameSceneryBackdrop />}

      {screen === 'replay' && activeReplay && (
        <ReplayViewer
          file={activeReplay}
          spellById={spellById}
          bookById={bookById}
          onBack={() => setScreen('lobby')}
          onImportReplay={handleImportReplay}
        />
      )}

      {screen === 'match' && (
        <MatchArena
          settings={activeMatchSettings ?? matchSettings}
          slots={activeMatchSlots ?? lobbySlots}
          spellById={spellById}
          bookById={bookById}
          userSettings={userSettings}
          isOnlineMatch={isOnlineHost || isOnlineClient}
          isOnlineHost={isOnlineHost}
          isSpectator={isSpectator}
          spectators={spectators}
          myPeerId={myPeerId}
          incomingPackets={incomingPackets}
          onConsumePackets={() => setIncomingPackets([])}
          onBroadcastPacket={(packet) =>
            p2pRef.current?.broadcast({ type: 'TURN_ACTION', packet })
          }
          initialSyncCatchup={pendingCatchup}
          lockstepMessages={lockstepInbox}
          onConsumeLockstepMessages={() => setLockstepInbox([])}
          onSendLockstepMessage={(targetPeerId, msg) => {
            if (targetPeerId === 'all') p2pRef.current?.broadcast(msg);
            else p2pRef.current?.sendToPeer(targetPeerId, msg);
          }}
          onRegisterSyncBridge={(bridge) => {
            matchSyncBridgeRef.current = bridge;
          }}
          chatMessages={chatMessages}
          onSendChat={handleSendChat}
          onOpenSettings={() => setSettingsOpen(true)}
          onExitToSetup={() => {
            setTournamentBracket(null);
            setActiveMatchSettings(null);
            setActiveMatchSlots(null);
            setPendingCatchup(null);
            if (isSpectator) {
              p2pRef.current?.destroy();
              setRoomCode(null);
              setIsOnlineClient(false);
              setIsSpectator(false);
              setScreen('lobby');
            } else {
              setScreen('match-setup');
            }
          }}
          onEditSpellbook={() => {
            setTournamentBracket(null);
            setActiveMatchSettings(null);
            setActiveMatchSlots(null);
            setPendingCatchup(null);
            setScreen('spell-selection');
          }}
          tournamentBracket={tournamentBracket}
          tournamentRoundName={
            tournamentBracket ? getActiveTournamentMatch(tournamentBracket)?.roundName ?? null : null
          }
          onTournamentMatchComplete={handleTournamentMatchComplete}
          onWatchReplay={handleWatchReplay}
          onReplaySaved={(items) => setReplayLibrary(items)}
          onProgressionUpdated={(res) => setProgression(res.state)}
          onRatedMatchResult={(won) => {
            const res = recordRatedMatch(socialStateRef.current, socialStateRef.current.rating, won);
            setSocialState(res.state);
            showToast(
              `Rated Match: ${res.delta >= 0 ? `+${res.delta}` : res.delta} ELO (${res.state.rating})`
            );
          }}
        />
      )}

      {screen === 'character-creation' && (
        <CharacterCreationScreen
          outfit={wizardOutfit}
          playerName={playerName}
          onSaveOutfit={(next) => {
            const saved = saveOutfit(next);
            setWizardOutfit(saved);
            showToast('Saved Arcanist Outfit!');
          }}
          onReturn={() => setScreen(charReturnScreen)}
        />
      )}

      {screen === 'lobby' && (
        <LobbyScreen
          playerName={playerName}
          onChangePlayerName={(n) => setPlayerName(savePlayerName(n))}
          wizardOutfit={wizardOutfit}
          loadoutIds={loadoutIds}
          spellById={spellById}
          bookById={bookById}
          unlockedFamiliarBook={unlockedFamiliarBook}
          chatMessages={chatMessages}
          progression={progression}
          replayLibrary={replayLibrary}
          socialState={socialState}
          onUpdateSocial={(next) => setSocialState(next)}
          publicRooms={publicRooms}
          arcadeServerStatus={arcadeServerStatus}
          onSendChat={handleSendChat}
          onEditSpellbook={() => setScreen('spell-selection')}
          onOpenCharacterCreation={() => {
            setCharReturnScreen('lobby');
            setScreen('character-creation');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onLaunchTemplate={handleLaunchTemplate}
          onHostOnlineRoom={handleHostOnlineRoom}
          onJoinOnlineRoom={handleJoinOnlineRoom}
          onSpectateOnlineRoom={handleSpectateOnlineRoom}
          onWatchReplay={handleWatchReplay}
          onImportReplay={handleImportReplay}
          onDeleteReplay={handleDeleteReplay}
          onWarnToast={(msg) => showToast(msg, true)}
        />
      )}

      {screen === 'match-setup' && (
        <MatchSetupScreen
          settings={matchSettings}
          slots={lobbySlots}
          spectators={spectators}
          isSpectator={isSpectator}
          isOnlineHost={isOnlineHost}
          isOnlineClient={isOnlineClient}
          roomCode={roomCode}
          p2pStatus={p2pStatus}
          loadoutIds={loadoutIds}
          spellById={spellById}
          bookById={bookById}
          unlockedFamiliarBook={unlockedFamiliarBook}
          presets={CURATED_PRESETS}
          schemes={matchSchemes}
          chatMessages={chatMessages}
          onSendChat={handleSendChat}
          onUpdateSettings={handleUpdateSettings}
          onUpdateSlots={handleUpdateSlots}
          onSaveScheme={(name) => {
            setMatchSchemes(saveMatchScheme(name, matchSettings));
            showToast(`Saved Match Scheme "${name || 'Custom Scheme'}".`);
          }}
          onLoadScheme={(sc) => {
            handleUpdateSettings({ ...sc.settings });
            showToast(`Loaded Match Scheme "${sc.name}".`);
          }}
          onDeleteScheme={(id) => {
            setMatchSchemes(deleteMatchScheme(id));
            showToast('Deleted Match Scheme.');
          }}
          onCopyInviteLink={handleCopyInviteLink}
          onCopySpectateLink={handleCopySpectateLink}
          onBackToLobby={() => {
            p2pRef.current?.destroy();
            setRoomCode(null);
            setIsOnlineHost(false);
            setIsOnlineClient(false);
            setIsSpectator(false);
            setSpectators([]);
            setPendingCatchup(null);
            setScreen('lobby');
          }}
          onEditSpellbook={() => setScreen('spell-selection')}
          onOpenSettings={() => setSettingsOpen(true)}
          onStartMatch={handleStartMatch}
          onToggleClientReady={() => {
            const next = lobbySlots.map((s) =>
              s.peerId === myPeerId ? { ...s, ready: !s.ready } : s
            );
            setLobbySlots(next);
            p2pRef.current?.broadcast({
              type: 'PLAYER_READY',
              slotId: 'client',
              ready: true,
              spellIds: loadoutIds,
              name: playerName,
              outfit: wizardOutfit,
            });
          }}
        />
      )}

      {screen === 'spell-selection' && (
        <div
          className="app-shell"
          style={
            {
              '--book-accent': activeBook.accentColor,
              '--book-secondary': activeBook.secondaryColor,
            } as React.CSSProperties
          }
        >
          {/* Top Game Title Banner + Top-Left LOBBY / PLAY + Top-Right LOAD / SAVE / SHARE */}
          <header className="game-top-bar">
            <div className="corner-left-nav">
              <div className="corner-action-row">
                <button
                  type="button"
                  className="game-btn game-btn-corner"
                  onClick={() => setScreen('lobby')}
                >
                  <Swords size={14} />
                  LOBBY
                </button>
                <button
                  type="button"
                  className="game-btn game-btn-corner"
                  onClick={() => handleLaunchTemplate(QUICK_TEMPLATES[0])}
                  title="Jump straight to Match Setup vs AI"
                >
                  <Play size={14} />
                  PLAY
                </button>
              </div>
              <div className="corner-action-row">
                <button
                  type="button"
                  className="game-btn game-btn-sm"
                  onClick={() => {
                    setCharReturnScreen('spell-selection');
                    setScreen('character-creation');
                  }}
                  title="Customize Wizard Outfit"
                >
                  <Shirt size={13} />
                  OUTFIT
                </button>
                <button
                  type="button"
                  className="game-btn game-btn-sm"
                  onClick={() => setSettingsOpen(true)}
                  title="Audio & Keybind Settings"
                >
                  <Settings size={13} />
                  SETTINGS
                </button>
              </div>
            </div>

            <div className="title-cloud-stage">
              <TitleCloudsSvg />
              <h1 className="spell-selection-title">Spell Selection</h1>
            </div>

            <div className="corner-load-save">
              <div className="corner-action-row">
                <button
                  type="button"
                  className="game-btn game-btn-corner"
                  onClick={() => setSaveLoadOpen(true)}
                >
                  LOAD
                </button>
                <button
                  type="button"
                  className="game-btn game-btn-corner"
                  onClick={() => setSaveLoadOpen(true)}
                >
                  SAVE
                </button>
              </div>
              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={handleCopyShareLink}
                disabled={loadoutIds.length === 0}
                title="Copy shareable link for friends"
              >
                SHARE BUILD URL
              </button>
            </div>
          </header>

          {/* Unified Central Dark-Indigo Game Window */}
          <main className="game-window">
            <div className="window-meta-strip">
              <div className="meta-pill-group">
                <span className="game-meta-tag" style={{ color: '#f4d678' }}>
                  Arcanists Spellbook Builder &amp; Analyzer
                </span>
                <span className="game-meta-tag">
                  Restrictions: <strong>Standard (16-Slot)</strong>
                </span>
                <span className="game-meta-tag">
                  Spellbooks: <strong>{spellsDb.books.length}</strong>
                </span>
              </div>
              <div className="meta-pill-group">
                <span className="game-meta-tag">
                  Equipped:{' '}
                  <strong>
                    {loadoutIds.length}/{spellsDb.maxLoadoutSlots}
                  </strong>
                </span>
                <span className="game-meta-tag">
                  Appraisal Rank: <strong>{analysis.grade}</strong>
                </span>
              </div>
            </div>

            {/* 17-Book Single-Row Icon Tray */}
            <BookSelectorBar
              books={spellsDb.books}
              activeBookId={activeBook.id}
              loadoutIds={loadoutIds}
              spellById={spellById}
              onSelectBook={handleSelectBook}
            />

            {/* Side-by-Side: Left 12-Spell Book Wheel + Right 2x8 Player Spellbook & Charcoal Info Box */}
            <div className="selection-interior">
              <BookSpellWheel
                book={activeBook}
                loadoutIds={loadoutIds}
                minLowerTierForLv3={spellsDb.level3MinLowerTierSpells}
                spellById={spellById}
                hoveredSpell={hoveredSpell}
                pinnedSpell={pinnedSpell}
                infoMode={infoMode}
                showFamiliarSpells={showFamiliarSpells}
                onToggleFamiliarView={() => setShowFamiliarSpells((prev) => !prev)}
                onHoverSpell={setHoveredSpell}
                onPinSpell={handlePinSpell}
                onToggleSpell={handleToggleSpell}
                onEquipFullBook={handleEquipFullBook}
                onClearBook={handleClearBook}
              />

              <PlayerSpellbookPanel
                activeBook={activeBook}
                loadoutIds={loadoutIds}
                maxSlots={spellsDb.maxLoadoutSlots}
                minLowerTierForLv3={spellsDb.level3MinLowerTierSpells}
                spellById={spellById}
                bookById={bookById}
                unlockedFamiliarBook={
                  analysis.bookBreakdown.find((b) => b.familiarUnlocked) ?? null
                }
                hoveredSpell={hoveredSpell}
                pinnedSpell={pinnedSpell}
                infoMode={infoMode}
                showFamiliarSpells={showFamiliarSpells}
                onToggleFamiliarView={() => setShowFamiliarSpells((prev) => !prev)}
                onHoverSpell={setHoveredSpell}
                onPinSpell={handlePinSpell}
                onShowBookInfo={() => {
                  setInfoMode('book');
                  setPinnedSpell(null);
                }}
                onRemoveSlot={attemptRemoveSpell}
                onClearAll={handleClearAll}
              />
            </div>
          </main>

          {/* Bottom Game-Framed Grimoire Appraisal */}
          <BuildAnalyzer analysis={analysis} />

          {/* Modals */}
          <SaveLoadModal
            isOpen={saveLoadOpen}
            currentLoadoutIds={loadoutIds}
            savedBuilds={savedBuilds}
            presets={CURATED_PRESETS}
            spellById={spellById}
            bookById={bookById}
            onClose={() => setSaveLoadOpen(false)}
            onSaveBuild={handleSaveBuild}
            onLoadBuild={handleLoadBuild}
            onDeleteBuild={handleDeleteBuild}
            onCopyShareLink={handleCopyShareLink}
          />

          <PrereqWarningModal
            spellToRemove={pendingRemoval?.spell ?? null}
            dependents={pendingRemoval?.dependents ?? []}
            onCancel={() => setPendingRemoval(null)}
            onConfirmCascadeRemove={handleConfirmCascadeRemove}
          />
        </div>
      )}

      <SettingsModal
        isOpen={settingsOpen}
        settings={userSettings}
        onUpdate={(next) => {
          const saved = saveUserSettings(next);
          soundEngine.applySettings(saved);
          setUserSettings(saved);
        }}
        onClose={() => setSettingsOpen(false)}
      />

      {chooseBooksOpen && (
        <ChooseBooksModal
          slots={lobbySlots}
          settings={matchSettings}
          spellById={spellById}
          bookById={bookById}
          onCancel={() => setChooseBooksOpen(false)}
          onConfirm={(updatedSlots) => {
            setLobbySlots(updatedSlots);
            setChooseBooksOpen(false);
            launchWithSlots(updatedSlots);
          }}
        />
      )}

      {toast && (
        <div
          className={`toast-banner ${toast.isWarn ? 'is-warn' : ''}`}
          role="status"
          aria-live="polite"
        >
          {toast.isWarn ? (
            <AlertTriangle size={16} color="#f59e0b" />
          ) : (
            <Sparkles size={16} color="#ffd447" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}

export default App;
