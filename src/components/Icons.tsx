import React, { useEffect, useState } from 'react';
import {
  Atom,
  Bomb,
  Castle,
  Crosshair,
  Flame,
  Footprints,
  Ghost,
  Heart,
  Mountain,
  Orbit,
  Shield,
  Skull,
  Sparkles,
  Star,
  Sun,
  Swords,
  Trees,
  Wind,
  Zap,
} from 'lucide-react';
import type { Spell, Spellbook } from '../types/spells';
import { resolveAssetUrl } from '../utils/assets';

export const GameSceneryBackdrop: React.FC = () => (
  <div className="game-scenery-backdrop" aria-hidden="true">
    <svg
      className="game-scenery-svg"
      viewBox="0 0 1920 1080"
      preserveAspectRatio="xMidYMid slice"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#161f30" />
          <stop offset="48%" stopColor="#28364b" />
          <stop offset="100%" stopColor="#3c4c60" />
        </linearGradient>

        <radialGradient id="moonHorizon" cx="46%" cy="28%" r="48%">
          <stop offset="0%" stopColor="#7a93b0" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#28364b" stopOpacity="0" />
        </radialGradient>

        {/* Faceted Olive-Brown Cobblestone Cliff Pattern */}
        <pattern id="cobblePattern" width="120" height="120" patternUnits="userSpaceOnUse">
          <rect width="120" height="120" fill="#4f4324" />
          <polygon points="4,8 46,4 58,34 36,56 6,42" fill="#6d5c32" stroke="#241d0f" strokeWidth="3" />
          <polygon points="48,4 102,6 114,36 86,54 58,34" fill="#62522c" stroke="#241d0f" strokeWidth="3" />
          <polygon points="8,44 38,58 54,94 18,112 4,84" fill="#5b4c28" stroke="#241d0f" strokeWidth="3" />
          <polygon points="40,56 86,54 112,86 82,114 54,94" fill="#746236" stroke="#241d0f" strokeWidth="3" />
          <polygon points="86,54 118,38 118,86 112,86" fill="#594a27" stroke="#241d0f" strokeWidth="3" />
          <polygon points="18,112 54,94 82,114 50,118" fill="#68582f" stroke="#241d0f" strokeWidth="3" />
          {/* Subtle top-edge sunlit highlights on stones */}
          <polyline points="10,12 44,8 53,30" fill="none" stroke="#8a7644" strokeWidth="1.5" opacity="0.7" />
          <polyline points="44,60 84,58 106,82" fill="none" stroke="#927d49" strokeWidth="1.5" opacity="0.65" />
        </pattern>

        <linearGradient id="cliffShadeLeft" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#1b1509" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="cliffShadeRight" x1="1" y1="0" x2="0" y2="0">
          <stop offset="0%" stopColor="#1b1509" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#000" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Twilight Sky & Mist */}
      <rect width="1920" height="1080" fill="url(#skyGrad)" />
      <rect width="1920" height="1080" fill="url(#moonHorizon)" />

      {/* Distant Rolling Mist & Silhouetted Pine Trees */}
      <path
        d="M0 780 Q380 710 760 760 Q1180 810 1560 735 Q1760 700 1920 740 L1920 1080 L0 1080 Z"
        fill="#273242"
        opacity="0.55"
      />

      {/* Silhouetted Gothic Wizard Castle Behind Title */}
      <g fill="#3a4557" opacity="0.72">
        <rect x="470" y="138" width="28" height="180" />
        <polygon points="465,138 484,88 503,138" />
        <rect x="510" y="96" width="46" height="220" />
        <polygon points="502,96 533,34 564,96" />
        <rect x="572" y="148" width="64" height="170" />
        <rect x="646" y="114" width="38" height="200" />
        <polygon points="640,114 665,64 690,114" />
        <rect x="698" y="152" width="52" height="165" />
        <polygon points="693,152 724,108 755,152" />
      </g>

      {/* Left Cobblestone Cliff Mass */}
      <g>
        <path
          d="M-30 1100 L-30 475 Q42 455 88 395 Q148 312 204 330 Q262 350 308 515 Q365 715 445 960 L485 1100 Z"
          fill="url(#cobblePattern)"
          stroke="#18150c"
          strokeWidth="5"
        />
        <path
          d="M-30 1100 L-30 475 Q42 455 88 395 Q148 312 204 330 Q262 350 308 515 Q365 715 445 960 L485 1100 Z"
          fill="url(#cliffShadeLeft)"
        />
        {/* Scalloped Mossy Grass Crown */}
        <path
          d="M-20 482 Q38 448 92 390 Q148 308 206 328 Q248 345 278 448 Q232 424 186 442 Q142 414 96 466 Q45 454 -20 492 Z"
          fill="#4f882f"
          stroke="#18270d"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M28 456 Q72 430 116 402 Q158 340 198 352 Q230 364 252 426 Q208 408 166 420 Q122 400 78 442 Z"
          fill="#63a43b"
          opacity="0.82"
        />
        <circle cx="122" cy="404" r="15" fill="#6fb343" stroke="#18270d" strokeWidth="3" />
        <circle cx="194" cy="372" r="18" fill="#6fb343" stroke="#18270d" strokeWidth="3" />
      </g>

      {/* Right Cobblestone Cliff Mass */}
      <g>
        <path
          d="M1950 1100 L1950 435 Q1862 405 1808 352 Q1742 280 1678 320 Q1614 365 1568 535 Q1512 720 1442 965 L1404 1100 Z"
          fill="url(#cobblePattern)"
          stroke="#18150c"
          strokeWidth="5"
        />
        <path
          d="M1950 1100 L1950 435 Q1862 405 1808 352 Q1742 280 1678 320 Q1614 365 1568 535 Q1512 720 1442 965 L1404 1100 Z"
          fill="url(#cliffShadeRight)"
        />
        {/* Scalloped Mossy Grass Crown */}
        <path
          d="M1940 438 Q1868 408 1810 348 Q1742 276 1676 318 Q1636 346 1602 444 Q1662 418 1712 436 Q1768 404 1824 456 Q1880 442 1940 462 Z"
          fill="#4f882f"
          stroke="#18270d"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M1894 418 Q1836 394 1794 358 Q1742 302 1690 336 Q1658 358 1632 418 Q1686 398 1732 414 Q1782 388 1838 430 Z"
          fill="#63a43b"
          opacity="0.82"
        />
        <circle cx="1760" cy="368" r="18" fill="#6fb343" stroke="#18270d" strokeWidth="3" />
        <circle cx="1692" cy="406" r="14" fill="#6fb343" stroke="#18270d" strokeWidth="3" />
      </g>
    </svg>
  </div>
);

