import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Sparkles } from 'lucide-react';
import rawSpellsData from './data/spellsData.json';
import type { SavedBuild, Spell, Spellbook, SpellsDatabase } from './types/spells';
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
import { BookSelectorBar } from './components/BookSelectorBar';
import { BookSpellWheel } from './components/BookSpellWheel';
import { PlayerSpellbookPanel } from './components/PlayerSpellbookPanel';
import { BuildAnalyzer } from './components/BuildAnalyzer';
import { SaveLoadModal } from './components/SaveLoadModal';
import { PrereqWarningModal } from './components/PrereqWarningModal';
import { GameSceneryBackdrop, TitleCloudsSvg } from './components/Icons';

const spellsDb = rawSpellsData as SpellsDatabase;

interface ToastState {
  message: string;
  isWarn?: boolean;
}

export function App() {
  const { spellById, bookById } = useMemo(() => createLookupMaps(spellsDb), []);

  const [activeBookId, setActiveBookId] = useState<string>(spellsDb.books[0]?.id ?? 'arcane');
  const [loadoutIds, setLoadoutIds] = useState<string[]>(() => {
    const urlBuild = loadBuildFromUrl();
    return normalizeLoadout(urlBuild ?? loadDraftLoadout(), spellById, spellsDb.maxLoadoutSlots);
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
    return urlBuild ? { message: 'Loaded shared build from URL!' } : null;
  });

  useEffect(() => {
    saveDraftLoadout(loadoutIds);
  }, [loadoutIds]);

  useEffect(() => {
    const onHashChange = () => {
      const urlBuild = loadBuildFromUrl();
      if (urlBuild) {
        const valid = normalizeLoadout(urlBuild, spellById, spellsDb.maxLoadoutSlots);
        setLoadoutIds(valid);
        setToast({ message: 'Loaded shared build from URL!' });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [spellById]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const analysis = useMemo(() => analyzeBuild(loadoutIds, spellsDb), [loadoutIds]);

  const unlockedFamiliarBook = useMemo(
    () => analysis.bookBreakdown.find((b) => b.familiarUnlocked) ?? null,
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
    const dependents = getDependentEquippedSpells(spellId, loadoutIds, spellById);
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

    const check = canAddSpell(spell, loadoutIds, spellById, spellsDb.maxLoadoutSlots);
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
      if (next.includes(spell.id)) continue;
      if (!spell.prerequisiteId || next.includes(spell.prerequisiteId)) {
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
    setLoadoutIds(normalizeLoadout([], spellById, spellsDb.maxLoadoutSlots));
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
    const validIds = normalizeLoadout(build.spellIds, spellById, spellsDb.maxLoadoutSlots);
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

  return (
    <>
      <GameSceneryBackdrop />

      <div
        className="app-shell"
        style={
          {
            '--book-accent': activeBook.accentColor,
            '--book-secondary': activeBook.secondaryColor,
          } as React.CSSProperties
        }
      >
        {/* Top Game Title Banner + Corner LOAD / SAVE / SHARE Buttons */}
        <header className="game-top-bar">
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
              unlockedFamiliarBook={unlockedFamiliarBook}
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

        {/* Bottom Game-Framed Build Effectiveness Analyzer */}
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
      </div>
    </>
  );
}

export default App;
