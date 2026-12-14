import { describe, expect, it } from 'vitest';
import {
  DEFAULT_AD_CONFIG,
  isValidWeChatAdUnitId,
  resolveAdSlotState,
} from '../miniprogram/services/adConfig';

describe('广告预留配置与静默降级机制', () => {
  it('开发阶段默认全部广告关闭，且不含任何伪造广告位 ID', () => {
    expect(DEFAULT_AD_CONFIG.masterEnabled).toBe(false);
    expect(DEFAULT_AD_CONFIG.trafficHostQualified).toBe(false);
    for (const slot of Object.values(DEFAULT_AD_CONFIG.slots)) {
      expect(slot.enabled).toBe(false);
      expect(slot.unitId).toBe('');
      expect(resolveAdSlotState(slot.key).shouldRender).toBe(false);
    }
  });

  it('未具备流量主资格、缺失合法 ID 或广告加载失败时自动隐藏降级', () => {
    const configWithMasterOnly = {
      ...DEFAULT_AD_CONFIG,
      masterEnabled: true,
      trafficHostQualified: false,
      slots: {
        ...DEFAULT_AD_CONFIG.slots,
        standardsBottom: {
          ...DEFAULT_AD_CONFIG.slots.standardsBottom,
          enabled: true,
          unitId: 'adunit-1234567890abcdef',
        },
      },
    };
    expect(resolveAdSlotState('standardsBottom', configWithMasterOnly)).toMatchObject({
      shouldRender: false,
      reason: 'not_qualified',
    });

    const qualifiedConfig = {
      ...configWithMasterOnly,
      trafficHostQualified: true,
    };
    expect(resolveAdSlotState('standardsBottom', qualifiedConfig)).toMatchObject({
      shouldRender: true,
      unitId: 'adunit-1234567890abcdef',
    });

    // 加载失败时静默降级隐藏
    expect(resolveAdSlotState('standardsBottom', qualifiedConfig, true)).toMatchObject({
      shouldRender: false,
      reason: 'load_failed',
    });

    // 非法格式广告位 ID 被拦截
    expect(isValidWeChatAdUnitId('fake-id')).toBe(false);
    expect(isValidWeChatAdUnitId('adunit-12345678')).toBe(true);
  });
});
