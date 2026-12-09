export const APP_CONFIG = {
  version: '1.0.0-dev',
  schema: 5,
  dbName: 'veroquest',
  legacy: {
    saveKey: 'veroquest.save.v4',
    lockKey: 'veroquest.lock.v4',
    sessionKey: 'veroquest.unlocked',
    vaultDb: 'veroquest-vault',
    mediaDb: 'veroquest-media',
    v2Key: 'Veroquest_v2',
    v1Key: 'LifeRPG_SaveData'
  },
  algorithms: { xp: 1, index: 1, streak: 1 },
  features: { packs: false, cloudSync: false }
} as const;

export type AppConfig = typeof APP_CONFIG;