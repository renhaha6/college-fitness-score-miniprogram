export type AdSlotKey = 'standardsBottom' | 'calculatorResult' | 'historyBottom' | 'rewardedVideo';

export type AdSlotType = 'banner' | 'custom' | 'rewarded_video';

export interface AdSlotConfig {
  key: AdSlotKey;
  type: AdSlotType;
  enabled: boolean;
  /** 开通微信流量主后在此填入真实 adunit-xxxxxxxxxxxxxxxx，开发阶段留空 */
  unitId: string;
  description: string;
}

export interface AdGlobalConfig {
  /** 总开关：开发与首发验证阶段默认关闭全部广告 */
  masterEnabled: boolean;
  /** 是否已具备微信流量主资格（满足累计 UV 等条件并审核通过后设为 true） */
  trafficHostQualified: boolean;
  slots: Record<AdSlotKey, AdSlotConfig>;
}

/**
 * 统一广告配置模块（严禁编造真实广告位 ID；未开通流量主前保持默认关闭）
 */
export const DEFAULT_AD_CONFIG: AdGlobalConfig = {
  masterEnabled: false,
  trafficHostQualified: false,
  slots: {
    standardsBottom: {
      key: 'standardsBottom',
      type: 'banner',
      enabled: false,
      unitId: '',
      description: '评分标准查询页面底部非阻断 Banner 广告位',
    },
    calculatorResult: {
      key: 'calculatorResult',
      type: 'banner',
      enabled: false,
      unitId: '',
      description: '计算结果区下方非阻断展示广告位（绝不干扰输入与算分）',
    },
    historyBottom: {
      key: 'historyBottom',
      type: 'banner',
      enabled: false,
      unitId: '',
      description: '历史成绩记录页底部展示广告位',
    },
    rewardedVideo: {
      key: 'rewardedVideo',
      type: 'rewarded_video',
      enabled: false,
      unitId: '',
      description: '后续 P1 增值功能自愿激励视频广告位（P0 核心算分与倒推永久免费）',
    },
  },
};

export interface AdSlotState {
  shouldRender: boolean;
  unitId: string;
  type: AdSlotType;
  reason?:
    'master_disabled' | 'not_qualified' | 'slot_disabled' | 'missing_unit_id' | 'load_failed';
}

export function isValidWeChatAdUnitId(unitId: string): boolean {
  return /^adunit-[a-zA-Z0-9]{8,}$/.test(unitId.trim());
}

/**
 * 判断某个广告位当前是否允许渲染；任何未满足条件或加载失败均自动静默降级隐藏
 */
export function resolveAdSlotState(
  slotKey: AdSlotKey,
  config: AdGlobalConfig = DEFAULT_AD_CONFIG,
  hasLoadError = false
): AdSlotState {
  const slot = config.slots[slotKey];
  if (!slot) {
    return {
      shouldRender: false,
      unitId: '',
      type: 'banner',
      reason: 'slot_disabled',
    };
  }
  if (hasLoadError) {
    return {
      shouldRender: false,
      unitId: '',
      type: slot.type,
      reason: 'load_failed',
    };
  }
  if (!config.masterEnabled) {
    return {
      shouldRender: false,
      unitId: '',
      type: slot.type,
      reason: 'master_disabled',
    };
  }
  if (!config.trafficHostQualified) {
    return {
      shouldRender: false,
      unitId: '',
      type: slot.type,
      reason: 'not_qualified',
    };
  }
  if (!slot.enabled) {
    return {
      shouldRender: false,
      unitId: '',
      type: slot.type,
      reason: 'slot_disabled',
    };
  }
  if (!isValidWeChatAdUnitId(slot.unitId)) {
    return {
      shouldRender: false,
      unitId: '',
      type: slot.type,
      reason: 'missing_unit_id',
    };
  }

  return {
    shouldRender: true,
    unitId: slot.unitId.trim(),
    type: slot.type,
  };
}
