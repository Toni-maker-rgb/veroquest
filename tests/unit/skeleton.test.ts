import { describe, expect, it } from 'vitest';
import { APP_CONFIG } from '../../src/app/config';

describe('VQ-002 skeleton', () => {
  it('config exposes version and schema', () => {
    expect(APP_CONFIG.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(APP_CONFIG.schema).toBeGreaterThanOrEqual(5);
  });
  it('legacy storage keys registered for migration', () => {
    expect(APP_CONFIG.legacy.saveKey).toBe('veroquest.save.v4');
    expect(APP_CONFIG.legacy.mediaDb).toBe('veroquest-media');
  });
  it('algorithm versions are fixed (TZ §34)', () => {
    expect(APP_CONFIG.algorithms.xp).toBe(1);
    expect(APP_CONFIG.algorithms.index).toBe(1);
  });
});