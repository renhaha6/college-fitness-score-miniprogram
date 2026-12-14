import { MOE_2014_UNIVERSITY_STANDARD } from '../../data/standards/index';
import { APP_CONFIG } from '../../services/appConfig';
import { getStorageManager } from '../../services/storageService';

Page({
  data: {
    brandName: APP_CONFIG.brandName,
    version: APP_CONFIG.version,
    disclaimerShort: APP_CONFIG.disclaimerShort,
    localStorageNotice: APP_CONFIG.localStorageNotice,
    standard: MOE_2014_UNIVERSITY_STANDARD,
  },

  onClearData() {
    wx.showModal({
      title: '清除本机全部数据',
      content: '确认清除本机所有历史记录与草稿吗？清除后无法恢复。',
      confirmColor: '#DC2626',
      success: (res) => {
        if (res.confirm) {
          getStorageManager().clearAllData();
          wx.showToast({ title: '已清除全部本地数据', icon: 'success' });
        }
      },
    });
  },
});
