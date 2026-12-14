export const APP_CONFIG = {
  brandName: '大学生体测成绩计算器',
  shortName: '体测速算',
  slogan: '打开即用 · 算分准确 · 目标倒推 · 零隐私收集',
  version: '1.0.0',
  standardLabel: '《国家学生体质健康标准（2014年修订）》',
  disclaimerShort:
    '本工具依据公开的体质健康评分标准提供辅助计算，计算结果仅供参考，实际成绩及毕业要求以所在学校认定为准。',
  localStorageNotice:
    '您的体测历史记录仅保存在当前设备本地，不上传任何服务器；清除小程序缓存或更换设备时数据可能丢失。',
  /**
   * 小程序码开关：仅在完成正式上线并通过微信后台获取正式小程序码图片资源后启用
   */
  sharePoster: {
    enableMiniProgramCode: false,
    miniProgramCodeAssetPath: '',
  },
} as const;

export const SHARE_PRESETS = {
  calculator: {
    title: '大学生体测成绩计算器：输入成绩秒出总分、附加分与等级',
    path: '/pages/calculator/index',
  },
  target: {
    title: '体测目标分数倒推：还差多少分及格/良好/优秀一算便知',
    path: '/pages/target/index',
  },
  standards: {
    title: '大学生体测评分标准表（2014年修订完整版，含附加分）',
    path: '/pages/standards/index',
  },
  graduation: {
    title: '毕业体测成绩计算器：毕业当年50%+其他学年均分50%一键反推',
    path: '/pages/graduation/index',
  },
} as const;
