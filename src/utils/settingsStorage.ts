export interface KeybindConfig {
  walkLeft: string;
  walkRight: string;
  highJump: string;
  longJump: string;
  cycleUnit: string;
  panLeft: string;
  panRight: string;
}

export interface UserSettings {
  muted: boolean;
  sfxVolume: number;
  musicVolume: number;
  screenShake: boolean;
  showTrajectory: boolean;
  keybinds: KeybindConfig;
}

const USER_SETTINGS_KEY = 'arcanists_user_settings_v1';

export const DEFAULT_KEYBINDS: KeybindConfig = {
  walkLeft: 'KeyZ',
  walkRight: 'KeyX',
  highJump: 'Backspace',
  longJump: 'Enter',
  cycleUnit: 'KeyC',
  panLeft: 'KeyQ',
  panRight: 'KeyE',
};

export const DEFAULT_USER_SETTINGS: UserSettings = {
  muted: false,
  sfxVolume: 0.75,
  musicVolume: 0.4,
  screenShake: true,
  showTrajectory: true,
  keybinds: { ...DEFAULT_KEYBINDS },
};

export function loadUserSettings(): UserSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {
        ...DEFAULT_USER_SETTINGS,
        keybinds: { ...DEFAULT_KEYBINDS },
      };
    }
    const raw = window.localStorage.getItem(USER_SETTINGS_KEY);
    if (!raw) {
      return {
        ...DEFAULT_USER_SETTINGS,
        keybinds: { ...DEFAULT_KEYBINDS },
      };
    }
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      ...DEFAULT_USER_SETTINGS,
      ...parsed,
      keybinds: {
        ...DEFAULT_KEYBINDS,
        ...(parsed.keybinds ?? {}),
      },
    };
  } catch {
    return {
      ...DEFAULT_USER_SETTINGS,
      keybinds: { ...DEFAULT_KEYBINDS },
    };
  }
}

export function saveUserSettings(settings: UserSettings): UserSettings {
  const clean: UserSettings = {
    ...DEFAULT_USER_SETTINGS,
    ...settings,
    sfxVolume: Math.max(0, Math.min(1, settings.sfxVolume)),
    musicVolume: Math.max(0, Math.min(1, settings.musicVolume)),
    keybinds: {
      ...DEFAULT_KEYBINDS,
      ...settings.keybinds,
    },
  };
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(USER_SETTINGS_KEY, JSON.stringify(clean));
    }
  } catch {
    // ignore storage errors
  }
  return clean;
}

export function formatKeyCodeLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}
