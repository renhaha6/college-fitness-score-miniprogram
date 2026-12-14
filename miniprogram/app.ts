import { getStorageManager } from './services/storageService';

App({
  globalData: {
    standardVersion: '2014-rev.1',
  },

  onLaunch() {
    // 触发本地存储 schema 版本检测与必要迁移，不请求任何外部服务器，不采集用户隐私
    getStorageManager();
  },
});
