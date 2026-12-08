import { S, commit } from '../../app/app-state.ts';
import { b64uDec, cleanCode, subtleCrypto } from '../validation/validation.ts';
import type { ProLicense } from '../../domain/types.ts';
import { L } from '../../ui/i18n.ts';
import { toast, sound, confetti } from '../../ui/components/feedback.ts';
import { checkAch } from '../../domain/achievements/achievements.ts';

const PUB: JsonWebKey | null = /*VQ_PUB_START*/{"kty":"EC","crv":"P-256","x":"69KyVcbWFNOLVYwFk6APyFx93Imtxn9KtklD8ONUSYU","y":"WBPpy4Ua_I1RmdydlJUTN0PxzXunbaZAbD1ZcoQfmvM"}/*VQ_PUB_END*/;

export function isPro(): boolean {
  const p = S().pro;
  return !!(p && p.id);
}

export function keyEmbedded(): boolean {
  return !!(PUB && PUB.x && PUB.y);
}

export async function verifyLicense(raw: string): Promise<ProLicense> {
  const code = cleanCode(raw);
  const m = code.match(/^VQPRO2\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/);
  if (!m) throw new Error(L('формат кода нарушен — он обрезан или скопирован не целиком', 'code format broken — truncated or partially copied'));
  if (!keyEmbedded()) throw new Error(L('публичный ключ не встроен — выполни node tools/build.mjs', 'public key not embedded — run node tools/build.mjs'));
  const sub = subtleCrypto();
  if (!sub) throw new Error(L('криптография недоступна в этом браузере', 'crypto unavailable in this browser'));
  const key = await sub.importKey('jwk', PUB as JsonWebKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await sub.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, b64uDec(m[2]) as BufferSource, new TextEncoder().encode(m[1]) as BufferSource);
  if (!ok) throw new Error(L('подпись не совпала — код выдан другим ключом', 'signature mismatch — code issued by a different key'));
  const p = JSON.parse(new TextDecoder().decode(b64uDec(m[1]))) as ProLicense;
  if (!p || !p.id || !p.sku) throw new Error(L('пустое содержимое лицензии', 'empty license payload'));
  return p;
}

export async function activate(raw: string): Promise<boolean> {
  const code = cleanCode(raw);
  if (!code) {
    toast(L('Вставь код лицензии или загрузи файл', 'Paste the license code or load a file'), 'error');
    return false;
  }
  try {
    const p = await verifyLicense(code);
    S().pro = p;
    commit();
    sound('goal');
    confetti(120);
    toast(L('🎉 Pro активирован', '🎉 Pro activated'), 'gold');
    checkAch();
    return true;
  } catch (e) {
    sound('error');
    toast(L('Лицензия отклонена: ', 'License rejected: ') + ((e as Error).message || 'error'), 'error');
    return false;
  }
}

export function requirePro(): boolean {
  if (isPro()) return true;
  toast(L('Эта функция входит в Pro', 'This feature is part of Pro'), 'gold');
  return false;
}