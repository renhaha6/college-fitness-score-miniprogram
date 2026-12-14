import {
  AcademicSystem,
  GraduationCalcResult,
  GraduationReverseResult,
  calculateGraduationScore,
  getPresetYearsForSystem,
  reverseRequiredGraduationYearScore,
} from '../../core/graduation/index';
import { APP_CONFIG, SHARE_PRESETS } from '../../services/appConfig';

function formatOtherYearLabel(label: string): string {
  return label.endsWith('学年') ? label : `${label}学年`;
}

Page({
  data: {
    disclaimerShort: APP_CONFIG.disclaimerShort,
    systems: [
      { key: '4-year' as AcademicSystem, label: '四年制本科' },
      { key: '3-year' as AcademicSystem, label: '三年制专科' },
      { key: '5-year' as AcademicSystem, label: '五年制本科' },
      { key: '2-year' as AcademicSystem, label: '二年制专升本' },
    ],
    activeSystem: '4-year' as AcademicSystem,
    otherYearLabels: ['大一学年', '大二学年', '大三学年'],
    otherYearInputs: ['', '', ''],
    graduationYearLabel: '大四（毕业学年）',
    graduationYearInput: '',
    capYearAt100: false,
    calcResult: null as GraduationCalcResult | null,
    reverseTargets: [50, 60, 80, 90],
    reverseTarget: 50,
    customReverseTarget: '',
    customReverseError: '',
    reverseResult: null as GraduationReverseResult | null,
  },

  onLoad() {
    this.recalculate();
  },

  onSelectSystem(e: WechatMiniprogram.TouchEvent) {
    const system = e.currentTarget.dataset.system as AcademicSystem;
    const labels = getPresetYearsForSystem(system);
    const otherYearLabels = labels.slice(0, -1).map(formatOtherYearLabel);
    const graduationYearLabel = labels[labels.length - 1];
    const otherYearInputs = otherYearLabels.map((_, idx) => this.data.otherYearInputs[idx] ?? '');

    this.setData(
      {
        activeSystem: system,
        otherYearLabels,
        otherYearInputs,
        graduationYearLabel,
      },
      () => this.recalculate()
    );
  },

  onOtherYearInput(e: WechatMiniprogram.Input) {
    const idx = Number(e.currentTarget.dataset.idx);
    this.setData({ [`otherYearInputs[${idx}]`]: e.detail.value }, () => this.recalculate());
  },

  onGradYearInput(e: WechatMiniprogram.Input) {
    this.setData({ graduationYearInput: e.detail.value }, () => this.recalculate());
  },

  onToggleCap100(e: WechatMiniprogram.SwitchChange) {
    const capYearAt100 = e.detail.value;
    const custom = this.data.customReverseTarget.trim();
    const maxAllowed = capYearAt100 ? 100 : 120;
    let customReverseError = '';
    if (custom !== '') {
      const num = Number(custom);
      if (
        !/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(custom) ||
        !Number.isFinite(num) ||
        num < 0 ||
        num > maxAllowed
      ) {
        customReverseError = `自定义目标须在 0 ~ ${maxAllowed} 分之间`;
      }
    }
    this.setData({ capYearAt100, customReverseError }, () => this.recalculate());
  },

  onSelectReverseTarget(e: WechatMiniprogram.TouchEvent) {
    const target = Number(e.currentTarget.dataset.target);
    this.setData({ reverseTarget: target, customReverseTarget: '', customReverseError: '' }, () =>
      this.recalculate()
    );
  },

  onCustomReverseInput(e: WechatMiniprogram.Input) {
    const val = e.detail.value;
    const trimmed = val.trim();
    const maxAllowed = this.data.capYearAt100 ? 100 : 120;
    if (trimmed === '') {
      this.setData({ customReverseTarget: val, customReverseError: '' });
      return;
    }
    const num = Number(trimmed);
    if (
      !/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(trimmed) ||
      !Number.isFinite(num) ||
      num < 0 ||
      num > maxAllowed
    ) {
      this.setData({
        customReverseTarget: val,
        customReverseError: `自定义目标须在 0 ~ ${maxAllowed} 分之间`,
      });
      return;
    }
    this.setData({ customReverseTarget: val, customReverseError: '', reverseTarget: num }, () =>
      this.recalculate()
    );
  },

  onReset() {
    const otherYearInputs = this.data.otherYearLabels.map(() => '');
    this.setData(
      {
        otherYearInputs,
        graduationYearInput: '',
        customReverseTarget: '',
        customReverseError: '',
        reverseTarget: 50,
      },
      () => this.recalculate()
    );
  },

  recalculate() {
    const { otherYearInputs, graduationYearInput, capYearAt100, reverseTarget } = this.data;
    const calcResult = calculateGraduationScore(otherYearInputs, graduationYearInput, {
      capYearAt100,
    });
    const reverseResult = reverseRequiredGraduationYearScore(otherYearInputs, reverseTarget, {
      capYearAt100,
    });
    this.setData({ calcResult, reverseResult });
  },

  onShareAppMessage() {
    return SHARE_PRESETS.graduation;
  },

  onShareTimeline() {
    return { title: SHARE_PRESETS.graduation.title };
  },
});
