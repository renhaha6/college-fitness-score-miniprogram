import {
  AcademicSystem,
  GraduationCalcResult,
  GraduationReverseResult,
  calculateGraduationScore,
  getPresetYearsForSystem,
  reverseRequiredGraduationYearScore,
} from '../../core/graduation/index';
import { APP_CONFIG, SHARE_PRESETS } from '../../services/appConfig';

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
    otherYearLabels: ['大一', '大二', '大三'],
    otherYearInputs: ['', '', ''],
    graduationYearLabel: '大四（毕业学年）',
    graduationYearInput: '',
    capYearAt100: false,
    calcResult: null as GraduationCalcResult | null,
    reverseTargets: [50, 60, 80, 90],
    reverseTarget: 50,
    customReverseTarget: '',
    reverseResult: null as GraduationReverseResult | null,
  },

  onLoad() {
    this.recalculate();
  },

  onSelectSystem(e: WechatMiniprogram.TouchEvent) {
    const system = e.currentTarget.dataset.system as AcademicSystem;
    const labels = getPresetYearsForSystem(system);
    const otherYearLabels = labels.slice(0, -1);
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
    this.setData({ capYearAt100: e.detail.value }, () => this.recalculate());
  },

  onSelectReverseTarget(e: WechatMiniprogram.TouchEvent) {
    const target = Number(e.currentTarget.dataset.target);
    this.setData({ reverseTarget: target, customReverseTarget: '' }, () => this.recalculate());
  },

  onCustomReverseInput(e: WechatMiniprogram.Input) {
    const val = e.detail.value;
    const num = Number(val);
    this.setData({ customReverseTarget: val });
    if (val.trim() !== '' && Number.isFinite(num) && num >= 0 && num <= 120) {
      this.setData({ reverseTarget: num }, () => this.recalculate());
    }
  },

  onReset() {
    const otherYearInputs = this.data.otherYearLabels.map(() => '');
    this.setData(
      {
        otherYearInputs,
        graduationYearInput: '',
        customReverseTarget: '',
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
