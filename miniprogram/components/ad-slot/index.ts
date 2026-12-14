import { AdSlotKey, DEFAULT_AD_CONFIG, resolveAdSlotState } from '../../services/adConfig';

Component({
  properties: {
    slotKey: {
      type: String,
      value: 'standardsBottom',
    },
  },

  data: {
    visible: false,
    unitId: '',
  },

  lifetimes: {
    attached() {
      this.refreshState(false);
    },
  },

  methods: {
    refreshState(hasError: boolean) {
      const state = resolveAdSlotState(
        this.properties.slotKey as AdSlotKey,
        DEFAULT_AD_CONFIG,
        hasError
      );
      this.setData({
        visible: state.shouldRender,
        unitId: state.unitId,
      });
    },

    onAdError() {
      // 广告加载失败时自动静默降级隐藏，不阻塞用户使用
      this.refreshState(true);
    },

    onAdClose() {
      this.setData({ visible: false });
    },
  },
});