export const TitleCloudsSvg: React.FC = () => (
  <svg
    className="title-clouds-svg"
    viewBox="0 0 540 94"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* Back soft grey-blue cloud puffs */}
    <path
      d="M28 74 Q64 56 96 42 Q134 16 176 28 Q218 4 270 16 Q324 4 366 28 Q410 18 446 44 Q482 54 514 74 L466 80 L76 80 Z"
      fill="#cfdbed"
      stroke="#96a8c4"
      strokeWidth="2"
    />
    {/* Crisp foreground white cartoon clouds */}
    <path
      d="M54 78 Q88 60 124 54 Q158 28 202 42 Q242 18 284 36 Q330 18 370 42 Q410 34 440 58 Q472 64 494 78 L430 82 L110 82 Z"
      fill="#f5f8fd"
      stroke="#b7c6db"
      strokeWidth="1.8"
    />
    <path
      d="M84 80 Q152 68 232 74 Q314 66 396 74 Q438 72 472 80 Z"
      fill="#dce6f3"
      opacity="0.85"
    />
  </svg>
);

export const WizardCrestIcon: React.FC<{ size?: number; accentColor?: string }> = ({
  size = 96,
  accentColor = '#ff8c2b',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 96 96"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="wizGlow" cx="50%" cy="48%" r="50%">
        <stop offset="0%" stopColor={accentColor} stopOpacity="0.45" />
        <stop offset="100%" stopColor={accentColor} stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="48" cy="48" r="45" fill="url(#wizGlow)" />

    {/* Open Crimson & Gold Spellbook Pedestal */}
    <path
      d="M15 64 L46 73 L79 62 L79 76 L46 87 L15 77 Z"
      fill="#881313"
      stroke="#0f172a"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path
      d="M18 61 Q33 56 46 66 Q60 55 76 59 L76 70 Q60 66 46 76 Q33 66 18 71 Z"
      fill="#fef3c7"
      stroke="#0f172a"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path d="M46 66 V76" stroke="#92400e" strokeWidth="2" />
    <path d="M15 74 L24 77 M79 73 L70 76" stroke="#facc15" strokeWidth="2.5" strokeLinecap="round" />

    {/* Wizard Robe */}
    <path
      d="M31 63 C31 48 38 42 48 42 C58 42 65 48 65 63 Z"
      fill="#1d4ed8"
      stroke="#0f172a"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <path d="M40 44 L48 63 L56 44" fill="#e2e8f0" stroke="#0f172a" strokeWidth="1.6" />
    {/* Staff */}
    <path d="M68 34 L72 67" stroke="#78350f" strokeWidth="3.5" strokeLinecap="round" />
    <circle cx="67.5" cy="31" r="4.5" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.8" />

    {/* Head & Beard */}
    <circle cx="48" cy="35" r="9.5" fill="#fde68a" stroke="#0f172a" strokeWidth="2.3" />
    <path
      d="M40 38 Q48 53 56 38 Q53 45 48 46 Q43 45 40 38 Z"
      fill="#f8fafc"
      stroke="#0f172a"
      strokeWidth="1.8"
    />
    <circle cx="44.5" cy="34" r="1.4" fill="#0f172a" />
    <circle cx="51.5" cy="34" r="1.4" fill="#0f172a" />

    {/* Pointed Wizard Hat */}
    <path
      d="M30 29 H66 L52 7 L43 18 L30 29 Z"
      fill="#312e81"
      stroke="#0f172a"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <path d="M25 29.5 H71" stroke="#facc15" strokeWidth="3.6" strokeLinecap="round" />
    <path d="M25 29.5 H71" stroke="#0f172a" strokeWidth="1.2" strokeLinecap="round" />
    <polygon
      points="48,14 49.8,18 54,18.4 50.8,21 51.8,25 48,22.8 44.2,25 45.2,21 42,18.4 46.2,18"
      fill="#facc15"
    />
  </svg>
);

export const WandsBundleIcon: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* Three crossed glowing Arcanist Wands */}
    <path d="M12 40 L31 11" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" />
    <path d="M12 40 L31 11" stroke="#8b5cf6" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M24 42 L24 9" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" />
    <path d="M24 42 L24 9" stroke="#a855f7" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M36 40 L17 11" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" />
    <path d="M36 40 L17 11" stroke="#7c3aed" strokeWidth="3.2" strokeLinecap="round" />
    {/* Glowing orb tips */}
    <circle cx="31" cy="10" r="3.4" fill="#e879f9" stroke="#0f172a" strokeWidth="1.6" />
    <circle cx="24" cy="8" r="3.8" fill="#ffd447" stroke="#0f172a" strokeWidth="1.6" />
    <circle cx="17" cy="10" r="3.4" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.6" />
    {/* Gold binding sash */}
    <rect x="17" y="25" width="14" height="5" rx="2" fill="#facc15" stroke="#0f172a" strokeWidth="1.8" />
  </svg>
);

