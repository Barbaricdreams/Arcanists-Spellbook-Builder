import React from 'react';
import type { BuildAnalysis, RoleCoverageMetric } from '../types/spells';
import { resolveAssetUrl } from '../utils/assets';
import {
  BookMedallion,
  CounselRuneIcon,
  FamiliarSprite,
  PrestigeRankSeal,
  WandsBundleIcon,
} from './Icons';

interface BuildAnalyzerProps {
  analysis: BuildAnalysis;
}

const ROLE_META: Record<
  RoleCoverageMetric['key'],
  { icon: string; barGradient: string }
> = {
  offense: {
    icon: '/icons/spells/flame/fire-ball.png',
    barGradient: 'linear-gradient(180deg, #ff7833 0%, #c92a14 100%)',
  },
  defenseHealing: {
    icon: '/icons/spells/overlight/protection-shield.png',
    barGradient: 'linear-gradient(180deg, #4ade80 0%, #15803d 100%)',
  },
  mobility: {
    icon: '/icons/spells/arcane/arcane-gate.png',
    barGradient: 'linear-gradient(180deg, #60c5ff 0%, #1d5fb8 100%)',
  },
  minionsTowers: {
    icon: '/icons/spells/stone/fortress.png',
    barGradient: 'linear-gradient(180deg, #ffd447 0%, #b4690e 100%)',
  },
};

function getRankTitle(grade: BuildAnalysis['grade']): string {
  switch (grade) {
    case 'S':
      return 'Archmage Tier';
    case 'A':
      return 'Master Arcanist';
    case 'B':
      return 'Battle Mage';
    case 'C':
      return 'Apprentice';
    case 'D':
      return 'Novice';
    default:
      return 'Unranked';
  }
}

function formatRoleStatus(status: RoleCoverageMetric['status']): string {
  switch (status) {
    case 'strong':
      return 'Strong';
    case 'solid':
      return 'Solid';
    case 'low':
      return 'Low';
    default:
      return 'Missing';
  }
}

