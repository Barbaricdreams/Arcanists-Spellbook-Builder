import type {
  AnalyzerTip,
  BookDistribution,
  BuildAnalysis,
  RoleCoverageMetric,
  RoleStatus,
  Spell,
  SpellsDatabase,
  SynergyHighlight,
  UnderchargedLevel3,
} from '../types/spells';
import { createLookupMaps, getLowerTierCountForBook } from './rules';

function computeRoleStatus(count: number, targetMin: number, targetIdeal: number): RoleStatus {
  if (count === 0) return 'missing';
  if (count < targetMin) return 'low';
  if (count < targetIdeal) return 'solid';
  return 'strong';
}

function buildRoleMetric(
  key: RoleCoverageMetric['key'],
  label: string,
  count: number,
  targetMin: number,
  targetIdeal: number
): RoleCoverageMetric {
  const percent = Math.min(100, Math.round((count / targetIdeal) * 100));
  return {
    key,
    label,
    count,
    targetMin,
    targetIdeal,
    percent,
    status: computeRoleStatus(count, targetMin, targetIdeal),
  };
}

function gradeFromScore(score: number, totalSpells: number): BuildAnalysis['grade'] {
  if (totalSpells === 0) return '—';
  if (score >= 88) return 'S';
  if (score >= 74) return 'A';
  if (score >= 58) return 'B';
  if (score >= 42) return 'C';
  return 'D';
}

