export type SpellTier = 1 | 2 | 3 | 'familiar';

export type SpellType =
  | 'Ball'
  | 'Bomb'
  | 'Arrow'
  | 'Bolt'
  | 'Targeted'
  | 'Personal'
  | 'Minion'
  | 'Tower'
  | 'Arena';

export type SpellRole =
  | 'offense'
  | 'defense'
  | 'healing'
  | 'mobility'
  | 'minion'
  | 'tower'
  | 'utility';

export interface FamiliarInfo {
  name: string;
  icon: string;
  wikiFile: string;
  healthCostPerLevel: number;
  maxLevel: number;
  unlockRequirement: string;
  passiveEffect: string;
  level5Bonus: string;
}

export interface Spell {
  id: string;
  bookId: string;
  name: string;
  tier: SpellTier;
  spellType: SpellType;
  prerequisiteId: string | null;
  familiarLevelRequired: number | null;
  damage: string | null;
  healing: string | null;
  charges: string;
  cooldown: string;
  description: string;
  roles: SpellRole[];
  tags: string[];
  iconKey: string;
  icon: string;
  wikiFile: string;
}

export interface Spellbook {
  id: string;
  name: string;
  shortName: string;
  accentColor: string;
  secondaryColor: string;
  icon: string;
  wikiFile: string;
  themeDescription: string;
  playstyleTags: string[];
  familiar: FamiliarInfo;
  spells: Spell[];
}

export interface SpellsDatabase {
  version: string;
  maxLoadoutSlots: number;
  level3MinLowerTierSpells: number;
  books: Spellbook[];
}

export interface SavedBuild {
  id: string;
  name: string;
  spellIds: string[];
  updatedAt: string;
  isPreset?: boolean;
}

export type PresetPlaystyle =
  | 'Meta / Competitive'
  | 'Burst & Nuke'
  | 'Control & Ring-Out'
  | 'Minions & Swarm'
  | 'Tank & Sustain'
  | 'Mobility & Trickster'
  | 'Creative & Hybrid';

export type PresetDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export interface PresetBuild extends SavedBuild {
  playstyle: PresetPlaystyle;
  difficulty: PresetDifficulty;
  primaryBookId: string;
  isFullBook: boolean;
  summary: string;
  keyCombo: string;
}

export type RoleStatus = 'missing' | 'low' | 'solid' | 'strong';

export interface RoleCoverageMetric {
  key: 'offense' | 'defenseHealing' | 'mobility' | 'minionsTowers';
  label: string;
  count: number;
  targetMin: number;
  targetIdeal: number;
  percent: number;
  status: RoleStatus;
}

export interface BookDistribution {
  book: Spellbook;
  totalCount: number;
  lowerTierCount: number;
  level3Count: number;
  equippableTotal: number;
  familiarUnlocked: boolean;
  familiarProgressPercent: number;
}

export interface UnderchargedLevel3 {
  spell: Spell;
  bookName: string;
  currentLowerTier: number;
  needed: number;
}

export interface SynergyHighlight {
  id: string;
  title: string;
  detail: string;
  accentColor: string;
}

export interface AnalyzerTip {
  id: string;
  severity: 'warning' | 'tip' | 'synergy';
  title: string;
  message: string;
}

export interface BuildAnalysis {
  totalSpells: number;
  maxSlots: number;
  overallScore: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D' | '—';
  roles: {
    offense: RoleCoverageMetric;
    defenseHealing: RoleCoverageMetric;
    mobility: RoleCoverageMetric;
    minionsTowers: RoleCoverageMetric;
  };
  bookBreakdown: BookDistribution[];
  primaryBook: BookDistribution | null;
  secondaryBooks: BookDistribution[];
  underchargedLevel3s: UnderchargedLevel3[];
  synergies: SynergyHighlight[];
  tips: AnalyzerTip[];
}