export const BuildAnalyzer: React.FC<BuildAnalyzerProps> = ({ analysis }) => {
  const roleList: RoleCoverageMetric[] = [
    analysis.roles.offense,
    analysis.roles.defenseHealing,
    analysis.roles.mobility,
    analysis.roles.minionsTowers,
  ];

  return (
    <section className="analyzer-window" aria-label="Grimoire Appraisal">
      {/* Top Game-Styled Appraisal Strip */}
      <div className="analyzer-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <WandsBundleIcon size={26} />
          <h2 className="analyzer-heading">Grimoire Appraisal</h2>
          <span className="appraisal-subtitle">
            Build Effectiveness &amp; Arena Readiness
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {analysis.bookBreakdown.map((entry) => (
            <span
              key={entry.book.id}
              className={`appraisal-book-chip ${entry.familiarUnlocked ? 'is-unlocked' : ''}`}
              title={`${entry.book.name}: ${entry.totalCount}/${entry.equippableTotal} spells`}
            >
              <BookMedallion book={entry.book} size={18} />
              <span>
                {entry.book.shortName} {entry.totalCount}/{entry.equippableTotal}
                {entry.familiarUnlocked ? ' ★' : ''}
              </span>
            </span>
          ))}
          <span className="appraisal-slot-count">
            {analysis.totalSpells} / {analysis.maxSlots} Spells
          </span>
        </div>
      </div>

      {/* 4 Authentic Dark-Charcoal Game Compartments */}
      <div className="analyzer-grid">
        {/* 1. Build Rank Seal */}
        <div className="appraisal-panel score-card">
          <PrestigeRankSeal
            grade={analysis.grade}
            score={analysis.overallScore}
            totalSpells={analysis.totalSpells}
            size={92}
          />
          <div className="appraisal-rank-title">{getRankTitle(analysis.grade)}</div>
          <div className="appraisal-rank-sub">
            {analysis.primaryBook ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <BookMedallion book={analysis.primaryBook.book} size={18} />
                {analysis.primaryBook.book.shortName} Core
              </span>
            ) : (
              'Select spells from the wheel'
            )}
          </div>
        </div>

        {/* 2. Combat Readiness (Real Spell Sprites + Glossy Game Meters) */}
        <div className="appraisal-panel">
          <h3 className="appraisal-title">Combat Readiness</h3>
          <div className="readiness-list">
            {roleList.map((role) => {
              const meta = ROLE_META[role.key];
              return (
                <div key={role.key} className="readiness-row">
                  <div className="readiness-label-row">
                    <span className="readiness-name">
                      <img
                        src={resolveAssetUrl(meta.icon)}
                        alt={role.label}
                        width={22}
                        height={22}
                        className="readiness-sprite"
                      />
                      <span>{role.label}</span>
                    </span>
                    <span className={`readiness-readout status-${role.status}`}>
                      {role.count} · {formatRoleStatus(role.status)}
                    </span>
                  </div>
                  <div className="game-meter-track">
                    <div
                      className="game-meter-fill"
                      style={{
                        width: `${role.percent}%`,
                        background: meta.barGradient,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. Familiar & Synergies */}
        <div className="appraisal-panel">
          <h3 className="appraisal-title">Familiar &amp; Synergies</h3>

          {analysis.primaryBook ? (
            <div className="familiar-focus-box">
              <div className="familiar-focus-sprite">
                <FamiliarSprite book={analysis.primaryBook.book} size={36} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="familiar-focus-name">
                  {analysis.primaryBook.book.familiar.name}{' '}
                  <span
                    style={{
                      fontSize: '0.68rem',
                      color: analysis.primaryBook.familiarUnlocked
                        ? '#ffd447'
                        : '#939eb8',
                    }}
                  >
                    {analysis.primaryBook.familiarUnlocked
                      ? '★ Unlocked'
                      : `(${analysis.primaryBook.totalCount}/${analysis.primaryBook.equippableTotal})`}
                  </span>
                </div>
                <div className="game-meter-track" style={{ marginTop: 4, height: 8 }}>
                  <div
                    className="game-meter-fill"
                    style={{
                      width: `${analysis.primaryBook.familiarProgressPercent}%`,
                      background: analysis.primaryBook.familiarUnlocked
                        ? 'linear-gradient(180deg, #ffe066 0%, #d97706 100%)'
                        : 'linear-gradient(180deg, #60c5ff 0%, #2563eb 100%)',
                    }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="recessed-slate-note">
              Equip all 12 spells of a Spellbook to unlock its Familiar bonus.
            </div>
          )}

          <div className="synergy-list">
            {analysis.underchargedLevel3s.map((u) => (
              <div key={u.spell.id} className="recessed-entry is-warn">
                <div className="recessed-entry-title">
                  ⚠ {u.spell.name} Undercharged ({u.currentLowerTier}/4)
                </div>
                <div className="recessed-entry-desc">
                  Needs {u.needed} more {u.bookName} Lv 1/2 spell{u.needed > 1 ? 's' : ''} to
                  unlock reliably in-match.
                </div>
              </div>
            ))}

            {analysis.synergies.length > 0 ? (
              analysis.synergies.slice(0, 2).map((syn) => (
                <div key={syn.id} className="recessed-entry">
                  <div className="recessed-entry-title">{syn.title}</div>
                  <div className="recessed-entry-desc">{syn.detail}</div>
                </div>
              ))
            ) : (
              <div className="recessed-entry">
                <div className="recessed-entry-title">Awaiting Spell Combos</div>
                <div className="recessed-entry-desc">
                  Pair Imp Detonation, Pegasus + Paladin, or a full 12-spell book for synergy bonuses.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 4. Arena Counsel (Actionable Feedback) */}
        <div className="appraisal-panel">
          <h3 className="appraisal-title">Arena Counsel</h3>
          <div className="counsel-list">
            {analysis.tips.map((tip) => (
              <div key={tip.id} className={`counsel-row severity-${tip.severity}`}>
                <span className="counsel-icon-slot">
                  <CounselRuneIcon severity={tip.severity} size={17} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="counsel-title">{tip.title}</div>
                  <div className="counsel-msg">{tip.message}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
