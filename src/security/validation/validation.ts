export function esc(s: unknown): string {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => {
    const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return map[c];
  });
}

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function fnv64(str: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822519);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export function hex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

export function subtleCrypto(): SubtleCrypto | null {
  const c = (globalThis as unknown as { crypto?: Crypto }).crypto;
  return c && c.subtle ? c.subtle : null;
}

export function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  const c = (globalThis as unknown as { crypto?: Crypto }).crypto;
  if (c && c.getRandomValues) c.getRandomValues(out);
  else for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
  return out;
}

export async function sha256Hex(str: string): Promise<string> {
  const sub = subtleCrypto();
  if (sub) {
    try {
      return hex(await sub.digest('SHA-256', new TextEncoder().encode(str)));
    } catch {
      /* fall through */
    }
  }
  return fnv64(str);
}

const keyCache: Record<string, CryptoKey> = {};

async function hmacKey(deviceId: string): Promise<CryptoKey> {
  if (keyCache[deviceId]) return keyCache[deviceId];
  const sub = subtleCrypto();
  if (!sub) throw new Error('no subtle');
  const raw = await sub.digest('SHA-256', new TextEncoder().encode('VQ-SEAL-v4::' + deviceId));
  const k = await sub.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  keyCache[deviceId] = k;
  return k;
}

export async function signMsg(msg: string, deviceId: string): Promise<{ sig: string; alg: 'hmac' | 'fnv' }> {
  const sub = subtleCrypto();
  if (sub) {
    try {
      const k = await hmacKey(deviceId);
      return { sig: hex(await sub.sign('HMAC', k, new TextEncoder().encode(msg))), alg: 'hmac' };
    } catch {
      /* fall through */
    }
  }
  return { sig: fnv64(msg + '::SEAL::' + deviceId), alg: 'fnv' };
}

export async function verifySig(msg: string, deviceId: string, sig: string, alg: string): Promise<boolean> {
  if (alg === 'hmac') {
    const sub = subtleCrypto();
    if (!sub) return false;
    try {
      const k = await hmacKey(deviceId);
      return hex(await sub.sign('HMAC', k, new TextEncoder().encode(msg))) === sig;
    } catch {
      return false;
    }
  }
  return fnv64(msg + '::SEAL::' + deviceId) === sig;
}

export function b64enc(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
  return btoa(s);
}

export function b64dec(str: string): Uint8Array {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function b64uDec(str: string): Uint8Array {
  let s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return b64dec(s);
}

export function cleanCode(s: unknown): string {
  let out = String(s == null ? '' : s);
  out = out.replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '');
  out = out.replace(/^\s*(LICENSE|ЛИЦЕНЗИЯ)\s*:\s*/i, '');
  out = out.replace(/\s+/g, '');
  out = out.replace(/^["'«]+/, '').replace(/["'»]+$/, '');
  return out;
}

export function hashOf(data: unknown): string {
  try {
    const clone = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
    clone.meta = null;
    clone.security = null;
    return fnv64(JSON.stringify(clone));
  } catch {
    return String(Math.random());
  }
}