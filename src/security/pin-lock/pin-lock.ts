import { LOCK_KEY, SESS_KEY } from '../../domain/catalog.ts';
import { fnv64, hex, sha256Hex, subtleCrypto, uid } from '../validation/validation.ts';

export interface LockRecord { salt: string; hash: string; alg: 'pbkdf2' | 'sha' | 'fnv'; ts: number }

export function getLock(): LockRecord | null {
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    return raw ? (JSON.parse(raw) as LockRecord) : null;
  } catch {
    return null;
  }
}

export async function hashPin(pin: string, salt: string, alg: string): Promise<string> {
  const sub = subtleCrypto();
  if (alg === 'pbkdf2' && sub) {
    try {
      const km = await sub.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
      const bits = await sub.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 150000, hash: 'SHA-256' }, km, 256);
      return hex(bits);
    } catch {
      /* fall through */
    }
  }
  if (alg === 'sha') return sha256Hex(salt + '::' + pin);
  return fnv64(salt + '::' + pin);
}

export async function setPin(pin: string): Promise<void> {
  const salt = uid() + uid();
  const alg = subtleCrypto() ? 'pbkdf2' : 'fnv';
  const hash = await hashPin(pin, salt, alg);
  localStorage.setItem(LOCK_KEY, JSON.stringify({ salt, hash, alg, ts: Date.now() } satisfies LockRecord));
}

export function removePin(): void {
  try {
    localStorage.removeItem(LOCK_KEY);
  } catch {
    /* ignore */
  }
}

export async function verifyPin(pin: string): Promise<boolean> {
  const lock = getLock();
  if (!lock) return true;
  const h = await hashPin(pin, lock.salt, lock.alg);
  if (h !== lock.hash) return false;
  if (lock.alg !== 'pbkdf2' && subtleCrypto()) {
    const better = await hashPin(pin, lock.salt, 'pbkdf2');
    try {
      localStorage.setItem(LOCK_KEY, JSON.stringify({ salt: lock.salt, hash: better, alg: 'pbkdf2', ts: Date.now() } satisfies LockRecord));
    } catch {
      /* ignore */
    }
  }
  return true;
}

export function isUnlockedSession(): boolean {
  try {
    return sessionStorage.getItem(SESS_KEY) === '1';
  } catch {
    return false;
  }
}

export function markUnlocked(): void {
  try {
    sessionStorage.setItem(SESS_KEY, '1');
  } catch {
    /* ignore */
  }
}

export function clearUnlocked(): void {
  try {
    sessionStorage.removeItem(SESS_KEY);
  } catch {
    /* ignore */
  }
}

export function validPinFormat(pin: string): boolean {
  return /^\d{4,8}$/.test(pin);
}