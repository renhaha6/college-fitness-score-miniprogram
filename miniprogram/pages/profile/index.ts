import { APP_CONFIG, SHARE_PRESETS } from '../../services/appConfig';
import { getStorageManager } from '../../services/storageService';

Page({
  data: {
    brandName: APP_CONFIG.brandName,
    slogan: APP_CONFIG.slogan,
    version: APP_CONFIG.version,
    localStorageNotice: APP_CONFIG.localStorageNotice,
    disclaimerShort: APP_CONFIG.disclaimerShort,
    historyCount: 0,
    latestScoreText: '--',
    latestGradeLabel: '暂无记录',
  },

  onShow() {
    const records = getStorageManager().listHistory();
    const latest = records[0];
    this.setData({
      historyCount: records.length,
      latestScoreText: latest ? latest.totalScore.toFixed(1) : '--',
      latestGradeLabel: latest ? `${latest.academicYear} · ${latest.gradeLabel}` : '暂无本地记录',
    });
  },

  onClearAllLocalData() {
    wx.showModal({
      title: '清除本机全部数据',
      content: '确认清除本机保存的所有历史成绩、草稿及偏好设置吗？此操作无法撤销。',
      confirmColor: '#DC2626',
      success: (res) => {
        if (res.confirm) {
          getStorageManager().clearAllData();
          this.setData({
            historyCount: 0,
            latestScoreText: '--',
            latestGradeLabel: '暂无本地记录',
          });
          wx.showToast({ title: '已清空本机数据', icon: 'success' });
        }
      },
    });
  },

  onShareAppMessage() {
    return SHARE_PRESETS.calculator;
  },
});
