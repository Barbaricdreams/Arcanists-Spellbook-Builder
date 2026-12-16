export interface KeybindConfig {
  walkLeft: string;
  walkRight: string;
  highJump: string;
  longJump: string;
  cycleUnit: string;
  panLeft: string;
  panRight: string;
}

export interface NetworkRelayConfig {
  turnUrl: string;
  turnUsername: string;
  turnCredential: string;
  arcaneCityServerUrl: string;
}

export interface UserSettings {
  muted: boolean;
  sfxVolume: number;
  musicVolume: number;
  screenShake: boolean;
  showTrajectory: boolean;
  keybinds: KeybindConfig;
  network: NetworkRelayConfig;
}

const USER_SETTINGS_KEY = 'arcanists_user_settings_v1';

export const DEFAULT_NETWORK_RELAY: NetworkRelayConfig = {
  turnUrl: '',
  turnUsername: '',
  turnCredential: '',
  arcaneCityServerUrl: '',
};

export const DEFAULT_KEYBINDS: KeybindConfig = {
  walkLeft: 'KeyZ',
  walkRight: 'KeyX',
  highJump: 'Backspace',
  longJump: 'Enter',
  cycleUnit: 'KeyC',
  panLeft: 'ArrowLeft',
  panRight: 'ArrowRight',
};

export const DEFAULT_USER_SETTINGS: UserSettings = {
  muted: false,
  sfxVolume: 0.75,
  musicVolume: 0.4,
  screenShake: true,
  showTrajectory: true,
  keybinds: { ...DEFAULT_KEYBINDS },
  network: { ...DEFAULT_NETWORK_RELAY },
};

export function buildIceServers(relay: NetworkRelayConfig): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
  const turnUrl = relay.turnUrl.trim();
  if (turnUrl) {
    const entry: RTCIceServer = { urls: turnUrl };
    if (relay.turnUsername.trim()) entry.username = relay.turnUsername.trim();
    if (relay.turnCredential) entry.credential = relay.turnCredential;
    servers.push(entry);
  }
  return servers;
}

export function loadUserSettings(): UserSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return {
        ...DEFAULT_USER_SETTINGS,
        keybinds: { ...DEFAULT_KEYBINDS },
        network: { ...DEFAULT_NETWORK_RELAY },
      };
    }
    const raw = window.localStorage.getItem(USER_SETTINGS_KEY);
    if (!raw) {
      return {
        ...DEFAULT_USER_SETTINGS,
        keybinds: { ...DEFAULT_KEYBINDS },
        network: { ...DEFAULT_NETWORK_RELAY },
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
      network: {
        ...DEFAULT_NETWORK_RELAY,
        ...(parsed.network ?? {}),
      },
    };
  } catch {
    return {
      ...DEFAULT_USER_SETTINGS,
      keybinds: { ...DEFAULT_KEYBINDS },
      network: { ...DEFAULT_NETWORK_RELAY },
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
    network: {
      ...DEFAULT_NETWORK_RELAY,
      ...settings.network,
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