export function analyzeBuild(loadoutIds: string[], db: SpellsDatabase): BuildAnalysis {
  const { spellById, bookById } = createLookupMaps(db);
  const equippedSpells: Spell[] = [];
  for (const id of loadoutIds) {
    const s = spellById.get(id);
    if (s && s.tier !== 'familiar') equippedSpells.push(s);
  }

  const totalSpells = equippedSpells.length;
  const maxSlots = db.maxLoadoutSlots;
  const minLower = db.level3MinLowerTierSpells;

  // Role counts
  let offenseCount = 0;
  let defenseHealingCount = 0;
  let mobilityCount = 0;
  let minionsTowersCount = 0;

  let undeadCount = 0;
  let hasLichdom = false;
  let hasAntiTower = false;
  let hasGateTeleport = false;
  let hasFlight = false;

  const equippedIds = new Set(equippedSpells.map((s) => s.id));

  for (const s of equippedSpells) {
    if (s.roles.includes('offense')) offenseCount += 1;
    if (s.roles.includes('defense') || s.roles.includes('healing')) defenseHealingCount += 1;
    if (s.roles.includes('mobility')) mobilityCount += 1;
    if (s.roles.includes('minion') || s.roles.includes('tower')) minionsTowersCount += 1;

    if (s.tags.includes('undead')) undeadCount += 1;
    if (s.tags.includes('lich_form') || s.id === 'lichdom') hasLichdom = true;
    if (s.tags.includes('anti_tower') || s.tags.includes('terrain_destruction')) {
      hasAntiTower = true;
    }
    if (s.tags.includes('gate_teleport')) hasGateTeleport = true;
    if (s.tags.includes('flight')) hasFlight = true;
  }

  const roles = {
    offense: buildRoleMetric('offense', 'Offense', offenseCount, 4, 7),
    defenseHealing: buildRoleMetric('defenseHealing', 'Defense & Healing', defenseHealingCount, 2, 4),
    mobility: buildRoleMetric('mobility', 'Mobility', mobilityCount, 1, 2),
    minionsTowers: buildRoleMetric('minionsTowers', 'Minions & Towers', minionsTowersCount, 2, 4),
  };

  // Book distribution
  const bookBreakdown: BookDistribution[] = db.books
    .map((book) => {
      const equippableTotal = book.spells.filter((s) => s.tier !== 'familiar').length;
      const inBook = equippedSpells.filter((s) => s.bookId === book.id);
      const lowerTierCount = inBook.filter((s) => s.tier === 1 || s.tier === 2).length;
      const level3Count = inBook.filter((s) => s.tier === 3).length;
      const totalCount = inBook.length;
      const familiarUnlocked = equippableTotal > 0 && totalCount >= equippableTotal;
      const familiarProgressPercent =
        equippableTotal > 0 ? Math.min(100, Math.round((totalCount / equippableTotal) * 100)) : 0;

      return {
        book,
        totalCount,
        lowerTierCount,
        level3Count,
        equippableTotal,
        familiarUnlocked,
        familiarProgressPercent,
      };
    })
    .filter((entry) => entry.totalCount > 0)
    .sort((a, b) => b.totalCount - a.totalCount);

  const primaryBook = bookBreakdown[0] ?? null;
  const secondaryBooks = bookBreakdown.slice(1);

  // Level 3 undercharged check
  const underchargedLevel3s: UnderchargedLevel3[] = [];
  for (const s of equippedSpells) {
    if (s.tier === 3) {
      const currentLower = getLowerTierCountForBook(s.bookId, loadoutIds, spellById);
      if (currentLower < minLower) {
        const bookName = bookById.get(s.bookId)?.shortName ?? s.bookId;
        underchargedLevel3s.push({
          spell: s,
          bookName,
          currentLowerTier: currentLower,
          needed: minLower - currentLower,
        });
      }
    }
  }

  // Synergies detection
  const synergies: SynergyHighlight[] = [];
  for (const bd of bookBreakdown) {
    if (bd.familiarUnlocked) {
      synergies.push({
        id: `familiar-${bd.book.id}`,
        title: `${bd.book.familiar.name} Familiar Unlocked`,
        detail: `All ${bd.equippableTotal} ${bd.book.shortName} spells equipped—you can summon and level ${bd.book.familiar.name} up to Lv 5 in-match.`,
        accentColor: bd.book.accentColor,
      });
    }
  }

  if (equippedIds.has('summon-imps') && equippedIds.has('imp-destruction')) {
    synergies.push({
      id: 'imp-bomb-combo',
      title: 'Imp Detonation Combo',
      detail: 'Summon Imps + Imp Destruction lets you charge Imps with Arcane damage and convert them into converging arrows.',
      accentColor: '#8b5cf6',
    });
  }

  if (
    equippedIds.has('arcane-energiser') &&
    equippedSpells.filter((s) => s.bookId === 'arcane' && s.roles.includes('offense')).length >= 2
  ) {
    synergies.push({
      id: 'arcane-energiser-core',
      title: 'Energised Arcane Barrage',
      detail: 'Arcane Energiser amplifies multi-hit Arcane Arrow, Arcane Bomb, and Imp Destruction volleys.',
      accentColor: '#38bdf8',
    });
  }

  if (
    equippedIds.has('summon-pegasus') &&
    (equippedIds.has('summon-paladin') || equippedIds.has('summon-dark-knight'))
  ) {
    synergies.push({
      id: 'pegasus-cavalry',
      title: 'Sky Cavalry Mount Combo',
      detail: 'Summon Pegasus can carry your heavy melee Paladin or Dark Knight straight across terrain gaps.',
      accentColor: '#eab308',
    });
  }

  if (
    equippedIds.has('aura-of-decay') &&
    undeadCount >= 3
  ) {
    synergies.push({
      id: 'undead-decay-sustain',
      title: 'Necrotic Decay Sustain',
      detail: 'Your Undead minions and/or Lich form heal inside Aura of Decay while living enemies rot.',
      accentColor: '#10b981',
    });
  }

  if (
    equippedSpells.filter((s) => s.tags.includes('anti_undead')).length >= 2
  ) {
    synergies.push({
      id: 'light-crusade',
      title: 'Radiant Anti-Undead Core',
      detail: 'Multiple Light spells deal 2× damage to Underdark undead minions and Liches.',
      accentColor: '#eab308',
    });
  }

  if (equippedIds.has('flame-shield') && equippedIds.has('napalm') && equippedIds.has('summon-flame-dragon')) {
    synergies.push({
      id: 'flame-supremacy',
      title: 'Infernal Air Supremacy',
      detail: 'Flame Dragon ignores your Napalm and Flame Wall hazards while dominating high ground.',
      accentColor: '#f97316',
    });
  }

  const seasFrostCount = equippedSpells.filter(
    (s) => s.bookId === 'seas' || s.bookId === 'frost'
  ).length;
  if (seasFrostCount >= 5) {
    synergies.push({
      id: 'tidal-freeze-control',
      title: 'Tidal & Freeze Ring-Out Control',
      detail: 'Seas water knockback and Frost ice barriers combine to push enemies off cliffs and trap them near rising water.',
      accentColor: '#0ea5e9',
    });
  }

  if (equippedIds.has('clock-tower') && (equippedIds.has('recall-device') || equippedIds.has('redo'))) {
    synergies.push({
      id: 'clockwork-rewind',
      title: 'Clockwork Temporal Engine',
      detail: 'Clock Tower (Quake-immune) paired with Recall Device / Redo protects your positioning and turns back bad trades.',
      accentColor: '#d97706',
    });
  }

  if (
    equippedSpells.filter((s) => s.bookId === 'cosmos').length >= 4 &&
    (equippedIds.has('wormhole') || equippedIds.has('black-hole') || equippedIds.has('gravity-pulse'))
  ) {
    synergies.push({
      id: 'cosmic-spatial-control',
      title: 'Cosmic Gravity & Wormhole Control',
      detail: 'Wormhole, Gravity Pulse, and Black Hole manipulate projectile arcs and pull foes out of safe cover.',
      accentColor: '#6366f1',
    });
  }

  if (
    equippedSpells.filter(
      (s) => s.bookId === 'nature' || s.bookId === 'wilds' || s.bookId === 'seasons'
    ).length >= 5
  ) {
    synergies.push({
      id: 'verdant-swarm-sustain',
      title: 'Verdant Swarm & Sustain',
      detail: 'Nature, Wilds, and Seasons minions pair with healing spores/dew to win prolonged attrition battles.',
      accentColor: '#22c55e',
    });
  }

  // Compute overall score (0-100)
  const isStarterOnly = totalSpells === 0 || (totalSpells === 1 && equippedIds.has('arcane-gate'));
  let score = 0;
  if (!isStarterOnly) {
    const slotProgress = (totalSpells / maxSlots) * 20; // up to 20 pts
    const roleScore =
      (roles.offense.percent * 0.30 +
        roles.defenseHealing.percent * 0.22 +
        roles.mobility.percent * 0.16 +
        roles.minionsTowers.percent * 0.12) *
      0.70; // up to 70 pts

    let bonus = 0;
    if (primaryBook?.familiarUnlocked) bonus += 8;
    else if (primaryBook && primaryBook.lowerTierCount >= 5) bonus += 4;
    if (synergies.length >= 2) bonus += 4;
    if (hasAntiTower) bonus += 2;

    let penalty = underchargedLevel3s.length * 10;
    if (hasLichdom) {
      const nonArcaneUnderdark = equippedSpells.filter(
        (s) => s.bookId !== 'arcane' && s.bookId !== 'underdark'
      ).length;
      if (nonArcaneUnderdark > 0) {
        penalty += Math.min(18, nonArcaneUnderdark * 4);
      }
    }

    score = Math.max(5, Math.min(100, Math.round(slotProgress + roleScore + bonus - penalty)));
  }

  // Actionable Tips (always aim for 3–5 relevant tips)
  const tips: AnalyzerTip[] = [];

  if (isStarterOnly) {
    tips.push({
      id: 'empty-start',
      severity: 'tip',
      title: 'Arcane Gate Locked in Slot 1 (15 Slots Open)',
      message: 'Every Spellbook begins with Arcane Gate in Slot 1. Pick a primary book (12 spells) to unlock its Familiar, plus 3 more utility or hybrid spells.',
    });
    tips.push({
      id: 'rule-prereq',
      severity: 'tip',
      title: 'Unlock Level 2 Pairs First',
      message: 'Every Level 2 spell requires its matching Level 1 spell in your loadout. Level 3 spells need 4+ lower-tier spells from the same book to cast reliably.',
    });
    tips.push({
      id: 'rule-presets',
      severity: 'tip',
      title: 'Explore 20 Playstyle Presets',
      message: 'Click LOAD at the top right to inspect Meta, Burst, Control, Minion, and Hybrid builds while learning Spellbook synergies.',
    });
  } else {
    // 1. Unreachable Level 3 warnings
    for (const u of underchargedLevel3s) {
      tips.push({
        id: `undercharged-${u.spell.id}`,
        severity: 'warning',
        title: `Unreachable Level 3: ${u.spell.name}`,
        message: `Add ${u.needed} more lower-tier ${u.bookName} spell${u.needed > 1 ? 's' : ''} (Lv 1/2) so you can reach 5 ${u.bookName} casts in-match to unlock ${u.spell.name}.`,
      });
    }

    // 2. Lichdom spellbook restriction warning
    if (hasLichdom) {
      const invalidAfterLich = equippedSpells.filter(
        (s) => s.bookId !== 'arcane' && s.bookId !== 'underdark'
      );
      if (invalidAfterLich.length > 0) {
        tips.push({
          id: 'lichdom-restriction',
          severity: 'warning',
          title: 'Lichdom Spell Lockout Risk',
          message: `Transforming into a Lich locks out ${invalidAfterLich.length} equipped spell${invalidAfterLich.length > 1 ? 's' : ''} outside Arcane & Underdark. Pair Lichdom primarily with Arcane and Underdark spells.`,
        });
      }
    }

    // Blood self-damage warning if low healing
    const bloodSelfHarmCount = equippedSpells.filter(
      (s) => s.bookId === 'blood' || s.tags.includes('self_damage')
    ).length;
    const healCount = equippedSpells.filter(
      (s) => s.roles.includes('healing') || s.tags.includes('heal') || s.tags.includes('lifesteal')
    ).length;
    if (bloodSelfHarmCount >= 4 && healCount < 2) {
      tips.push({
        id: 'blood-sustain-warning',
        severity: 'warning',
        title: 'High Blood HP Drain Without Sustain',
        message: 'Blood spells sacrifice your own HP heavily. Pair with Blood Bath, Drain Bolt, Sphere of Healing, or Life Dew to stay out of burst range.',
      });
    }

    // 3. High Undead vulnerability
    if (undeadCount >= 3 || hasLichdom) {
      tips.push({
        id: 'undead-light-vuln',
        severity: 'warning',
        title: 'High Undead Count: Light Vulnerability',
        message: `You have ${undeadCount} Undead-tagged spell${undeadCount === 1 ? '' : 's'}${hasLichdom ? ' (plus Lichdom)' : ''}—vulnerable to Overlight's 2× Light damage and Sphere of Healing knockback. Carry shields or Arcane Gate to dodge Sky Rays.`,
      });
    }

    // 4. Missing Mobility
    if (roles.mobility.count === 0) {
      tips.push({
        id: 'missing-mobility',
        severity: 'warning',
        title: 'Missing Mobility',
        message: 'Your loadout has no teleport or flight spells. Consider adding Arcane Gate, Summon Pegasus, or Summon Pixies to escape pits and water traps.',
      });
    } else if (totalSpells >= 10 && roles.mobility.count === 1) {
      tips.push({
        id: 'single-mobility',
        severity: 'tip',
        title: 'Only Arcane Gate Mobility',
        message: 'Once your 3 Arcane Gate charges run out, you have no backup flight or teleport. Consider Pegasus, Pixies, Glide, or Arcane Portal.',
      });
    } else if (!hasGateTeleport && !hasFlight) {
      tips.push({
        id: 'low-mobility',
        severity: 'tip',
        title: 'Consider Instant Repositioning',
        message: 'Adding Arcane Gate gives instant map-wide escape when minions or terrain blocks your movement.',
      });
    }

    // 5. Missing Defense / Healing
    if (roles.defenseHealing.count === 0) {
      tips.push({
        id: 'missing-defense',
        severity: 'warning',
        title: 'No Defense or Healing',
        message: 'Glass-cannon loadouts crumble under focus fire. Add Protection Shield, Flame Shield, Fortress, or Sphere of Healing.',
      });
    } else if (roles.defenseHealing.status === 'low') {
      tips.push({
        id: 'low-defense',
        severity: 'tip',
        title: 'Light Defensive Coverage',
        message: 'Adding one more shield, tower, or heal (such as Arcane Tower, Rock Slab, or Drain Bolt) improves late-game survival.',
      });
    }

    // 6. Offense check
    if (roles.offense.count < 3) {
      tips.push({
        id: 'low-offense',
        severity: 'warning',
        title: 'Low Offensive Pressure',
        message: 'Equip more repeatable damage spells (Fire Ball, Shining Bolt, Arcane Arrow, or Pebble Shot) so you can threaten enemies every turn.',
      });
    }

    // 7. Near-Familiar unlock tip
    const nearFamiliar = bookBreakdown.find(
      (b) => !b.familiarUnlocked && b.totalCount >= Math.max(7, b.equippableTotal - 4)
    );
    if (nearFamiliar) {
      const remaining = nearFamiliar.equippableTotal - nearFamiliar.totalCount;
      tips.push({
        id: `near-familiar-${nearFamiliar.book.id}`,
        severity: 'tip',
        title: `Close to Unlocking ${nearFamiliar.book.familiar.name}`,
        message: `Equip ${remaining} more ${nearFamiliar.book.shortName} spell${remaining > 1 ? 's' : ''} to unlock the ${nearFamiliar.book.familiar.name} Familiar (${nearFamiliar.book.familiar.healthCostPerLevel} HP/level).`,
      });
    }

    // 8. Anti-tower tip
    if (!hasAntiTower && totalSpells >= 6) {
      tips.push({
        id: 'missing-anti-tower',
        severity: 'tip',
        title: 'Limited Anti-Tower Digging',
        message: 'Enemy Fortresses or Castles of Light can stall you out—consider Pebble Shot, Quake, Rain of Fire, or Sky Ray.',
      });
    }

    // 9. Remaining slots tip
    if (totalSpells < maxSlots) {
      const open = maxSlots - totalSpells;
      tips.push({
        id: 'open-slots',
        severity: 'tip',
        title: `${open} Spell Slot${open > 1 ? 's' : ''} Remaining`,
        message: `Fill all ${maxSlots} slots—Arcane utility spells (Arcane Gate, Arcane Arrow, Arcane Glyph, Arcane Flash) splash cleanly into any book.`,
      });
    }

    // 10. Strong synergy / balanced build affirmation
    if (synergies.length > 0 && tips.length < 4) {
      tips.push({
        id: 'synergy-active',
        severity: 'synergy',
        title: synergies[0].title,
        message: synergies[0].detail,
      });
    }
  }

  // Cap between 3 and 5 tips (and ensure at least 3 when loadout is well-balanced)
  if (totalSpells > 0 && tips.length < 3) {
    if (primaryBook?.familiarUnlocked) {
      tips.push({
        id: 'familiar-ready',
        severity: 'synergy',
        title: `${primaryBook.book.familiar.name} Engine Ready`,
        message: `${primaryBook.book.shortName} serves as your full Familiar core (${primaryBook.totalCount}/${primaryBook.equippableTotal}), with ${Math.max(0, totalSpells - primaryBook.totalCount)} flex slot${totalSpells - primaryBook.totalCount === 1 ? '' : 's'} for counterplay.`,
      });
    }
    if (tips.length < 3) {
      tips.push({
        id: 'balanced-coverage',
        severity: 'synergy',
        title: 'Well-Rounded Role Distribution',
        message: 'Your loadout balances damage, survival, and repositioning cleanly without unreachable Level 3 traps.',
      });
    }
    if (tips.length < 3) {
      tips.push({
        id: 'matchup-awareness',
        severity: 'tip',
        title: 'Adapt Your Opening Turn',
        message: 'Invest early HP into your Familiar only when safe from long-range knockback or high-burst Arrows.',
      });
    }
  }

  return {
    totalSpells,
    maxSlots,
    overallScore: score,
    grade: gradeFromScore(score, isStarterOnly ? 0 : totalSpells),
    roles,
    bookBreakdown,
    primaryBook,
    secondaryBooks,
    underchargedLevel3s,
    synergies,
    tips: tips.slice(0, 5),
  };
}
