import React from 'react';
import {
  Activity,
  AlertTriangle,
  Crown,
  Lightbulb,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { BuildAnalysis, RoleCoverageMetric } from '../types/spells';
import { BookMedallion } from './Icons';

interface BuildAnalyzerProps {
  analysis: BuildAnalysis;
}

const ROLE_COLORS: Record<RoleCoverageMetric['key'], string> = {
  offense: 'linear-gradient(90deg, #dc2626, #ff8c2b)',
  defenseHealing: 'linear-gradient(90deg, #16a34a, #4ade80)',
  mobility: 'linear-gradient(90deg, #0284c7, #5eb8ff)',
  minionsTowers: 'linear-gradient(90deg, #ca8a04, #ffd447)',
};

export const BuildAnalyzer: React.FC<BuildAnalyzerProps> = ({ analysis }) => {
  const roleList: RoleCoverageMetric[] = [
    analysis.roles.offense,
    analysis.roles.defenseHealing,
    analysis.roles.mobility,
    analysis.roles.minionsTowers,
  ];

  return (
    <section className="analyzer-window" aria-label="Build Effectiveness Analyzer">
      <div className="analyzer-header">
        <h2 className="analyzer-heading">
          <Activity size={17} />
          Build Effectiveness Analyzer
        </h2>
        <span className="game-badge gold">
          {analysis.totalSpells}/{analysis.maxSlots} Spells Evaluated
        </span>
      </div>

      <div className="analyzer-grid">
        {/* Overall Grade */}
        <div className="analyzer-card score-card">
          <div className="grade-ring">
            <span className="grade-letter">{analysis.grade}</span>
            <span className="grade-score">
              {analysis.totalSpells === 0 ? 'Empty' : `${analysis.overallScore} / 100`}
            </span>
          </div>
          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {analysis.primaryBook
              ? `${analysis.primaryBook.book.shortName} Core`
              : 'No Build Active'}
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
            {analysis.primaryBook?.familiarUnlocked
              ? `★ ${analysis.primaryBook.book.familiar.name} Familiar Unlocked`
              : analysis.primaryBook
                ? `${analysis.primaryBook.totalCount}/${analysis.primaryBook.equippableTotal} toward ${analysis.primaryBook.book.familiar.name}`
                : 'Add spells to evaluate role coverage & synergies.'}
          </div>
        </div>

        {/* Role Coverage */}
        <div className="analyzer-card">
          <h3 className="analyzer-sub-title">
            <ShieldCheck size={14} />
            Role Coverage
          </h3>
          {roleList.map((role) => (
            <div key={role.key} className="role-row">
              <div className="role-label-row">
                <span>
                  {role.label}{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>({role.count})</strong>
                </span>
                <span className={`role-status-tag status-${role.status}`}>{role.status}</span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${role.percent}%`,
                    background: ROLE_COLORS[role.key],
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Synergy & Familiar Focus */}
        <div className="analyzer-card">
          <h3 className="analyzer-sub-title">
            <Crown size={14} />
            Synergy &amp; Familiar Focus
          </h3>

          {analysis.bookBreakdown.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {analysis.bookBreakdown.map((entry) => (
                <span
                  key={entry.book.id}
                  className={`game-badge ${entry.familiarUnlocked ? 'gold' : ''}`}
                >
                  <BookMedallion book={entry.book} size={15} />
                  {entry.book.shortName}: {entry.totalCount}/{entry.equippableTotal}
                  {entry.familiarUnlocked ? ' ★' : ''}
                </span>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              Book distribution and Familiar unlock progress will appear here.
            </p>
          )}

          <div className="synergy-list">
            {analysis.underchargedLevel3s.map((u) => (
              <div
                key={u.spell.id}
                className="synergy-item"
                style={{ borderLeftColor: 'var(--warning)' }}
              >
                <strong style={{ color: '#fcd34d' }}>
                  ⚠ {u.spell.name} Undercharged ({u.currentLowerTier}/4)
                </strong>
                <span>
                  Needs {u.needed} more {u.bookName} Lv 1/2 spell{u.needed > 1 ? 's' : ''} to
                  unlock reliably in-match.
                </span>
              </div>
            ))}

            {analysis.synergies.length > 0 ? (
              analysis.synergies.slice(0, 3).map((syn) => (
                <div
                  key={syn.id}
                  className="synergy-item"
                  style={{ borderLeftColor: syn.accentColor }}
                >
                  <strong>{syn.title}</strong>
                  <span>{syn.detail}</span>
                </div>
              ))
            ) : (
              <div className="synergy-item" style={{ borderLeftColor: '#64748b' }}>
                <strong>No Major Synergies Yet</strong>
                <span>
                  Combine paired spells (e.g. Summon Imps + Imp Destruction, Pegasus + Paladin,
                  or a full 12-spell book) to unlock Familiar &amp; combo bonuses.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Actionable Feedback */}
        <div className="analyzer-card">
          <h3 className="analyzer-sub-title">
            <Lightbulb size={14} />
            Actionable Feedback
          </h3>

          <div className="tips-list">
            {analysis.tips.map((tip) => (
              <div key={tip.id} className={`tip-card severity-${tip.severity}`}>
                <div className="tip-title">
                  {tip.severity === 'warning' ? (
                    <AlertTriangle size={13} color="#f59e0b" />
                  ) : tip.severity === 'synergy' ? (
                    <Sparkles size={13} color="#22c55e" />
                  ) : (
                    <Lightbulb size={13} color="#5eb8ff" />
                  )}
                  <span>{tip.title}</span>
                </div>
                <div className="tip-msg">{tip.message}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
