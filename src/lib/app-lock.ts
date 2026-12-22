const PIN_KEY = 'khaata_app_lock_hash';
const UNLOCKED_KEY = 'khaata_app_unlocked';

async function sha256(text: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(`khaata-pin-v1:${text}`);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `plain:${text}`;
}

export function isAppLockEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.localStorage.getItem(PIN_KEY));
}

export function isSessionUnlocked(): boolean {
  if (typeof window === 'undefined') return true;
  if (!isAppLockEnabled()) return true;
  return window.sessionStorage.getItem(UNLOCKED_KEY) === 'true';
}

export async function setAppLockPin(pin: string): Promise<void> {
  const hash = await sha256(pin);
  window.localStorage.setItem(PIN_KEY, hash);
  window.sessionStorage.setItem(UNLOCKED_KEY, 'true');
}

export async function verifyAppLockPin(pin: string): Promise<boolean> {
  const stored = window.localStorage.getItem(PIN_KEY);
  if (!stored) return true;
  const hash = await sha256(pin);
  const ok = hash === stored;
  if (ok) window.sessionStorage.setItem(UNLOCKED_KEY, 'true');
  return ok;
}

export function lockAppNow(): void {
  if (typeof window === 'undefined') return;
  window.sessionStorage.removeItem(UNLOCKED_KEY);
}

export function disableAppLock(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(PIN_KEY);
  window.sessionStorage.removeItem(UNLOCKED_KEY);
}
