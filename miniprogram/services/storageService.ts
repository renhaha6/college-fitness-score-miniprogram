import { LocalStorageManager, createWeChatStorageAdapter } from '../core/storage/index';

let instance: LocalStorageManager | null = null;

export function getStorageManager(): LocalStorageManager {
  if (!instance) {
    instance = new LocalStorageManager(createWeChatStorageAdapter());
  }
  return instance;
}
