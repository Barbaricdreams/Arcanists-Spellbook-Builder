import React, { useEffect, useRef, useState } from 'react';
import { Check, Dices, FlipHorizontal, RotateCcw, Sparkles } from 'lucide-react';
import type { WizardOutfit } from '../types/match';
import {
  DEFAULT_WIZARD_OUTFIT,
  HAT_OPTIONS,
  HEAD_OPTIONS,
  LEFT_HAND_OPTIONS,
  OUTFIT_COLOR_SWATCHES,
  RIGHT_HAND_OPTIONS,
  ROBE_OPTIONS,
  drawWizardOutfit,
  randomizeOutfit,
} from '../utils/outfitRenderer';
import { soundEngine } from '../audio/soundEngine';

interface CharacterCreationScreenProps {
  outfit: WizardOutfit;
  playerName: string;
  onSaveOutfit: (outfit: WizardOutfit) => void;
  onReturn: () => void;
}

export const CharacterCreationScreen: React.FC<CharacterCreationScreenProps> = ({
  outfit,
  playerName,
  onSaveOutfit,
  onReturn,
}) => {
  const [draft, setDraft] = useState<WizardOutfit>({ ...outfit });
  const [facing, setFacing] = useState<1 | -1>(1);
  const [pose, setPose] = useState<'idle' | 'walk' | 'cast' | 'flight'>('idle');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const renderFrame = (now: number) => {
      const canvas = previewCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Atmospheric backdrop + stone pedestal
          const grad = ctx.createLinearGradient(0, 0, 0, h);
          grad.addColorStop(0, '#14172b');
          grad.addColorStop(1, '#262b4d');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);

          // Pedestal base
          ctx.fillStyle = '#333b5c';
          ctx.strokeStyle = '#090b16';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(w / 2, h * 0.78, 92, 22, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#48527a';
          ctx.beginPath();
          ctx.ellipse(w / 2, h * 0.76, 86, 18, 0, 0, Math.PI * 2);
          ctx.fill();

          drawWizardOutfit(ctx, w / 2, h * 0.54, facing, draft, {
            scale: 4.3,
            walking: pose === 'walk',
            casting: pose === 'cast',
            flying: pose === 'flight',
            timeSec: now / 1000,
          });
        }
      }
      rafId = window.requestAnimationFrame(renderFrame);
    };
    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [draft, facing, pose]);

  const handleSaveAndReturn = () => {
    soundEngine.playClick();
    onSaveOutfit(draft);
    onReturn();
  };

  return (
    <div className="lobby-shell">
      <div className="game-window" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h1 className="arcane-city-title" style={{ margin: 0, fontSize: '1.65rem' }}>
              Character Creation
            </h1>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Customize {playerName || 'Archmage'}&apos;s Battlemage Vestments (Saved locally &amp; synced to P2P peers)
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="game-btn"
              onClick={() => {
                soundEngine.playClick();
                setDraft(randomizeOutfit(Date.now()));
              }}
            >
              <Dices size={14} />
              Randomize
            </button>
            <button
              type="button"
              className="game-btn"
              onClick={() => {
                soundEngine.playClick();
                setDraft({ ...DEFAULT_WIZARD_OUTFIT });
              }}
            >
              <RotateCcw size={14} />
              Reset
            </button>
            <button
              type="button"
              className="game-btn game-btn-primary"
              onClick={handleSaveAndReturn}
            >
              <Check size={14} />
              Save &amp; Return
            </button>
          </div>
        </header>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '380px minmax(0, 1fr)',
            gap: 18,
            flex: 1,
            minHeight: 0,
          }}
        >
          {/* Left: Live Pedestal Preview */}
          <div className="grimoire-col" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="grimoire-col-header" style={{ width: '100%' }}>
              <h2 className="grimoire-col-title">
                <Sparkles size={15} />
                Live Wardrobe Pedestal
              </h2>
              <button
                type="button"
                className="game-btn game-btn-sm"
                onClick={() => setFacing((f) => (f === 1 ? -1 : 1))}
              >
                <FlipHorizontal size={13} />
                Flip
              </button>
            </div>

            <canvas
              ref={previewCanvasRef}
              width={340}
              height={360}
              style={{
                width: '100%',
                maxWidth: 340,
                borderRadius: 4,
                border: '2px solid #48527a',
              }}
            />

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
              {(['idle', 'walk', 'cast', 'flight'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`lobby-tab-btn ${pose === p ? 'is-active' : ''}`}
                  style={{ textTransform: 'capitalize', paddingInline: 12 }}
                  onClick={() => setPose(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Equipment & Colors Grid */}
          <div className="grimoire-col" style={{ overflowY: 'auto', gap: 14 }}>
            <OutfitPartGrid
              title="Hat & Headgear"
              options={HAT_OPTIONS}
              value={draft.hat}
              onSelect={(hat) => setDraft((d) => ({ ...d, hat }))}
            />
            <OutfitPartGrid
              title="Head & Face"
              options={HEAD_OPTIONS}
              value={draft.head}
              onSelect={(head) => setDraft((d) => ({ ...d, head }))}
            />
            <OutfitPartGrid
              title="Robe & Cloak"
              options={ROBE_OPTIONS}
              value={draft.robe}
              onSelect={(robe) => setDraft((d) => ({ ...d, robe }))}
            />
            <OutfitPartGrid
              title="Left Hand Focus"
              options={LEFT_HAND_OPTIONS}
              value={draft.leftHand}
              onSelect={(leftHand) => setDraft((d) => ({ ...d, leftHand }))}
            />
            <OutfitPartGrid
              title="Right Hand Weapon"
              options={RIGHT_HAND_OPTIONS}
              value={draft.rightHand}
              onSelect={(rightHand) => setDraft((d) => ({ ...d, rightHand }))}
            />

            <div>
              <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--sky-blue-title)', marginBottom: 6 }}>
                Colors
              </div>
              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
                <ColorPickerField
                  label="Primary Robe"
                  value={draft.primaryColor}
                  onChange={(primaryColor) => setDraft((d) => ({ ...d, primaryColor }))}
                />
                <ColorPickerField
                  label="Secondary Trim"
                  value={draft.secondaryColor}
                  onChange={(secondaryColor) => setDraft((d) => ({ ...d, secondaryColor }))}
                />
                <ColorPickerField
                  label="Accent / Orb"
                  value={draft.accentColor}
                  onChange={(accentColor) => setDraft((d) => ({ ...d, accentColor }))}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

function OutfitPartGrid<T extends string>({
  title,
  options,
  value,
  onSelect,
}: {
  title: string;
  options: Array<{ id: T; label: string }>;
  value: T;
  onSelect: (id: T) => void;
}) {
  return (
    <div>
      <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--sky-blue-title)', marginBottom: 6 }}>
        {title}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`game-btn game-btn-sm ${value === opt.id ? 'game-btn-primary' : ''}`}
            onClick={() => {
              soundEngine.playClick();
              onSelect(opt.id);
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const ColorPickerField: React.FC<{
  label: string;
  value: string;
  onChange: (hex: string) => void;
}> = ({ label, value, onChange }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
      {label}
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{ width: 28, height: 22, border: 'none', background: 'transparent', cursor: 'pointer' }}
      />
    </label>
    <div style={{ display: 'flex', gap: 3 }}>
      {OUTFIT_COLOR_SWATCHES.slice(0, 6).map((sw) => (
        <button
          key={sw}
          type="button"
          onClick={() => onChange(sw)}
          title={sw}
          style={{
            width: 16,
            height: 16,
            borderRadius: 3,
            background: sw,
            border: value.toLowerCase() === sw.toLowerCase() ? '2px solid #fff' : '1px solid #090b16',
            cursor: 'pointer',
          }}
        />
      ))}
    </div>
  </div>
);
