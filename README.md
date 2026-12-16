# Arcanists Spellbook Builder & Analyzer

An interactive Spell Selection & Build Analyzer web app inspired by the Steam game **Arcanists**, featuring all **17 official spellbooks**, official spell/book/familiar icons, tier prerequisite validation, and real-time build analysis.

**Live GitHub Pages Site:** https://barbaricdreams.github.io/Arcanists-Spellbook-Builder/

## Features

- **All 17 Official Spellbooks:** Arcane, Flame, Stone, Storm, Frost, Underdark, Overlight, Nature, Seas, Cogs, Seasons, Illusion, Blood, Wilds, Cosmos, Sands, and Holiday (`230` spells + `264` local wiki icons).
- **Authentic Arcanists Layout:**
  - **Left:** 12-Spell Book Selector Wheel with the active Spellbook icon perched on an open tome in the center (right-click or click the link to view Familiar Spells).
  - **Right (Top):** Your 16-Slot Player Spellbook (`2×8` grid) with `[X]` Clear All, `[i]` Book Overview, and Familiar Unlock status crest.
  - **Right (Bottom):** Dark charcoal Book & Spell Info Box with Familiar passive + Level 5 bonus and live hovered/selected spell stats.
- **Game Rules & Validation:**
  - Enforces the 16-spell limit.
  - Locks Level 2 spells until their paired Level 1 spell is equipped, and warns before removing a Level 1 prerequisite.
  - Flags Level 3 spells if fewer than 4 lower-tier spells from that book are equipped.
- **Grimoire Appraisal:** Real-time Rank Seal (`S`–`D`), Combat Readiness meters with spell sprites, Familiar & Synergies tracker, and Arena Counsel.
- **20 Curated Presets + Save, Load & Share:** Browse 20 rules-legal builds across 7 playstyles (Meta, Burst, Control, Minions, Sustain, Trickster, Hybrid), save your own builds in `localStorage`, or copy a `#build=...` shareable URL for friends.

## Local Development

```bash
npm install
npm run dev
```

To build for production:

```bash
npm run build
```

All spellbook and spell definitions live in `src/data/spellsData.json`. If you add or update icons in `spellsData.json`, run:

```bash
npm run fetch-icons
```