export const CounselRuneIcon: React.FC<{
  severity: 'warning' | 'synergy' | 'tip';
  size?: number;
}> = ({ severity, size = 20 }) => {
  if (severity === 'warning') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <polygon
          points="12,2 22,20 2,20"
          fill="#f59e0b"
          stroke="#0b0d18"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect x="10.9" y="8" width="2.2" height="6" rx="1" fill="#0b0d18" />
        <circle cx="12" cy="16.8" r="1.3" fill="#0b0d18" />
      </svg>
    );
  }
  if (severity === 'synergy') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <polygon
          points="12,2 14.9,8.4 21.8,9.2 16.6,14 18,21 12,17.5 6,21 7.4,14 2.2,9.2 9.1,8.4"
          fill="#4ade80"
          stroke="#0b0d18"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <polygon
        points="12,2 20,12 12,22 4,12"
        fill="#5eb8ff"
        stroke="#0b0d18"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.6" fill="#e0f2fe" />
    </svg>
  );
};

export const PrestigeRankSeal: React.FC<{
  grade: string;
  score: number;
  totalSpells: number;
  size?: number;
}> = ({ grade, score, totalSpells, size = 94 }) => {
  const palette =
    grade === 'S'
      ? { outer: '#ffd447', mid: '#f97316', inner: '#3b1c0a', text: '#fff3b0' }
      : grade === 'A'
        ? { outer: '#eab308', mid: '#38bdf8', inner: '#152542', text: '#fef08a' }
        : grade === 'B'
          ? { outer: '#7dd3fc', mid: '#3b82f6', inner: '#13203b', text: '#e0f2fe' }
          : grade === 'C'
            ? { outer: '#d97706', mid: '#92400e', inner: '#27170b', text: '#fde68a' }
            : { outer: '#64748b', mid: '#334155', inner: '#151926', text: '#cbd5e1' };

  return (
    <div className="prestige-seal-wrap" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Crossed Wands Behind Crest */}
        <line x1="16" y1="84" x2="84" y2="16" stroke="#0b0d18" strokeWidth="7" strokeLinecap="round" />
        <line x1="16" y1="84" x2="84" y2="16" stroke={palette.mid} strokeWidth="3.5" strokeLinecap="round" />
        <line x1="84" y1="84" x2="16" y2="16" stroke="#0b0d18" strokeWidth="7" strokeLinecap="round" />
        <line x1="84" y1="84" x2="16" y2="16" stroke={palette.mid} strokeWidth="3.5" strokeLinecap="round" />

        {/* Octagonal Scalloped Crest */}
        <polygon
          points="50,6 68,13 87,32 94,50 87,68 68,87 50,94 32,87 13,68 6,50 13,32 32,13"
          fill={palette.outer}
          stroke="#090b16"
          strokeWidth="4"
        />
        <circle cx="50" cy="50" r="35" fill={palette.inner} stroke="#090b16" strokeWidth="3" />
        <circle cx="50" cy="50" r="31" stroke={palette.outer} strokeWidth="1.5" strokeOpacity="0.65" />
      </svg>
      <div className="prestige-seal-text">
        <span className="prestige-seal-grade" style={{ color: palette.text }}>
          {grade}
        </span>
        <span className="prestige-seal-score">
          {totalSpells === 0 ? 'EMPTY' : `${score} / 100`}
        </span>
      </div>
    </div>
  );
};

