import { SAVE_KEY, SCHEMA, WATERMARK } from '../../domain/catalog.ts';
import type { AppState, Envelope } from '../../domain/types.ts';
import { signMsg, verifySig } from '../../security/validation/validation.ts';

export function envMsg(env: Envelope): string {
  return JSON.stringify({ v: env.v, app: env.app, deviceId: env.deviceId, updatedAt: env.updatedAt, data: env.data });
}

export async function makeEnvelope(state: AppState): Promise<Envelope> {
  const base: Envelope = {
    v: SCHEMA,
    app: 'veroquest',
    deviceId: state.meta.deviceId,
    updatedAt: state.meta.updatedAt,
    data: state,
    sig: '',
    alg: 'fnv',
    watermark: WATERMARK
  };
  const s = await signMsg(envMsg(base), base.deviceId);
  base.sig = s.sig;
  base.alg = s.alg;
  return base;
}

export function envelopeSync(state: AppState): Envelope {
  const base: Envelope = {
    v: SCHEMA,
    app: 'veroquest',
    deviceId: state.meta.deviceId,
    updatedAt: state.meta.updatedAt,
    data: state,
    sig: '',
    alg: 'fnv',
    watermark: WATERMARK
  };
  base.sig = '';
  const msg = envMsg(base);
  base.sig = syncSeal(msg, base.deviceId);
  return base;
}

function syncSeal(msg: string, deviceId: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const str = msg + '::SEAL::' + deviceId;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822519);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export async function verifyEnv(env: Envelope | null | undefined): Promise<boolean> {
  if (!env || env.app !== 'veroquest' || !env.data || !env.sig) return false;
  return verifySig(envMsg(env), env.deviceId, env.sig, env.alg);
}

export function readRaw(): Envelope | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? (JSON.parse(raw) as Envelope) : null;
  } catch {
    return null;
  }
}

export function writeRaw(env: Envelope): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(env));
}

export function clearRaw(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export function legacyRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}