import type { MatchEngine } from './matchEngine';

export interface ArenaCamera {
  x: number;
  y: number;
  zoom: number;
  manualPan: boolean;
  autoFit: boolean;
}

export function frameArena(cam: ArenaCamera, engine: MatchEngine, width: number, height: number, dt: number) {
  const focus = engine.getSelectedMinion() ?? engine.getActiveWizard();
  if (!focus || width <= 0 || height <= 0) return;
  const { terrain, projectiles } = engine;
  const shot = projectiles[0];
  const ease = 1 - Math.exp(-10 * dt);
  if (!cam.manualPan) {
    let x = focus.x;
    let y = focus.y;
    if (cam.autoFit && 'inWater' in focus && focus.inWater && engine.phase === 'aiming') {
      // Frame dry land across the map while the player chooses a return spot.
      const fit = Math.min(1.35, width / (terrain.width + 48), height / (engine.waterY + 190));
      cam.zoom += (Math.max(0.35, fit) - cam.zoom) * ease;
      x = terrain.width / 2;
      y = engine.waterY / 2 + 20;
    } else if (cam.autoFit) {
      // Hold a common frame for duels so a turn change doesn't swing the camera across the map.
      let left = x, right = x, top = y, bottom = y;
      if (!engine.settings.ntps || engine.turnNumber > 0) {
        for (const w of engine.wizards) {
          if (!w.alive) continue;
          left = Math.min(left, w.x);
          right = Math.max(right, w.x);
          top = Math.min(top, w.y);
          bottom = Math.max(bottom, w.y);
        }
      }
      const fit = Math.min(1.35, width / (right - left + 310), height / (bottom - top + 440));
      cam.zoom += (Math.max(0.76, fit) - cam.zoom) * ease;
      if (fit >= 0.76) {
        x = (left + right) / 2;
        y = (top + bottom) / 2 - height * 0.07 / cam.zoom;
      }
    }
    if (shot) {
      // Track only beyond a safe inset. A cluster or volley should not shake the view.
      const dx = width * 0.34 / cam.zoom;
      const dy = height * 0.28 / cam.zoom;
      x = Math.max(shot.x - dx, Math.min(shot.x + dx, x));
      y = Math.max(shot.y - dy, Math.min(shot.y + dy, y));
    }
    cam.x += (x - cam.x) * ease;
    cam.y += (y - cam.y) * ease;
  }
  const halfW = Math.min(terrain.width / 2, Math.max(0, width / (2 * cam.zoom) - 42));
  const halfH = Math.min(terrain.height / 2, Math.max(0, height / (2 * cam.zoom) - 80));
  cam.x = Math.max(halfW, Math.min(terrain.width - halfW, cam.x));
  cam.y = Math.max(shot ? Math.min(shot.y, halfH) : halfH, Math.min(terrain.height - halfH, cam.y));
}

export function updateCursorAim(
  aim: { targetX: number; targetY: number; angleRad: number },
  cam: ArenaCamera, sx: number, sy: number, rect: DOMRect, engine: MatchEngine
) {
  aim.targetX = (sx - rect.left - rect.width / 2) / cam.zoom + cam.x;
  aim.targetY = (sy - rect.top - rect.height / 2) / cam.zoom + cam.y;
  const unit = engine.getSelectedMinion() ?? engine.getActiveWizard();
  if (unit) {
    aim.angleRad = Math.atan2(aim.targetY - unit.y + ('radius' in unit ? 0 : 8), aim.targetX - unit.x);
  }
}