export const OpenBookPedestal: React.FC<{
  children: React.ReactNode;
  accentColor?: string;
}> = ({ children, accentColor = '#ff8c2b' }) => (
  <div className="open-book-pedestal">
    <svg
      className="open-book-pedestal-svg"
      viewBox="0 0 120 74"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="pedestalGlow" cx="50%" cy="35%" r="55%">
          <stop offset="0%" stopColor={accentColor} stopOpacity="0.38" />
          <stop offset="100%" stopColor={accentColor} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="36" rx="54" ry="30" fill="url(#pedestalGlow)" />
      {/* Crimson & Gold Open Tome */}
      <path
        d="M12 42 L58 56 L108 40 L108 56 L58 70 L12 56 Z"
        fill="#881313"
        stroke="#0f172a"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d="M16 38 Q37 31 58 45 Q80 30 104 36 L104 49 Q80 43 58 58 Q37 44 16 50 Z"
        fill="#fef3c7"
        stroke="#0f172a"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <path d="M58 45 V58" stroke="#92400e" strokeWidth="2.2" />
      <path d="M12 53 L23 57 M108 52 L97 56" stroke="#facc15" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
    <div className="open-book-center-emblem">{children}</div>
  </div>
);

export const LockedFamiliarEmblem: React.FC<{ size?: number }> = ({ size = 44 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M8 31 L23 36 L40 29 L40 37 L23 44 L8 38 Z"
      fill="#7c2d12"
      stroke="#0f172a"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M10 28 Q17 25 23 30 Q30 24 38 27 L38 33 Q30 30 23 36 Q17 31 10 34 Z"
      fill="#fef3c7"
      stroke="#0f172a"
      strokeWidth="1.7"
    />
    <circle cx="24" cy="19" r="11" stroke="#dc2626" strokeWidth="3.2" fill="rgba(15,23,42,0.45)" />
    <line x1="16.5" y1="26.5" x2="31.5" y2="11.5" stroke="#dc2626" strokeWidth="3.2" strokeLinecap="round" />
  </svg>
);

export const BookMedallion: React.FC<{ book: Spellbook; size?: number }> = ({
  book,
  size = 34,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [book.icon]);

  if (book.icon && !imgFailed) {
    return (
      <img
        src={resolveAssetUrl(book.icon)}
        alt={book.name}
        width={size}
        height={size}
        onError={() => setImgFailed(true)}
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          display: 'block',
          filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.75))',
        }}
      />
    );
  }

  const iconProps = { size: Math.round(size * 0.62), color: '#fff', strokeWidth: 2.1 };
  const renderGlyph = () => {
    switch (book.id) {
      case 'arcane':
        return <Orbit {...iconProps} />;
      case 'flame':
        return <Flame {...iconProps} />;
      case 'overlight':
        return <Sun {...iconProps} />;
      case 'underdark':
        return <Skull {...iconProps} />;
      case 'stone':
        return <Mountain {...iconProps} />;
      default:
        return <Sparkles {...iconProps} />;
    }
  };

  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 6,
        display: 'inline-grid',
        placeItems: 'center',
        flexShrink: 0,
        background: `linear-gradient(145deg, ${book.accentColor}, ${book.secondaryColor})`,
        border: '1px solid rgba(255,255,255,0.35)',
      }}
    >
      {renderGlyph()}
    </span>
  );
};

