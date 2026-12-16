import { describe, expect, it } from 'vitest';
import { registerServiceWorker } from '../../../src/infrastructure/pwa/register';

describe('infrastructure/pwa/register', () => {
  it('в окружении без serviceWorker выходит молча', () => {
    expect(() => registerServiceWorker()).not.toThrow();
  });
});