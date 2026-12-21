const PREFIX = 'pl_set_';

export function getSetting<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function setSetting<T>(key: string, value: T): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export function getSoundEnabled(): boolean {
  return getSetting<boolean>('sound', true);
}

export function setSoundEnabled(on: boolean): void {
  setSetting<boolean>('sound', on);
}

export function getVibrationEnabled(): boolean {
  return getSetting<boolean>('vibration', true);
}

export function setVibrationEnabled(on: boolean): void {
  setSetting<boolean>('vibration', on);
}

export function isOnboardingSeen(): boolean {
  return getSetting<boolean>('onboarding_seen', false);
}

export function markOnboardingSeen(): void {
  setSetting<boolean>('onboarding_seen', true);
}