export const FamiliarSprite: React.FC<{ book: Spellbook; size?: number }> = ({
  book,
  size = 46,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [book.familiar.icon]);

  if (book.familiar.icon && !imgFailed) {
    return (
      <img
        src={resolveAssetUrl(book.familiar.icon)}
        alt={book.familiar.name}
        width={size}
        height={size}
        onError={() => setImgFailed(true)}
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          display: 'block',
          filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.75))',
        }}
      />
    );
  }

  return <Sparkles size={Math.round(size * 0.65)} color="#ffd447" />;
};

export const SpellSigilIcon: React.FC<{
  spell: Spell;
  accentColor?: string;
  size?: number;
}> = ({ spell, accentColor = '#8b5cf6', size = 38 }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [spell.icon]);

  if (spell.icon && !imgFailed) {
    return (
      <img
        src={resolveAssetUrl(spell.icon)}
        alt={spell.name}
        width={size}
        height={size}
        onError={() => setImgFailed(true)}
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          display: 'block',
          filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.75))',
        }}
      />
    );
  }

  const iconSize = Math.round(size * 0.65);
  const props = { size: iconSize, color: '#f8fafc', strokeWidth: 2 };

  const renderIcon = () => {
    switch (spell.iconKey) {
      case 'arrow':
        return <Crosshair {...props} />;
      case 'bomb':
        return <Bomb {...props} />;
      case 'tower':
        return <Castle {...props} />;
      case 'energiser':
        return <Zap {...props} />;
      case 'gate':
      case 'portal':
        return <Orbit {...props} />;
      case 'minion':
      case 'pegasus':
        return <Ghost {...props} />;
      case 'knight':
        return <Swords {...props} />;
      case 'dragon':
      case 'wings':
      case 'gargoyle':
      case 'pixie':
        return <Wind {...props} />;
      case 'shield':
      case 'wall':
        return <Shield {...props} />;
      case 'heal':
        return <Heart {...props} />;
      case 'tree':
        return <Trees {...props} />;
      case 'star':
      case 'ray':
        return <Star {...props} />;
      case 'volcano':
      case 'meteor':
        return <Flame {...props} />;
      case 'quake':
      case 'slab':
      case 'boulder':
        return <Mountain {...props} />;
      case 'skull':
      case 'pit':
      case 'swarm':
      case 'aura':
        return <Skull {...props} />;
      case 'rain':
      case 'bolt':
        return <Zap {...props} />;
      case 'glyph':
      case 'sigil':
      case 'flash':
      case 'burst':
        return <Sparkles {...props} />;
      default:
        return spell.roles.includes('mobility') ? <Footprints {...props} /> : <Atom {...props} />;
    }
  };

  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 6,
        display: 'inline-grid',
        placeItems: 'center',
        flexShrink: 0,
        background: `radial-gradient(circle at 30% 25%, ${accentColor}cc, #13192b 92%)`,
        border: `1px solid ${accentColor}99`,
      }}
    >
      {renderIcon()}
    </span>
  );
};
