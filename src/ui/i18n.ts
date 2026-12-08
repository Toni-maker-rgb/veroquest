import { hasState, S } from '../app/app-state.ts';

export function lang(): 'ru' | 'en' {
  return hasState() && S().lang === 'en' ? 'en' : 'ru';
}

export function L(ru: string, en: string): string {
  return lang() === 'en' ? en : ru;
}

export function li(pair: [string, string]): string {
  return lang() === 'en' ? pair[1] : pair[0];
}

export function fmt(n: number): string {
  return Math.round(n).toLocaleString(lang() === 'en' ? 'en-US' : 'ru-RU');
}

export function locale(): string {
  return lang() === 'en' ? 'en-US' : 'ru-RU';
}